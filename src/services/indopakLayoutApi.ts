import { getSurahMeta } from '../data/quranIndex';
import type { Language, QuranAyah, QuranPageData, QuranPageSurahHeader, QuranWord } from '../types';

export interface IndoPakLineWordItem {
  type: 'word' | 'end';
  id: string; // e.g. "2:5:0" (matches alignment word IDs 1-to-1)
  surahNumber: number;
  ayahNumberInSurah: number;
  globalAyahNumber: number;
  wordIndex: number; // 0-based index within ayah (only for 'word')
  textUthmani: string;
  textIndopak: string;
  wordRef?: QuranWord; // populated for 'word' items
}

export interface IndoPakSurahBannerSlot {
  surahNumber: number;
  arabicName: string;
  hasBismillah: boolean;
  bannerLine: number; // 1..15 line where Surah cartouche goes
  bismillahLine: number | null; // 1..15 line where Bismillah goes (null for Surah 1 & 9)
}

export interface IndoPak15PageData {
  page: number; // 1..610
  juz: number;
  lines: Record<number, IndoPakLineWordItem[]>; // lineNumber (1..15) -> ordered tokens
  banners: IndoPakSurahBannerSlot[];
  maxLineUsed: number;
  pageData: QuranPageData; // canonical QuranPageData for 1-to-1 voice alignment
}

interface QdcWord {
  id: number;
  position: number;
  char_type_name: 'word' | 'end' | string;
  text?: string;
  text_uthmani?: string;
  text_indopak?: string;
  line_number: number;
  page_number: number;
}

interface QdcVerse {
  id: number;
  verse_number: number;
  verse_key: string;
  hizb_number?: number;
  rub_el_hizb_number?: number;
  juz_number: number;
  page_number: number;
  words: QdcWord[];
}

interface QdcPageResponse {
  verses?: QdcVerse[];
}

const memCache = new Map<number, IndoPak15PageData>();
const inFlight = new Map<number, Promise<IndoPak15PageData | null>>();

