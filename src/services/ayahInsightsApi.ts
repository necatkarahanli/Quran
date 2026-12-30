// Real, CORS-enabled live Quran Translation & Tafsir fetcher with localStorage + memory caching.
// Sources:
// - Translations & Arabic Uthmani text: api.alquran.cloud (Diyanet, Muhammad Saleh, Sahih Int'l, Muyassar)
// - Tafsir: cdn.jsdelivr.net/gh/spa5k/tafsir_api (Turkish, Uyghur, Arabic, English classical tafsirs)

import { getSurahLocalizedName, getSurahMeta } from '../data/quranIndex';
import type { Language } from '../types';

export interface TafsirEditionOption {
  slug: string;
  label: string;
}

export const TAFSIR_EDITIONS_BY_LANG: Record<Language, TafsirEditionOption[]> = {
  tr: [
    { slug: 'turkish-mokhtasar', label: 'El-Muhtasar' },
    { slug: 'turkish-tafsir-as-saadi-turkish', label: 'Es-Sa‘dî' },
    { slug: 'tr-tafsir-ibne-kathir', label: 'İbn Kesîr' },
  ],
  ug: [
    { slug: 'uyghur-mokhtasar', label: 'مۇختەسەر تەفسىرى' },
    { slug: 'ar-tafsir-muyassar', label: 'التفسير الميسر' },
  ],
  ar: [
    { slug: 'ar-tafsir-muyassar', label: 'الميسّر' },
    { slug: 'ar-tafsir-al-mukhtasar', label: 'المختصر' },
    { slug: 'ar-tafsir-as-saadi', label: 'السعدي' },
  ],
  en: [
    { slug: 'en-tafsir-al-mukhtasar', label: 'Al-Mukhtasar' },
    { slug: 'en-tafisr-ibn-kathir', label: 'Ibn Kathir' },
    { slug: 'en-al-jalalayn', label: 'Al-Jalalayn' },
  ],
};

const TRANSLATION_EDITION_BY_LANG: Record<Language, { id: string; label: string }> = {
  tr: { id: 'tr.diyanet', label: 'Diyanet İşleri Meali' },
  ug: { id: 'ug.saleh', label: 'مۇھەممەد سالىھ تەرجىمىسى' },
  ar: { id: 'ar.muyassar', label: 'التفسير الميسر' },
  en: { id: 'en.sahih', label: 'Sahih International' },
};

const CACHE_KEY = 'kuranim_ayah_insights_v1';
const MAX_CACHE_ENTRIES = 120;

interface CacheEntry {
  text: string;
  sourceLabel: string;
  ts: number;
}

const memCache = new Map<string, CacheEntry>();
let cacheLoaded = false;

function ensureCacheLoaded(): void {
  if (cacheLoaded || typeof window === 'undefined') return;
  cacheLoaded = true;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CacheEntry>;
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v.text === 'string') {
        memCache.set(k, v);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

function saveCacheEntry(key: string, entry: CacheEntry): void {
  ensureCacheLoaded();
  memCache.set(key, entry);
  if (typeof window === 'undefined') return;
  try {
    if (memCache.size > MAX_CACHE_ENTRIES) {
      const sorted = Array.from(memCache.entries()).sort((a, b) => a[1].ts - b[1].ts);
      const dropCount = memCache.size - MAX_CACHE_ENTRIES;
      for (let i = 0; i < dropCount; i++) {
        memCache.delete(sorted[i][0]);
      }
    }
    const obj: Record<string, CacheEntry> = {};
    for (const [k, v] of memCache.entries()) obj[k] = v;
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore quota errors
  }
}

function getCacheEntry(key: string): CacheEntry | null {
  ensureCacheLoaded();
  return memCache.get(key) ?? null;
}

export async function fetchAyahArabicText(
  surahNumber: number,
  ayahNumberInSurah: number,
): Promise<string> {
  const key = `ar-text:${surahNumber}:${ayahNumberInSurah}`;
  const cached = getCacheEntry(key);
  if (cached) return cached.text;

  const res = await fetch(
    `https://api.alquran.cloud/v1/ayah/${surahNumber}:${ayahNumberInSurah}/quran-uthmani`,
  );
  if (!res.ok) throw new Error('Arabic verse fetch failed');
  const json = (await res.json()) as { data?: { text?: string } };
  const text = (json.data?.text || '').trim();
  if (!text) throw new Error('Empty Arabic verse response');
  saveCacheEntry(key, { text, sourceLabel: 'Uthmani', ts: Date.now() });
  return text;
}

export async function fetchAyahTranslation(
  surahNumber: number,
  ayahNumberInSurah: number,
  lang: Language,
): Promise<{ text: string; sourceLabel: string }> {
  const ed = TRANSLATION_EDITION_BY_LANG[lang];
  const key = `tr:${ed.id}:${surahNumber}:${ayahNumberInSurah}`;
  const cached = getCacheEntry(key);
  if (cached) return { text: cached.text, sourceLabel: cached.sourceLabel };

  const res = await fetch(
    `https://api.alquran.cloud/v1/ayah/${surahNumber}:${ayahNumberInSurah}/${ed.id}`,
  );
  if (!res.ok) throw new Error('Translation fetch failed');
  const json = (await res.json()) as { data?: { text?: string } };
  const text = (json.data?.text || '').trim();
  if (!text) throw new Error('Empty translation response');

  const entry: CacheEntry = { text, sourceLabel: ed.label, ts: Date.now() };
  saveCacheEntry(key, entry);
  return { text, sourceLabel: ed.label };
}

export async function fetchAyahTafsir(
  surahNumber: number,
  ayahNumberInSurah: number,
  slug: string,
  sourceLabel: string,
): Promise<{ text: string; sourceLabel: string }> {
  const key = `tf:${slug}:${surahNumber}:${ayahNumberInSurah}`;
  const cached = getCacheEntry(key);
  if (cached) return { text: cached.text, sourceLabel: cached.sourceLabel };

  const res = await fetch(
    `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/${encodeURIComponent(slug)}/${surahNumber}/${ayahNumberInSurah}.json`,
  );
  if (!res.ok) throw new Error('Tafsir fetch failed');
  const json = (await res.json()) as { text?: string };
  const text = (json.text || '').trim();
  if (!text) throw new Error('Empty tafsir response');

  const entry: CacheEntry = { text, sourceLabel, ts: Date.now() };
  saveCacheEntry(key, entry);
  return { text, sourceLabel };
}

export function formatAyahShareText(params: {
  surahNumber: number;
  ayahNumberInSurah: number;
  arabicText: string;
  lang: Language;
  extraText?: string;
  extraLabel?: string;
}): string {
  const meta = getSurahMeta(params.surahNumber);
  const surahName = getSurahLocalizedName(
    params.surahNumber,
    params.lang,
    meta?.englishName || `Surah ${params.surahNumber}`,
  );
  const lines: string[] = [];
  if (params.arabicText) {
    lines.push(params.arabicText);
    lines.push('');
  }
  if (params.extraText) {
    if (params.extraLabel) lines.push(`${params.extraLabel}:`);
    lines.push(params.extraText);
    lines.push('');
  }
  lines.push(`— ${surahName} (${params.surahNumber}:${params.ayahNumberInSurah})`);
  return lines.join('\n');
}
