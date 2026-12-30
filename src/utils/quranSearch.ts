import { getJuzForPage, getSurahLocalizedName, getSurahMeta } from '../data/quranIndex';
import { normalizeArabicWord } from './arabicAlign';
import type { Language } from '../types';

interface RawLineSegment {
  l: number;
  t: string;
}

type RawEntry = [number, number, number, RawLineSegment[]];

interface RawJuzFile {
  j: number;
  d: RawEntry[];
}

export interface SearchableAyah {
  key: string; // "surah:ayah"
  surahNumber: number;
  numberInSurah: number;
  page: number;
  juz: number;
  text: string;
  normText: string;
  normTokens: string[];
  surahNameArabic: string;
}

export interface AyahSearchResult extends SearchableAyah {
  score: number;
  matchType: 'exact' | 'phrase' | 'fuzzy' | 'surah';
}

const LOCAL_DB_BASE = '/quran-madina/assets/db/v2/Madina-1405H';

let indexPromise: Promise<SearchableAyah[]> | null = null;
let cachedIndex: SearchableAyah[] | null = null;

function cleanAyahText(raw: string): string {
  return raw
    .replace(/\u06DD[\u0660-\u0669\u06F0-\u06F90-9]*/g, ' ')
    .replace(/[\u06DE\u06E9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripLeadingPrefixes(tokens: string[]): string[] {
  let t = tokens;
  // Strip optional Isti'adha ("أعوذ بالله من الشيطان الرجيم")
  if (t.length >= 5 && t[0].startsWith('اعوذ') && t[1].includes('الله')) {
    t = t.slice(5);
  }
  // Strip optional Bismillah ("بسم الله الرحمن الرحيم")
  if (
    t.length >= 4 &&
    t[0] === 'بسم' &&
    t[1].includes('الله') &&
    t[2].startsWith('الرحم') &&
    t[3].startsWith('الرحيم')
  ) {
    t = t.slice(4);
  }
  return t.length > 0 ? t : tokens;
}

function tokenCloseMatch(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length >= 3 && b.includes(a)) return true;
  if (b.length >= 3 && a.includes(b)) return true;
  // Check consonant skeleton (ignoring alef differences for Uthmani vs Imla'i)
  const aNoA = a.replace(/ا/g, '');
  const bNoA = b.replace(/ا/g, '');
  if (aNoA.length >= 3 && aNoA === bNoA) return true;
  // Quick 1-edit distance check for short spoken ASR slips
  if (Math.abs(a.length - b.length) <= 1 && a.length >= 4) {
    let i = 0;
    let j = 0;
    let diffs = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) {
        i++;
        j++;
      } else {
        diffs++;
        if (diffs > 1) return false;
        if (a.length > b.length) i++;
        else if (b.length > a.length) j++;
        else {
          i++;
          j++;
        }
      }
    }
    return diffs + (a.length - i) + (b.length - j) <= 1;
  }
  return false;
}

/**
 * Loads all 6,236 Medina Mushaf (1405H) ayahs from the bundled local 30-juz JSON files once
 * into RAM for instant zero-network offline search & "recite to navigate" voice search.
 */