function buildIndoPakPageData(page: number, verses: QdcVerse[], lang: Language): IndoPak15PageData {
  const lines: Record<number, IndoPakLineWordItem[]> = {};
  for (let l = 1; l <= 15; l++) lines[l] = [];

  const ayahMap = new Map<string, QuranAyah>();
  const ayahOrder: string[] = [];
  const surahHeaderMap = new Map<number, QuranPageSurahHeader>();
  const banners: IndoPakSurahBannerSlot[] = [];

  let globalWordIdx = 0;
  let maxLineUsed = 0;
  let pageJuz = verses[0]?.juz_number || 1;

  for (const verse of verses) {
    const [surahStr, ayahStr] = (verse.verse_key || '').split(':');
    const surahNumber = parseInt(surahStr, 10);
    const ayahNumberInSurah = parseInt(ayahStr, 10);
    if (!Number.isFinite(surahNumber) || !Number.isFinite(ayahNumberInSurah)) continue;

    if (!pageJuz && verse.juz_number) pageJuz = verse.juz_number;

    const surahMeta = getSurahMeta(surahNumber);
    if (!surahHeaderMap.has(surahNumber)) {
      surahHeaderMap.set(surahNumber, {
        number: surahNumber,
        nameArabic: surahMeta?.arabicName || `سورة ${surahNumber}`,
        englishName: surahMeta?.englishName || `Surah ${surahNumber}`,
        revelationType: surahMeta?.revelationType || 'Meccan',
        numberOfAyahs: surahMeta?.numberOfAyahs || 0,
      });
    }

    // Keep ONLY words printed on this exact Pakistani 15-line page
    const pageWords = (verse.words || []).filter((w) => !w.page_number || w.page_number === page);
    if (pageWords.length === 0) continue;

    const ayahKey = `${surahNumber}:${ayahNumberInSurah}`;
    const hasBismillah = ayahNumberInSurah === 1 && surahNumber !== 1 && surahNumber !== 9;

    const firstWordLine = Math.min(...pageWords.map((w) => w.line_number || 1));
    if (ayahNumberInSurah === 1) {
      // Reserve authentic printed lines above the first word of a new Surah
      if (hasBismillah) {
        const bismillahLine = firstWordLine >= 2 ? firstWordLine - 1 : null;
        const bannerLine = firstWordLine >= 3 ? firstWordLine - 2 : firstWordLine >= 2 ? 1 : 1;
        banners.push({
          surahNumber,
          arabicName: surahMeta?.arabicName || `سورة ${surahNumber}`,
          hasBismillah: true,
          bannerLine,
          bismillahLine,
        });
      } else {
        const bannerLine = firstWordLine >= 2 ? firstWordLine - 1 : 1;
        banners.push({
          surahNumber,
          arabicName: surahMeta?.arabicName || `سورة ${surahNumber}`,
          hasBismillah: false,
          bannerLine,
          bismillahLine: null,
        });
      }
    }

    const quranWords: QuranWord[] = [];
    const wordTexts: string[] = [];

    // Zero-based index counter within the ayah for real spoken words ONLY
    let realWordIdx = 0;
    for (const w of verse.words || []) {
      const isEnd = w.char_type_name === 'end';
      const belongsToPage = !w.page_number || w.page_number === page;

      if (isEnd) {
        if (belongsToPage) {
          const lineNum = Math.max(1, Math.min(15, w.line_number || 1));
          if (lineNum > maxLineUsed) maxLineUsed = lineNum;
          lines[lineNum].push({
            type: 'end',
            id: `${surahNumber}:${ayahNumberInSurah}:end`,
            surahNumber,
            ayahNumberInSurah,
            globalAyahNumber: verse.id,
            wordIndex: realWordIdx,
            textUthmani: w.text_uthmani || w.text || '',
            textIndopak: w.text_indopak || w.text || '',
          });
        }
        continue;
      }

      const myWordIdx = realWordIdx++;
      if (!belongsToPage) continue;

      const textUthmani = (w.text_uthmani || w.text || '').trim();
      const textIndopak = (w.text_indopak || w.text || textUthmani).trim();
      if (!textUthmani && !textIndopak) continue;

      const wordId = `${surahNumber}:${ayahNumberInSurah}:${myWordIdx}`;
      const wordObj: QuranWord = {
        id: wordId,
        globalIndex: globalWordIdx++,
        ayahNumberInSurah,
        surahNumber,
        wordIndex: myWordIdx,
        text: textUthmani || textIndopak,
      };

      quranWords.push(wordObj);
      wordTexts.push(textUthmani || textIndopak);

      const lineNum = Math.max(1, Math.min(15, w.line_number || 1));
      if (lineNum > maxLineUsed) maxLineUsed = lineNum;

      lines[lineNum].push({
        type: 'word',
        id: wordId,
        surahNumber,
        ayahNumberInSurah,
        globalAyahNumber: verse.id,
        wordIndex: myWordIdx,
        textUthmani: textUthmani || textIndopak,
        textIndopak,
        wordRef: wordObj,
      });
    }

    if (quranWords.length > 0 && !ayahMap.has(ayahKey)) {
      ayahOrder.push(ayahKey);
      ayahMap.set(ayahKey, {
        number: verse.id,
        numberInSurah: ayahNumberInSurah,
        surahNumber,
        surahNameArabic: surahMeta?.arabicName || `سورة ${surahNumber}`,
        surahEnglishName: surahMeta?.englishName || `Surah ${surahNumber}`,
        juz: verse.juz_number || pageJuz,
        hizbQuarter: verse.rub_el_hizb_number || 1,
        page,
        text: wordTexts.join(' '),
        hasBismillah,
        words: quranWords,
      });
    }
  }

  const ayahs = ayahOrder.map((k) => ayahMap.get(k)!).filter(Boolean);
  const pageData: QuranPageData = {
    page,
    juz: pageJuz,
    surahs: Array.from(surahHeaderMap.values()),
    ayahs,
    totalWords: globalWordIdx,
    translationEdition: null,
    lang,
    source: 'online',
  };

  return {
    page,
    juz: pageJuz,
    lines,
    banners,
    maxLineUsed,
    pageData,
  };
}

export function getCachedIndoPak15Page(page: number): IndoPak15PageData | null {
  return memCache.get(page) ?? null;
}

export async function fetchIndoPak15Page(
  page: number,
  lang: Language = 'tr',
): Promise<IndoPak15PageData | null> {
  const clamped = Math.max(1, Math.min(610, Math.floor(page)));
  const cached = memCache.get(clamped);
  if (cached) return cached;

  const existing = inFlight.get(clamped);
  if (existing) return existing;

  const promise = (async () => {
    const url = `https://api.qurancdn.com/api/qdc/verses/by_page/${clamped}?words=true&word_fields=text_indopak,text_uthmani,line_number,page_number&mushaf=6&per_page=50`;
    try {
      const resp = await fetch(url);
      if (!resp.ok) return null;
      const json = (await resp.json()) as QdcPageResponse;
      if (!json.verses || json.verses.length === 0) return null;
      const built = buildIndoPakPageData(clamped, json.verses, lang);
      memCache.set(clamped, built);
      return built;
    } catch {
      return null;
    }
  })().finally(() => {
    inFlight.delete(clamped);
  });

  inFlight.set(clamped, promise);
  return promise;
}

export function prefetchIndoPak15Neighbors(page: number, lang: Language = 'tr'): void {
  if (page + 1 <= 610 && !memCache.has(page + 1)) {
    fetchIndoPak15Page(page + 1, lang).catch(() => {});
  }
  if (page - 1 >= 1 && !memCache.has(page - 1)) {
    fetchIndoPak15Page(page - 1, lang).catch(() => {});
  }
}
