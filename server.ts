import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared standard Gemini client (used for brief coaching tips)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated audio client pinned to v1beta for gemini-3.5-transcribe & gemini-3.8-flash-lite-tts
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const ALLOWED_LANGS = new Set(['tr', 'ug', 'ar', 'en']);
const TRANSLATION_EDITIONS: Record<string, string | null> = {
  tr: 'tr.diyanet',
  ug: 'ug.saleh',
  en: 'en.sahih',
  ar: null,
};

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/aac',
  'audio/flac',
]);

// Bounded in-memory cache for Quran pages
const PAGE_CACHE_MAX = 200;
const pageCache = new Map<string, { data: unknown; expiresAt: number }>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function setCachedPage(key: string, data: unknown) {
  if (pageCache.size >= PAGE_CACHE_MAX) {
    const oldestKey = pageCache.keys().next().value;
    if (oldestKey) pageCache.delete(oldestKey);
  }
  pageCache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

function getCachedPage(key: string): unknown | null {
  const entry = pageCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    pageCache.delete(key);
    return null;
  }
  return entry.data;
}

const STANDALONE_SIGNS_REGEX = /^[\u06D6-\u06ED\u06DE\u06E9\u0600-\u0605۝۞۩]+$/;

// Removes leading Bismillah from verse 1 (except Surah 1 and Surah 9)
function stripLeadingBismillah(rawText: string, surahNumber: number, ayahNumberInSurah: number): {
  text: string;
  hasBismillah: boolean;
} {
  const text = rawText.replace(/^\uFEFF/, '').trim();
  if (ayahNumberInSurah !== 1 || surahNumber === 1) {
    return { text, hasBismillah: false };
  }
  if (surahNumber === 9) {
    return { text, hasBismillah: false };
  }

  // Known Bismillah prefix variations in alquran.cloud quran-uthmani
  const words = text.split(/\s+/);
  if (words.length >= 4) {
    const firstFour = words.slice(0, 4).join(' ');
    const stripped = firstFour
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا');
    if (stripped === 'بسم الله الرحمن الرحيم' || stripped === 'بسم الله الرحمان الرحيم') {
      const rest = words.slice(4).join(' ').trim();
      return {
        text: rest || text,
        hasBismillah: true,
      };
    }
  }
  return { text, hasBismillah: true };
}

