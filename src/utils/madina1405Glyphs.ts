// Offline loader & converter for authentic Medina Mushaf 1405H (QMH Old Madina) glyphs.
// Ensures Pakistani 15-line HTML5 pages render the EXACT same letter shapes, hamza forms,
// open tanween marks, dagger alifs, waqf placement, Surah titles, and Ayah rosettes as Medina 1405H.

const BASE_1405_DIR = '/quran-madina/assets/db/v2/Madina-1405H';

interface Madina1405Segment {
  l: number;
  t: string;
}

type Madina1405Entry = [number, number, number, Madina1405Segment[]];

interface Madina1405JuzFile {
  j: number;
  d: Madina1405Entry[];
}

interface Madina1405Manifest {
  suras?: Array<[string, number, string[]]>;
}

const loadedJuz = new Set<number>();
const loadingJuz = new Map<number, Promise<void>>();
const ayahWordsMap = new Map<string, string[]>(); // "surah:ayah" -> exact 1405H spoken words
let manifestSuras: string[] | null = null;
let manifestPromise: Promise<void> | null = null;

const REAL_WORD_REGEX = /[\u0621-\u064A\u066E-\u06D3]/;

/**
 * Synchronous converter from standard Uthmani Unicode (e.g. api.qurancdn.com)
 * to exact QMH Old Madina (1405H) glyph encoding so there is zero flash before juz JSON finishes loading.
 */
export function toMadina1405Text(raw: string): string {
  return raw
    .replace(/[\u200B-\u200F\uFEFF]/g, '')
    .replace(/[\u08D3-\u08EF\u08F3-\u08FF]/g, '') // drop IndoPak-only combining marks, keep open tanween U+08F0..U+08F2
    .replace(/\u06CC|\u06CE|\u06D0|\u06D2|\u06D3/g, 'ي')
    .replace(/\u06A9|\u06AA/g, 'ك')
    .replace(/\u06BE|\u06C0|\u06C1|\u06C2|\u06D5/g, 'ه')
    .replace(/\u06C3/g, 'ة')
    .replace(/\u06E1/g, '\u0652') // Pakistani sukoon -> standard 1405H sukun
    .replace(/\u0640\u0670/g, '\u0670') // tatweel + dagger alif -> direct dagger alif
    .replace(/\u0623/g, '\u0627\u0654') // أ -> أ (NFD used by QMH Old Madina)
    .replace(/\u0625/g, '\u0627\u0655') // إ -> إ
    .replace(/\u0624/g, '\u0648\u0654') // ؤ -> ؤ
    .replace(/\u0626/g, '\u064A\u0654') // ئ -> ئ
    .replace(/\u064B\u06ED/g, '\u08F0') // assimilated fathatan -> open tanween
    .replace(/\u064C\u06ED/g, '\u08F1') // assimilated dammatan
    .replace(/\u064D\u06ED/g, '\u08F2') // assimilated kasratan
    .replace(/\s+([\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8])/g, '$1'); // attach waqf signs tightly
}

function ensureManifestLoaded(): Promise<void> {
  if (manifestSuras) return Promise.resolve();
  if (manifestPromise) return manifestPromise;

  manifestPromise = fetch(`${BASE_1405_DIR}/manifest.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((data: Madina1405Manifest | null) => {
      if (data?.suras && Array.isArray(data.suras)) {
        manifestSuras = data.suras.map((s) => s[0] || '');
      }
    })
    .catch(() => {
      manifestPromise = null;
    });

  return manifestPromise;
}

function loadJuz(juz: number): Promise<void> {
  const clamped = Math.max(1, Math.min(30, Math.floor(juz)));
  if (loadedJuz.has(clamped)) return Promise.resolve();
  const existing = loadingJuz.get(clamped);
  if (existing) return existing;

  const file = `${BASE_1405_DIR}/juz-${String(clamped).padStart(2, '0')}.json`;
  const promise = fetch(file)
    .then((r) => (r.ok ? r.json() : null))
    .then((data: Madina1405JuzFile | null) => {
      if (!data?.d) return;
      for (const entry of data.d) {
        const [sIdx, aNum, _page, segs] = entry;
        // Across all 114 surahs in Madina-1405H: aNum === 0 is title, aNum === 1 is basmala, aNum >= 2 is ayah (aNum - 1)
        if (aNum < 2 || !Array.isArray(segs)) continue;
        const surahNumber = sIdx + 1;
        const ayahNumberInSurah = aNum - 1;
        const fullText = segs.map((s) => s.t).join(' ');
        const realWords = fullText
          .split(/\s+/)
          .filter((tok) => REAL_WORD_REGEX.test(tok));
        if (realWords.length > 0) {
          ayahWordsMap.set(`${surahNumber}:${ayahNumberInSurah}`, realWords);
        }
      }
      loadedJuz.add(clamped);
    })
    .catch(() => {
      // Allow retry later if offline/transient error
    })
    .finally(() => {
      loadingJuz.delete(clamped);
    });

  loadingJuz.set(clamped, promise);
  return promise;
}

/**
 * Ensures the authentic Medina 1405H manifest and neighboring juz glyph tables are loaded
 * so even ayahs split across Pakistani/Medina juz boundaries resolve verbatim 1405H text.
 */
export async function loadMadina1405GlyphsForJuz(juz: number): Promise<void> {
  const targets = [juz, juz - 1, juz + 1].filter((j) => j >= 1 && j <= 30);
  await Promise.all([ensureManifestLoaded(), ...targets.map((j) => loadJuz(j))]);
}

/**
 * Returns the exact verbatim Medina 1405H word text when available (and safely guards
 * wordIndex bounds), falling back seamlessly to `toMadina1405Text(fallbackUthmani)`.
 */
export function getMadina1405WordText(
  surahNumber: number,
  ayahNumberInSurah: number,
  wordIndex: number,
  fallbackUthmani: string,
  expectedAyahWordCount?: number,
): string {
  const list = ayahWordsMap.get(`${surahNumber}:${ayahNumberInSurah}`);
  if (
    list &&
    wordIndex >= 0 &&
    wordIndex < list.length &&
    (expectedAyahWordCount === undefined || list.length === expectedAyahWordCount)
  ) {
    return list[wordIndex];
  }
  return toMadina1405Text(fallbackUthmani);
}

/**
 * Returns the exact Medina 1405H Surah header calligraphy title (e.g. "سُورَةُ الفَاتِحَةِ").
 */
export function getMadina1405SurahTitle(surahNumber: number, fallbackArabicName: string): string {
  if (manifestSuras && surahNumber >= 1 && surahNumber <= manifestSuras.length) {
    const exact = manifestSuras[surahNumber - 1];
    if (exact) return exact;
  }
  return toMadina1405Text(
    fallbackArabicName.startsWith('سورة') || fallbackArabicName.startsWith('سُورَة')
      ? fallbackArabicName
      : `سُورَةُ ${fallbackArabicName}`,
  );
}

/** Exact authentic Medina 1405H Bismillah string (QMH Old Madina codepoints) */
export const MEDINA_1405_BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