export async function ensureFullQuranSearchIndex(): Promise<SearchableAyah[]> {
  if (cachedIndex) return cachedIndex;
  if (indexPromise) return indexPromise;

  indexPromise = (async () => {
    const juzNumbers = Array.from({ length: 30 }, (_, i) => i + 1);
    const files = await Promise.all(
      juzNumbers.map((num) => {
        const padded = String(num).padStart(2, '0');
        return fetch(`${LOCAL_DB_BASE}/juz-${padded}.json`)
          .then((r) => (r.ok ? (r.json() as Promise<RawJuzFile>) : null))
          .catch(() => null);
      }),
    );

    const seen = new Set<string>();
    const items: SearchableAyah[] = [];

    for (const file of files) {
      if (!file || !Array.isArray(file.d)) continue;
      for (const entry of file.d) {
        const [suraIdx0, ayaSlot, pageNum, segs] = entry;
        if (ayaSlot < 2) continue;
        const surahNumber = suraIdx0 + 1;
        const numberInSurah = ayaSlot - 1;
        const key = `${surahNumber}:${numberInSurah}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const text = cleanAyahText((segs || []).map((s) => s.t || '').join(' '));
        const rawTokens = text.split(' ').filter(Boolean);
        const normTokens = rawTokens.map(normalizeArabicWord).filter(Boolean);
        const meta = getSurahMeta(surahNumber);

        items.push({
          key,
          surahNumber,
          numberInSurah,
          page: pageNum,
          juz: getJuzForPage(pageNum).number,
          text,
          normText: normTokens.join(' '),
          normTokens,
          surahNameArabic: meta?.arabicName ?? '',
        });
      }
    }

    items.sort((a, b) =>
      a.surahNumber !== b.surahNumber
        ? a.surahNumber - b.surahNumber
        : a.numberInSurah - b.numberInSurah,
    );
    cachedIndex = items;
    return items;
  })().catch(() => {
    indexPromise = null;
    return [];
  });

  return indexPromise;
}

/**
 * Searches all 6,236 ayahs offline in milliseconds by Arabic recitation/text or Surah name.
 * Strips optional Ta'awwudh & Basmalah automatically (inspired by quran_tarteel VoiceSearchController).
 */
export async function searchAllAyahsOffline(
  rawQuery: string,
  language: Language,
  limit = 18,
): Promise<AyahSearchResult[]> {
  const trimmed = rawQuery.trim();
  if (trimmed.length < 2) return [];

  const index = await ensureFullQuranSearchIndex();
  if (index.length === 0) return [];

  // Check if query looks like a plain page number (1..604)
  const numeric = Number(trimmed);
  if (Number.isInteger(numeric) && numeric >= 1 && numeric <= 604) {
    const firstOnPage = index.find((a) => a.page === numeric);
    if (firstOnPage) {
      return [{ ...firstOnPage, score: 1000, matchType: 'surah' }];
    }
  }

  const rawLatinLower = trimmed.toLowerCase();
  const isArabicQuery = /[\u0600-\u06FF]/.test(trimmed);

  // If user typed a Latin/Turkish/Uyghur surah name (e.g., "Mülk", "Yasin", "Fatiha")
  const results: AyahSearchResult[] = [];
  if (!isArabicQuery) {
    const seenSurah = new Set<number>();
    for (const a of index) {
      if (a.numberInSurah !== 1 || seenSurah.has(a.surahNumber)) continue;
      const localName = getSurahLocalizedName(a.surahNumber, language, '').toLowerCase();
      const meta = getSurahMeta(a.surahNumber);
      const candidates = [
        localName,
        meta?.turkishName.toLowerCase() ?? '',
        meta?.englishName.toLowerCase() ?? '',
        meta?.uyghurName.toLowerCase() ?? '',
      ];
      if (candidates.some((c) => c.includes(rawLatinLower))) {
        seenSurah.add(a.surahNumber);
        results.push({ ...a, score: 90, matchType: 'surah' });
      }
    }
    return results.slice(0, limit);
  }

  // Arabic text or live microphone transcript search
  const splitNorm = trimmed
    .replace(/[\u060C\u061B\u061F.,!?;:()\[\]{}"'«»“”]/g, ' ')
    .split(/\s+/)
    .map(normalizeArabicWord)
    .filter(Boolean);

  if (splitNorm.length === 0) return [];
  const queryTokens = stripLeadingPrefixes(splitNorm);
  const queryNormPhrase = queryTokens.join(' ');

  // Also check if user searched an Arabic surah name
  const matchingSurahs = new Set<number>();
  for (let s = 1; s <= 114; s++) {
    const meta = getSurahMeta(s);
    if (!meta) continue;
    const sNorm = normalizeArabicWord(meta.arabicName.replace(/^سورة\s+/, ''));
    if (sNorm && (sNorm === queryNormPhrase || (queryNormPhrase.length >= 3 && sNorm.includes(queryNormPhrase)))) {
      matchingSurahs.add(s);
    }
  }

  for (const ayah of index) {
    // 1. Exact phrase match
    if (ayah.normText === queryNormPhrase) {
      results.push({ ...ayah, score: 100, matchType: 'exact' });
      continue;
    }
    if (ayah.normText.includes(queryNormPhrase)) {
      const lengthBonus = Math.min(20, (queryNormPhrase.length / Math.max(1, ayah.normText.length)) * 20);
      results.push({ ...ayah, score: 80 + lengthBonus, matchType: 'phrase' });
      continue;
    }

    // 2. Surah name first-ayah boost
    if (ayah.numberInSurah === 1 && matchingSurahs.has(ayah.surahNumber)) {
      results.push({ ...ayah, score: 78, matchType: 'surah' });
      continue;
    }

    // 3. Token-level fuzzy / ordered match (handles ASR word slips & dropped dagger alef)
    if (queryTokens.length >= 1) {
      let matched = 0;
      let orderedBonus = 0;
      let lastPos = -1;
      for (const qt of queryTokens) {
        let foundPos = -1;
        for (let k = 0; k < ayah.normTokens.length; k++) {
          if (tokenCloseMatch(qt, ayah.normTokens[k])) {
            foundPos = k;
            break;
          }
        }
        if (foundPos >= 0) {
          matched++;
          if (foundPos > lastPos) orderedBonus += 1;
          lastPos = foundPos;
        }
      }

      const ratio = matched / queryTokens.length;
      if ((queryTokens.length === 1 && matched === 1) || (queryTokens.length >= 2 && ratio >= 0.6)) {
        const orderScore = queryTokens.length > 0 ? (orderedBonus / queryTokens.length) * 15 : 0;
        const score = Math.round(ratio * 58 + orderScore);
        results.push({ ...ayah, score, matchType: 'fuzzy' });
      }
    }
  }

  results.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.page - b.page));
  return results.slice(0, limit);
}