function tokenizeAyahWords(
  text: string,
  surahNumber: number,
  ayahNumberInSurah: number,
  startGlobalIndex: number,
) {
  const rawTokens = text.split(/\s+/).filter(Boolean);
  const cleanedTokens: string[] = [];

  for (const tok of rawTokens) {
    if (STANDALONE_SIGNS_REGEX.test(tok)) {
      // Attach pause/sajda/hizb sign to the previous word so it stays visible without creating a fake word slot
      if (cleanedTokens.length > 0) {
        cleanedTokens[cleanedTokens.length - 1] = `${cleanedTokens[cleanedTokens.length - 1]} ${tok}`;
      }
      continue;
    }
    cleanedTokens.push(tok);
  }

  return cleanedTokens.map((wordText, idx) => ({
    id: `${surahNumber}:${ayahNumberInSurah}:${idx}`,
    globalIndex: startGlobalIndex + idx,
    surahNumber,
    ayahNumberInSurah,
    wordIndex: idx,
    text: wordText,
  }));
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 10000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Upstream HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function isSafeIslamicAudioUrl(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' && parsed.hostname === 'cdn.islamic.network') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function normalizeAudioMime(rawMime: unknown): string | null {
  if (typeof rawMime !== 'string') return null;
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (ALLOWED_AUDIO_MIMES.has(base)) {
    if (base === 'audio/mp3') return 'audio/mpeg';
    if (base === 'audio/x-m4a' || base === 'audio/m4a') return 'audio/mp4';
    if (base === 'audio/x-wav') return 'audio/wav';
    return base;
  }
  return null;
}

function extractErrorDetails(err: unknown): { status: number; message: string } {
  const fallback = { status: 500, message: 'Server error while processing request.' };
  if (!err || typeof err !== 'object') return fallback;
  const e = err as { status?: number; statusCode?: number; message?: string };
  const rawMessage = typeof e.message === 'string' ? e.message : fallback.message;
  const status = typeof e.status === 'number' && e.status >= 400 && e.status < 600
    ? e.status
    : typeof e.statusCode === 'number' && e.statusCode >= 400 && e.statusCode < 600
      ? e.statusCode
      : 500;

  if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED') || status === 403) {
    return {
      status: 403,
      message: 'API key permission error. Please check your Gemini API key in Settings > Secrets.',
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || status === 429) {
    return {
      status: 429,
      message: 'Rate limit or quota reached. Please try again shortly or review Settings > Secrets.',
    };
  }
  return { status, message: rawMessage.slice(0, 300) };
}

function safeCleanString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '20mb' }));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// Reciter directory cache (24h TTL)
const KNOWN_BITRATES: Record<string, number> = {
  'ar.alafasy': 128,
  'ar.husary': 128,
  'ar.minshawi': 128,
  'ar.abdulbasitmurattal': 64,
  'ar.abdurrahmaansudais': 64,
  'ar.saoodshuraym': 64,
  'ar.mahermuaiqly': 128,
  'ar.shaatree': 128,
  'ar.hudhaify': 128,
  'ar.ahmedajamy': 128,
  'ar.husarymujawwad': 128,
  'ar.minshawimujawwad': 64,
  'ar.abdulsamad': 64,
  'ar.muhammadayyoub': 128,
  'ar.muhammadjibreel': 128,
  'ar.hanirifai': 64,
  'ar.abdullahbasfar': 64,
  'ar.aymanswoaid': 64,
  'ar.ibrahimakhbar': 32,
  'ar.parhizgar': 48,
};

let recitersCache: { data: unknown; expiresAt: number } | null = null;

app.get('/api/quran/reciters', async (_req: Request, res: Response) => {
  try {
    if (recitersCache && recitersCache.expiresAt > Date.now()) {
      res.json(recitersCache.data);
      return;
    }

    const data = await fetchJsonWithTimeout(
      'https://api.alquran.cloud/v1/edition?format=audio&language=ar&type=versebyverse',
      9000,
    );

    const rawList: any[] = Array.isArray(data?.data) ? data.data : [];
    const seen = new Set<string>();
    const reciters = rawList
      .filter((r) => typeof r?.identifier === 'string' && /^[a-z]{2,3}\.[a-z0-9-]+$/i.test(r.identifier))
      .filter((r) => !String(r.identifier).endsWith('-2')) // Skip duplicate mirrors
      .filter((r) => {
        if (seen.has(r.identifier)) return false;
        seen.add(r.identifier);
        return true;
      })
      .map((r) => ({
        id: String(r.identifier),
        nameAr: String(r.name || r.englishName || r.identifier),
        nameEn: String(r.englishName || r.name || r.identifier),
        bitrate: KNOWN_BITRATES[String(r.identifier)] ?? 128,
      }));

    // Ensure classic Minshawi editions appear if upstream omits them
    for (const extra of [
      { id: 'ar.minshawi', nameAr: 'محمد صديق المنشاوي', nameEn: 'Muhammad Al-Minshawi', bitrate: 128 },
      { id: 'ar.minshawimujawwad', nameAr: 'محمد صديق المنشاوي (المجود)', nameEn: 'Al-Minshawi (Mujawwad)', bitrate: 64 },
      { id: 'ar.abdulbasitmurattal', nameAr: 'عبد الباسط عبد الصمد (مرتل)', nameEn: 'Abdul Basit (Murattal)', bitrate: 64 },
    ]) {
      if (!seen.has(extra.id)) {
        seen.add(extra.id);
        reciters.push(extra);
      }
    }

    const payload = { reciters };
    recitersCache = { data: payload, expiresAt: Date.now() + 1000 * 60 * 60 * 24 };
    res.json(payload);
  } catch (err) {
    console.error('Error fetching reciters list:', err);
    res.status(502).json({ error: 'Unable to fetch online reciter directory.' });
  }
});

// Fetch a full Mushaf page (1..604) with Uthmani text, Alafasy audio URLs, and optional translation
app.get('/api/quran/page/:page', async (req: Request, res: Response) => {
  try {
    const rawPage = req.params.page;
    const pageNum = Number(rawPage);
    if (!Number.isInteger(pageNum) || pageNum < 1 || pageNum > 604) {
      res.status(400).json({ error: 'Page number must be an integer between 1 and 604.' });
      return;
    }

    const rawLang = typeof req.query.lang === 'string' ? req.query.lang.toLowerCase() : 'tr';
    const lang = ALLOWED_LANGS.has(rawLang) ? rawLang : 'tr';
    const translationEdition = TRANSLATION_EDITIONS[lang] ?? null;

    const cacheKey = `${pageNum}:${lang}`;
    const cached = getCachedPage(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const uthmaniUrl = `https://api.alquran.cloud/v1/page/${pageNum}/quran-uthmani`;
    const audioUrl = `https://api.alquran.cloud/v1/page/${pageNum}/ar.alafasy`;
    const translationUrl = translationEdition
      ? `https://api.alquran.cloud/v1/page/${pageNum}/${translationEdition}`
      : null;

    const [uthmaniRes, audioRes, translationRes] = await Promise.allSettled([
      fetchJsonWithTimeout(uthmaniUrl),
      fetchJsonWithTimeout(audioUrl),
      translationUrl ? fetchJsonWithTimeout(translationUrl) : Promise.resolve(null),
    ]);

    if (uthmaniRes.status !== 'fulfilled' || uthmaniRes.value?.code !== 200 || !Array.isArray(uthmaniRes.value?.data?.ayahs)) {
      res.status(502).json({ error: 'Unable to load Quran page text from AlQuran Cloud API.' });
      return;
    }

    const uthmaniAyahs: any[] = uthmaniRes.value.data.ayahs;
    const audioAyahs: any[] =
      audioRes.status === 'fulfilled' && Array.isArray(audioRes.value?.data?.ayahs)
        ? audioRes.value.data.ayahs
        : [];
    const translationAyahs: any[] =
      translationRes.status === 'fulfilled' && Array.isArray(translationRes.value?.data?.ayahs)
        ? translationRes.value.data.ayahs
        : [];

    const audioMap = new Map<number, string>();
    for (const a of audioAyahs) {
      const safeUrl = isSafeIslamicAudioUrl(a?.audio);
      if (typeof a?.number === 'number' && safeUrl) {
        audioMap.set(a.number, safeUrl);
      }
    }

    const translationMap = new Map<number, string>();
    for (const t of translationAyahs) {
      if (typeof t?.number === 'number' && typeof t?.text === 'string') {
        translationMap.set(t.number, t.text.trim());
      }
    }

    const surahMap = new Map<
      number,
      {
        number: number;
        nameArabic: string;
        englishName: string;
        revelationType: 'Meccan' | 'Medinan';
        numberOfAyahs: number;
      }
    >();

    let globalWordIndex = 0;
    const ayahs = uthmaniAyahs.map((a) => {
      const surahNum = Number(a.surah?.number ?? 1);
      if (!surahMap.has(surahNum)) {
        surahMap.set(surahNum, {
          number: surahNum,
          nameArabic: String(a.surah?.name ?? ''),
          englishName: String(a.surah?.englishName ?? ''),
          revelationType: a.surah?.revelationType === 'Medinan' ? 'Medinan' : 'Meccan',
          numberOfAyahs: Number(a.surah?.numberOfAyahs ?? 0),
        });
      }

      const { text, hasBismillah } = stripLeadingBismillah(
        String(a.text ?? ''),
        surahNum,
        Number(a.numberInSurah ?? 1),
      );

      const words = tokenizeAyahWords(
        text,
        surahNum,
        Number(a.numberInSurah ?? 1),
        globalWordIndex,
      );
      globalWordIndex += words.length;

      return {
        number: Number(a.number),
        numberInSurah: Number(a.numberInSurah),
        surahNumber: surahNum,
        surahNameArabic: String(a.surah?.name ?? ''),
        surahEnglishName: String(a.surah?.englishName ?? ''),
        juz: Number(a.juz ?? 1),
        hizbQuarter: Number(a.hizbQuarter ?? 1),
        page: pageNum,
        text,
        hasBismillah,
        translation: translationMap.get(Number(a.number)),
        audioUrl: audioMap.get(Number(a.number)),
        words,
      };
    });

    const payload = {
      page: pageNum,
      juz: ayahs[0]?.juz ?? 1,
      surahs: Array.from(surahMap.values()),
      ayahs,
      totalWords: globalWordIndex,
      translationEdition: translationRes.status === 'fulfilled' ? translationEdition : null,
      lang,
    };

    setCachedPage(cacheKey, payload);
    res.json(payload);
  } catch (err) {
    console.error('Error loading Quran page:', err);
    res.status(502).json({ error: 'Failed to load Quran page data. Please check your connection and try again.' });
  }
});

// Bounded cache for IndoPak 15-Line Naskh Mushaf page images (from 1uc1d23/IndoPak-15-Line-Naskh-Mushaf-Page-Images)
const INDOPAK_CACHE_MAX = 40;
const indopakImageCache = new Map<string, { buffer: Buffer; contentType: string; expiresAt: number }>();
const INDOPAK_BASE_JSDELIVR =
  'https://cdn.jsdelivr.net/gh/1uc1d23/IndoPak-15-Line-Naskh-Mushaf-Page-Images@main';
const INDOPAK_BASE_RAW =
  'https://raw.githubusercontent.com/1uc1d23/IndoPak-15-Line-Naskh-Mushaf-Page-Images/main';

app.get('/api/mushaf/indopak/:variant/:page', async (req: Request, res: Response) => {
  try {
    const variant = req.params.variant === 'standardized' ? 'standardized' : 'original';
    const pageNum = Number(req.params.page);
    if (!Number.isInteger(pageNum) || pageNum < 1 || pageNum > 610) {
      res.status(400).json({ error: 'IndoPak page number must be an integer between 1 and 610.' });
      return;
    }

    // original_pages contains 624 scans where 1..5 are covers/front-matter and 6..615 are the 610 Quran reading pages
    const relativePath =
      variant === 'standardized'
        ? `standardized_pages/${pageNum}.png`
        : `original_pages/${pageNum + 5}.jpg`;
    const contentType = variant === 'standardized' ? 'image/png' : 'image/jpeg';
    const cacheKey = `${variant}:${pageNum}`;

    const cached = indopakImageCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      res.send(cached.buffer);
      return;
    }

    const candidates = [
      `${INDOPAK_BASE_JSDELIVR}/${relativePath}`,
      `${INDOPAK_BASE_RAW}/${relativePath}`,
    ];

    let imgBuffer: Buffer | null = null;
    for (const url of candidates) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const upstream = await fetch(url, { signal: controller.signal });
        if (upstream.ok) {
          const ab = await upstream.arrayBuffer();
          imgBuffer = Buffer.from(ab);
          break;
        }
      } catch {
        // Try fallback mirror
      } finally {
        clearTimeout(timer);
      }
    }

    if (!imgBuffer || imgBuffer.length < 1000) {
      res.status(502).json({ error: 'Unable to load IndoPak Mushaf page image.' });
      return;
    }

    if (indopakImageCache.size >= INDOPAK_CACHE_MAX) {
      const oldestKey = indopakImageCache.keys().next().value;
      if (oldestKey) indopakImageCache.delete(oldestKey);
    }
    indopakImageCache.set(cacheKey, {
      buffer: imgBuffer,
      contentType,
      expiresAt: Date.now() + 1000 * 60 * 60 * 24,
    });

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    res.send(imgBuffer);
  } catch (err) {
    console.error('Error loading IndoPak Mushaf page:', err);
    res.status(502).json({ error: 'Failed to load IndoPak Mushaf page.' });
  }
});

// Bounded cache & safe HTML5 parser for lateef-shaikh/pakistani-mushaf (114 surahs, proofread Pakistani script)
const PAK_SURAH_CACHE_MAX = 114;
const pakSurahCache = new Map<number, { data: unknown; expiresAt: number }>();

interface PakistaniSegment {
  type: 'text' | 'ra' | 'eoa' | 'ruku' | 'sajda';
  text: string;
}

interface PakistaniAyahParsed {
  numberInSurah: number;
  juz: number;
  ruku: number;
  manzil: number;
  text: string;
  segments: PakistaniSegment[];
}

function parsePakistaniSurahHtml(rawHtml: string, surahNum: number) {
  // Strip BOM and HTML comments
  const html = rawHtml.replace(/^\uFEFF/, '').replace(/<!--[\s\S]*?-->/g, '');

  const headingMatch = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const heading = headingMatch ? headingMatch[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() : '';

  const tasmiaMatch = html.match(/<p[^>]*data-type=["']tasmia["'][^>]*>([\s\S]*?)<\/p>/i);
  const tasmia = tasmiaMatch ? tasmiaMatch[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() : '';

  const ayahs: PakistaniAyahParsed[] = [];
  // Match opening <span data-type="aaya" ...> tags and balance nested <span>...</span> cleanly
  const openRegex = /<span\b([^>]*\bdata-type=["']aaya["'][^>]*)>/gi;
  let m: RegExpExecArray | null;

  while ((m = openRegex.exec(html)) !== null) {
    const attrs = m[1];
    const ayahNumMatch = attrs.match(/\bdata-aaya=["'](\d+)["']/i);
    if (!ayahNumMatch) continue;
    const numberInSurah = parseInt(ayahNumMatch[1], 10);
    const juz = parseInt(attrs.match(/\bdata-juz=["'](\d+)["']/i)?.[1] ?? '1', 10);
    const ruku = parseInt(attrs.match(/\bdata-ruku=["'](\d+)["']/i)?.[1] ?? '1', 10);
    const manzil = parseInt(attrs.match(/\bdata-manzil=["'](\d+)["']/i)?.[1] ?? '1', 10);

    // Walk forward tracking nested <span> depth to get the full ayah inner HTML
    let idx = openRegex.lastIndex;
    let depth = 1;
    const spanTagRegex = /<\/?span\b[^>]*>/gi;
    spanTagRegex.lastIndex = idx;
    let tagMatch: RegExpExecArray | null;
    let endIdx = html.length;
    while ((tagMatch = spanTagRegex.exec(html)) !== null) {
      if (tagMatch[0].startsWith('</')) {
        depth--;
        if (depth === 0) {
          endIdx = tagMatch.index;
          break;
        }
      } else {
        depth++;
      }
    }

    const inner = html.slice(idx, endIdx);
    openRegex.lastIndex = Math.min(html.length, endIdx + 7);

    // Tokenize inner HTML into safe typed segments (text runs + ramooz/eoa/ruku markers)
    const segments: PakistaniSegment[] = [];
    const wordTextParts: string[] = [];
    const markerRegex = /<span\b([^>]*)>([\s\S]*?)<\/span>/gi;
    let cursor = 0;
    let sub: RegExpExecArray | null;

    while ((sub = markerRegex.exec(inner)) !== null) {
      if (sub.index > cursor) {
        const plain = inner
          .slice(cursor, sub.index)
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (plain) {
          segments.push({ type: 'text', text: plain });
          wordTextParts.push(plain);
        }
      }
      const subAttrs = sub[1];
      const subType = (subAttrs.match(/\bdata-type=["']([^"']+)["']/i)?.[1] ?? '').toLowerCase();
      const subText = sub[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      if (subText) {
        if (subType === 'eoa') {
          segments.push({ type: 'eoa', text: subText });
        } else if (subType === 'ruku') {
          segments.push({ type: 'ruku', text: subText });
        } else if (subType === 'ra') {
          segments.push({ type: 'ra', text: subText });
        } else if (subType === 'sajda' || subType === 'reh') {
          segments.push({ type: 'sajda', text: subText });
        } else if (!subType.endsWith('-izafi') && subType !== 'hashiya' && subType !== 'reh-hashiya') {
          segments.push({ type: 'text', text: subText });
          wordTextParts.push(subText);
        }
      }
      cursor = sub.index + sub[0].length;
    }

    if (cursor < inner.length) {
      const tail = inner.slice(cursor).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (tail) {
        segments.push({ type: 'text', text: tail });
        wordTextParts.push(tail);
      }
    }

    ayahs.push({
      numberInSurah,
      juz,
      ruku,
      manzil,
      text: wordTextParts.join(' ').replace(/\s+/g, ' ').trim(),
      segments,
    });
  }

  return {
    surahNumber: surahNum,
    heading,
    tasmia,
    ayahs,
  };
}

app.get('/api/quran/pakistani-surah/:surah', async (req: Request, res: Response) => {
  try {
    const surahNum = Number(req.params.surah);
    if (!Number.isInteger(surahNum) || surahNum < 1 || surahNum > 114) {
      res.status(400).json({ error: 'Surah number must be an integer between 1 and 114.' });
      return;
    }

    const cached = pakSurahCache.get(surahNum);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.json(cached.data);
      return;
    }

    const fileName = `${String(surahNum).padStart(3, '0')}.html`;
    const candidates = [
      `https://cdn.jsdelivr.net/gh/lateef-shaikh/pakistani-mushaf@master/${fileName}`,
      `https://raw.githubusercontent.com/lateef-shaikh/pakistani-mushaf/master/${fileName}`,
    ];

    let rawHtml: string | null = null;
    for (const url of candidates) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const upstream = await fetch(url, { signal: controller.signal });
        if (upstream.ok) {
          rawHtml = await upstream.text();
          break;
        }
      } catch {
        // Try fallback mirror
      } finally {
        clearTimeout(timer);
      }
    }

    if (!rawHtml || rawHtml.length < 100) {
      res.status(502).json({ error: 'Unable to load Pakistani Mushaf HTML5 surah text.' });
      return;
    }

    const parsed = parsePakistaniSurahHtml(rawHtml, surahNum);
    if (pakSurahCache.size >= PAK_SURAH_CACHE_MAX) {
      const oldest = pakSurahCache.keys().next().value;
      if (oldest !== undefined) pakSurahCache.delete(oldest);
    }
    pakSurahCache.set(surahNum, {
      data: parsed,
      expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 7,
    });

    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.json(parsed);
  } catch (err) {
    console.error('Error loading Pakistani Mushaf HTML5 surah:', err);
    res.status(502).json({ error: 'Failed to parse Pakistani Mushaf HTML5 surah.' });
  }
});

// Transcribe user's Arabic Quran recitation audio verbatim using gemini-3.5-transcribe
app.post('/api/recite/transcribe', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please check Settings > Secrets.',
      });
      return;
    }

    const { audioBase64, mimeType } = req.body ?? {};
    if (typeof audioBase64 !== 'string' || audioBase64.length < 100) {
      res.status(400).json({ error: 'No audio recording was received. Please record your recitation and try again.' });
      return;
    }
    if (audioBase64.length > 16_000_000) {
      res.status(413).json({ error: 'Audio recording is too large. Please record a shorter segment (under 2 minutes).' });
      return;
    }

    const cleanMime = normalizeAudioMime(mimeType);
    if (!cleanMime) {
      res.status(400).json({ error: 'Unsupported audio format.' });
      return;
    }

    const cleanBase64 = audioBase64.replace(/^data:audio\/[a-z0-9.+-]+;base64,/i, '').trim();

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: cleanBase64,
          mime_type: cleanMime,
        },
        {
          type: 'text',
          text:
            'Transcribe this Classical Arabic Quran recitation accurately and verbatim as spoken, ' +
            'using clean Arabic letters only (no Latin letters, no digits, no commentary, no verse numbers, ' +
            'no translations, no punctuation). Preserve the exact letters and words pronounced by the reciter; ' +
            'do NOT invent missing words and do NOT auto-correct real mistakes. Listen carefully for soft endings, ' +
            'elongations (madd), nasalization (ghunnah), and echoing consonants (qalqalah). ' +
            'If the audio contains only silence or noise with no Arabic speech, return an empty string.',
        },
      ],
      store: false,
    });

    const transcript = (interaction.output_text ?? '')
      .replace(/```[\s\S]*?```/g, '')
      .replace(/["'«»“”.,!?،؛؟\d٠-٩۰-۹]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    res.json({ transcript });
  } catch (err) {
    console.error('Transcription error:', err);
    const details = extractErrorDetails(err);
    res.status(details.status).json({ error: details.message });
  }
});

// Generate spoken Arabic correction audio via gemini-3.8-flash-lite-tts
app.post('/api/recite/tts-correct', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please check Settings > Secrets.',
      });
      return;
    }

    const body = req.body ?? {};
    const mode = body.mode === 'word' ? 'word' : 'summary';
    const rawLang = typeof body.language === 'string' ? body.language.toLowerCase() : 'tr';
    const language = ALLOWED_LANGS.has(rawLang) ? rawLang : 'tr';

    let spokenText = '';
    let style =
      'Deep, calm, resonant, dignified male Qari reciting Classical Arabic in authentic measured tartīl — smooth, melodic, reverent Quranic recitation honoring proper makhārij al-ḥurūf, full harakat, madd elongations, nasalized ghunnah, crisp qalqalah, and natural waqf pauses, in one unbroken continuous breath flow with zero conversational tone and no chopped phrases.';

    if (mode === 'word') {
      const targetWord = safeCleanString(body.targetText, 1800)
        .replace(/[\u06DD\u06DE\u06E9۝۞۩]+/g, ' ')
        .replace(/\.\.\.|…/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!targetWord) {
        res.status(400).json({ error: 'Missing target Arabic word or phrase.' });
        return;
      }
      spokenText = targetWord;
    } else {
      const rawMistakes = Array.isArray(body.mistakes) ? body.mistakes : [];
      const mistakes: Array<{ expectedText: string; spokenText: string; status: 'skipped' | 'extra' | 'wrong' }> = rawMistakes
        .filter((m: any) => m && typeof m.expectedText === 'string' && m.expectedText.trim().length > 0)
        .slice(0, 8)
        .map((m: any) => ({
          expectedText: safeCleanString(m.expectedText, 120),
          spokenText: safeCleanString(m.spokenText, 120),
          status: m.status === 'skipped' ? 'skipped' : m.status === 'extra' ? 'extra' : 'wrong',
        }));

      if (mistakes.length === 0) {
        const praise: Record<string, string> = {
          tr: 'Maşallah! Okumanızda herhangi bir hata tespit edilmedi. Allah ezberinizi mübarek eylesin.',
          ug: 'ماشائاللاھ! قىرائىتىڭىزدا ھېچقانداق خاتالىق بايقالمىدى. ئاللاھ ھىفزىڭىزنى مۇبارەك قىلسۇن.',
          ar: 'ما شاء الله! قراءتك صحيحة دون أخطاء. بارك الله في حفظك وثبّت القرآن في قلبك.',
          en: 'MashaAllah! No mistakes were detected in your recitation. May your memorization be blessed.',
        };
        spokenText = praise[language];
        style = 'Deep, warm, calm, encouraging male teacher voice speaking smoothly and naturally.';
      } else {
        const intro: Record<string, string> = {
          tr: 'Dikkat edilmesi gereken kelimeler şunlardır. Tamamını dikkatle dinleyin: ',
          ug: 'دىققەت قىلىشقا تېگىشلىك سۆزلەر تۆۋەندىكىچە: ',
          ar: 'الكلمات التي تحتاج إلى تصحيح هي: ',
          en: 'Here are the words to review: ',
        };
        const itemsToSpeak = mistakes
          .filter((m) => m.status !== 'extra')
          .map((m) => m.expectedText)
          .filter(Boolean);

        if (itemsToSpeak.length === 0) {
          const extraNote: Record<string, string> = {
            tr: 'Bazı fazladan kelimeler okundu. Ayeti bütün olarak yavaşça tekrar edelim.',
            ug: 'بەزى ئارتۇق سۆزلەر ئوقۇلدى. ئايەتنى پۈتۈن ھالدا قايتا ئوقۇيلى.',
            ar: 'تمت قراءة كلمات زائدة. لنعد قراءة الآية كاملة ببطء وتأنٍ.',
            en: 'A few extra words were added. Let us recite the full verse calmly.',
          };
          spokenText = extraNote[language];
        } else {
          // Join smoothly without ellipsis pauses so Gemini never chops the Arabic recitation
          spokenText = `${intro[language]}${itemsToSpeak.join('، ')}`;
        }
      }
    }

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: spokenText,
          annotations: [
            {
              type: 'speech_metadata',
              style,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            voice: 'Charon',
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'Voice synthesis returned no audio. Please try again.' });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      spokenText,
    });
  } catch (err) {
    console.error('TTS correction error:', err);
    const details = extractErrorDetails(err);
    res.status(details.status).json({ error: details.message });
  }
});

// Concise written coaching note in user's chosen language (optional helper)
app.post('/api/recite/coach', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please check Settings > Secrets.',
      });
      return;
    }

    const body = req.body ?? {};
    const rawLang = typeof body.language === 'string' ? body.language.toLowerCase() : 'tr';
    const language = ALLOWED_LANGS.has(rawLang) ? rawLang : 'tr';
    const langNames: Record<string, string> = {
      tr: 'Turkish',
      ug: 'Uyghur (Arabic script / ئۇيغۇرچە)',
      ar: 'Arabic',
      en: 'English',
    };

    const rawMistakes = Array.isArray(body.mistakes) ? body.mistakes : [];
    const mistakes = rawMistakes.slice(0, 8).map((m: any) => ({
      status: m?.status === 'skipped' ? 'skipped' : m?.status === 'extra' ? 'extra' : 'wrong',
      expected: safeCleanString(m?.expectedText, 80),
      spoken: safeCleanString(m?.spokenText, 80),
      ayah: Number(m?.ayahNumberInSurah) || 0,
    }));

    if (mistakes.length === 0) {
      res.json({ tip: '' });
      return;
    }

    const summary = mistakes
      .map((m: any) => `- Ayah ${m.ayah} (${m.status}): expected "${m.expected}", recited "${m.spoken || '(skipped)'}"`)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input:
        `You are a gentle, knowledgeable Quran memorization (Hifz) teacher.\n` +
        `Review these recitation mistakes:\n${summary}\n\n` +
        `Write 2 concise, practical sentences in ${langNames[language]} giving encouragement and a brief memory or pronunciation tip for the missed words. ` +
        `Do not use markdown headers or bullet lists.`,
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });

    res.json({ tip: (interaction.output_text ?? '').trim() });
  } catch (err) {
    console.error('Coach note error:', err);
    const details = extractErrorDetails(err);
    res.status(details.status).json({ error: details.message });
  }
});

app.get('/api/download/github-zip', (_req: Request, res: Response) => {
  const zipPath = path.resolve(__dirname, 'kuranim-github.zip');
  if (!zipPath.startsWith(__dirname + path.sep) || !fs.existsSync(zipPath)) {
    res.status(404).json({ error: 'ZIP archive not found.' });
    return;
  }
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="kuranim-github.zip"');
  res.sendFile(zipPath);
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (indexFile.startsWith(distDir + path.sep) && fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('App build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kur'an'ım server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
