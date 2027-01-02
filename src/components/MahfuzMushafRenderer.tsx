import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Languages, Loader2, Minus, Plus } from 'lucide-react';
import { MUTASHABIHAT_MAP } from '../data/mutashabihat';
import {
  SURAH_LIST,
  getJuzForPage,
  getSurahLocalizedName,
  getSurahMeta,
  toArabicDigits,
} from '../data/quranIndex';
import { getFirstLetterHint, normalizeArabicWord } from '../utils/arabicAlign';
import { getCachedPageOffline } from '../utils/offlineDb';
import { fetchTranslationOnline, loadLocalQuranPage } from '../utils/localQuranDb';
import {
  getTajweedHexColor,
  getWordTajweedRule,
  type ActiveTajweedRule,
} from '../utils/tajweed';
import type {
  AlignmentStatus,
  HideMode,
  Language,
  PracticeMode,
  QuranAyah,
  QuranPageData,
  QuranWord,
  RecitationResult,
  StoredMistakeRecord,
  WordAlignment,
} from '../types';
import type { Translations } from '../i18n/translations';

export type MahfuzScope = 'page' | 'surah' | 'juz';
type MahfuzAccentId = 'emerald' | 'burgundy' | 'petrol' | 'stone' | 'indigo';
type MahfuzTrLang = 'tr' | 'ug' | 'en';

const MAHFUZ_ACCENT_STORAGE_KEY = 'quranim.mahfuzAccent';
const MAHFUZ_SCOPE_STORAGE_KEY = 'quranim.mahfuzScope';
const MAHFUZ_TR_OPEN_STORAGE_KEY = 'quranim.mahfuzTrOpen';
const MAHFUZ_TR_LANG_STORAGE_KEY = 'quranim.mahfuzTrLang';
const MAHFUZ_FONT_SIZE_STORAGE_KEY = 'quranim.mahfuzFontSize';
const MIN_MAHFUZ_FONT = 18;
const MAX_MAHFUZ_FONT = 58;

const MAHFUZ_TR_LANGS: { id: MahfuzTrLang; code: string; label: string }[] = [
  { id: 'tr', code: 'TR', label: 'Türkçe' },
  { id: 'ug', code: 'UG', label: 'ئۇيغۇرچە' },
  { id: 'en', code: 'EN', label: 'English' },
];

const MAHFUZ_ACCENTS: Record<
  MahfuzAccentId,
  {
    light: string;
    dark: string;
    frameLight: string;
    frameDark: string;
    tintLight: string;
    tintDark: string;
    label: Record<Language, string>;
  }
> = {
  emerald: {
    light: '#0f5c41',
    dark: '#55e6a5',
    frameLight: 'rgba(15, 92, 65, 0.22)',
    frameDark: 'rgba(85, 230, 165, 0.26)',
    tintLight: 'rgba(15, 92, 65, 0.065)',
    tintDark: 'rgba(85, 230, 165, 0.09)',
    label: { tr: 'Zümrüt', ug: 'يېشىل', ar: 'زمردي', en: 'Emerald' },
  },
  burgundy: {
    light: '#7c2d3e',
    dark: '#e592a5',
    frameLight: 'rgba(124, 45, 62, 0.22)',
    frameDark: 'rgba(229, 146, 165, 0.28)',
    tintLight: 'rgba(124, 45, 62, 0.065)',
    tintDark: 'rgba(229, 146, 165, 0.1)',
    label: { tr: 'Bordo', ug: 'قىزغۇچ', ar: 'عنّابي', en: 'Burgundy' },
  },
  petrol: {
    light: '#165263',
    dark: '#75c7dd',
    frameLight: 'rgba(22, 82, 99, 0.22)',
    frameDark: 'rgba(117, 199, 221, 0.28)',
    tintLight: 'rgba(22, 82, 99, 0.065)',
    tintDark: 'rgba(117, 199, 221, 0.1)',
    label: { tr: 'Petrol', ug: 'نېفىت كۆك', ar: 'بترولي', en: 'Petrol' },
  },
  stone: {
    light: '#57534e',
    dark: '#d6d3d1',
    frameLight: 'rgba(87, 83, 78, 0.22)',
    frameDark: 'rgba(214, 211, 209, 0.24)',
    tintLight: 'rgba(87, 83, 78, 0.065)',
    tintDark: 'rgba(214, 211, 209, 0.09)',
    label: { tr: 'Taş', ug: 'تاش رەڭ', ar: 'حجري', en: 'Stone' },
  },
  indigo: {
    light: '#373b7d',
    dark: '#a5b4fc',
    frameLight: 'rgba(55, 59, 125, 0.22)',
    frameDark: 'rgba(165, 180, 252, 0.28)',
    tintLight: 'rgba(55, 59, 125, 0.065)',
    tintDark: 'rgba(165, 180, 252, 0.1)',
    label: { tr: 'Çivit', ug: 'كۆكۈش', ar: 'نيلي', en: 'Indigo' },
  },
};

const ACCENT_ORDER: MahfuzAccentId[] = ['emerald', 'burgundy', 'petrol', 'stone', 'indigo'];

function loadSavedAccent(): MahfuzAccentId {
  try {
    const raw = window.localStorage.getItem(MAHFUZ_ACCENT_STORAGE_KEY);
    if (raw && raw in MAHFUZ_ACCENTS) return raw as MahfuzAccentId;
  } catch {
    // ignore storage access issues
  }
  return 'emerald';
}

function loadSavedScope(): MahfuzScope {
  try {
    const raw = window.localStorage.getItem(MAHFUZ_SCOPE_STORAGE_KEY);
    if (raw === 'page' || raw === 'surah' || raw === 'juz') return raw;
  } catch {
    // ignore storage access issues
  }
  return 'surah';
}

function loadSavedTrOpen(): boolean {
  try {
    return window.localStorage.getItem(MAHFUZ_TR_OPEN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function loadSavedTrLang(fallbackLang: Language): MahfuzTrLang {
  try {
    const raw = window.localStorage.getItem(MAHFUZ_TR_LANG_STORAGE_KEY);
    if (raw === 'tr' || raw === 'ug' || raw === 'en') return raw;
  } catch {
    // ignore storage access issues
  }
  return fallbackLang === 'ug' || fallbackLang === 'en' ? fallbackLang : 'tr';
}

function loadSavedFontSize(fallback: number): number {
  try {
    const raw = Number(window.localStorage.getItem(MAHFUZ_FONT_SIZE_STORAGE_KEY));
    if (Number.isFinite(raw) && raw >= MIN_MAHFUZ_FONT && raw <= MAX_MAHFUZ_FONT) {
      return raw;
    }
  } catch {
    // ignore storage access issues
  }
  return Math.max(MIN_MAHFUZ_FONT, Math.min(MAX_MAHFUZ_FONT, fallback));
}

function getSurahPageRange(surahNumber: number): { startPage: number; endPage: number } {
  const idx = SURAH_LIST.findIndex((s) => s.number === surahNumber);
  if (idx === -1) return { startPage: 1, endPage: 1 };
  const startPage = SURAH_LIST[idx].startPage;
  const next = SURAH_LIST[idx + 1];
  // A surah can end on the same page where the next surah begins
  const endPage = next ? Math.max(startPage, next.startPage) : 604;
  return { startPage, endPage };
}

// Traditional scalloped 8-point geometric verse-end medallion inspired by theilgaz/mahfuz
function ScallopedAyahMedallion({
  number,
  accent,
  isFocused,
  isActive,
  onClick,
  surahNumber,
  title,
}: {
  number: number;
  accent: string;
  isFocused: boolean;
  isActive?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  surahNumber: number;
  title?: string;
}) {
  const digits = toArabicDigits(number);
  const digitLen = String(number).length;
  const textSize = digitLen >= 3 ? '9.5' : digitLen === 2 ? '11' : '12.5';

  return (
    <button
      type="button"
      data-ayah-surah={surahNumber}
      data-ayah-num={number}
      onClick={onClick}
      title={title}
      aria-label={`Ayah ${number}`}
      className={`inline-flex items-center justify-center align-middle mx-[0.18em] shrink-0 select-none transition-all cursor-pointer rounded-full ${
        isFocused ? 'opacity-100' : 'opacity-30'
      } ${isActive ? 'scale-110' : 'hover:scale-105'}`}
      style={{
        width: '1.2em',
        height: '1.2em',
        backgroundColor: isActive ? `${accent}1F` : 'transparent',
      }}
    >
      <svg viewBox="0 0 36 36" className="w-full h-full overflow-visible" aria-hidden="true">
        <path
          d="M18 1.5 L21.4 5.2 L26.4 4.2 L27.6 9.1 L32.5 10.6 L31.2 15.5 L34.5 19.3 L30.8 22.8 L31.7 27.8 L26.8 28.9 L25.2 33.7 L20.4 32.3 L16.7 35.4 L13.4 31.6 L8.4 32.5 L7.4 27.6 L2.6 25.9 L4.1 21.1 L1 17.3 L4.8 13.9 L4.1 8.9 L9 7.9 L10.7 3.2 L15.5 4.7 Z"
          fill="none"
          stroke={accent}
          strokeWidth={isActive ? '1.8' : '1.35'}
          strokeLinejoin="round"
        />
        <circle
          cx="18"
          cy="18.4"
          r="11.2"
          fill="none"
          stroke={accent}
          strokeWidth="0.7"
          strokeOpacity="0.55"
        />
        <text
          x="18"
          y="19.6"
          textAnchor="middle"
          dominantBaseline="central"
          fill="currentColor"
          style={{
            fontFamily: '"Scheherazade New", "Amiri Quran", serif',
            fontSize: `${textSize}px`,
            fontWeight: 600,
          }}
        >
          {digits}
        </text>
      </svg>
    </button>
  );
}

// Calm ornamental Surah banner inspired by theilgaz/mahfuz
function MahfuzSurahBanner({
  surahNumber,
  arabicName,
  localName,
  revelationType,
  numberOfAyahs,
  accent,
  tint,
  frame,
  language,
  showBismillah,
}: {
  surahNumber: number;
  arabicName: string;
  localName: string;
  revelationType: 'Meccan' | 'Medinan';
  numberOfAyahs: number;
  accent: string;
  tint: string;
  frame: string;
  language: Language;
  showBismillah: boolean;
}) {
  const revLabel =
    revelationType === 'Meccan'
      ? language === 'ug'
        ? 'مەككىيە'
        : language === 'ar'
          ? 'مكية'
          : language === 'en'
            ? 'Meccan'
            : 'Mekkî'
      : language === 'ug'
        ? 'مەدىنىيە'
        : language === 'ar'
          ? 'مدنية'
          : language === 'en'
            ? 'Medinan'
            : 'Medenî';

  const ayahWord =
    language === 'ug'
      ? 'ئايەت'
      : language === 'ar'
        ? 'آيات'
        : language === 'en'
          ? 'verses'
          : 'ayet';

  return (
    <div className="my-4 first:mt-1 select-none">
      <div
        className="relative rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 border overflow-hidden"
        style={{ backgroundColor: tint, borderColor: frame }}
      >
        <span
          aria-hidden="true"
          className="hidden sm:inline-flex items-center justify-center w-6 h-6 shrink-0 opacity-75"
          style={{ color: accent }}
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
            <rect
              x="5"
              y="5"
              width="14"
              height="14"
              rx="2"
              transform="rotate(45 12 12)"
              stroke="currentColor"
              strokeWidth="1.2"
            />
            <circle cx="12" cy="12" r="2.2" fill="currentColor" />
          </svg>
        </span>

        <div className="flex-1 flex flex-col items-center text-center min-w-0">
          <div
            dir="rtl"
            className="font-quran text-[24px] sm:text-[28px] leading-snug tracking-normal"
            style={{ color: 'var(--rt-text)' }}
          >
            {arabicName}
          </div>
          <div
            className="flex items-center justify-center gap-1.5 text-[11px] font-medium"
            style={{ color: 'var(--rt-text-muted)' }}
          >
            <span>{localName}</span>
            <span className="opacity-45">·</span>
            <span>{revLabel}</span>
            {numberOfAyahs > 0 && (
              <>
                <span className="opacity-45">·</span>
                <span className="tabular-nums">
                  {numberOfAyahs} {ayahWord}
                </span>
              </>
            )}
          </div>
        </div>

        <span
          aria-hidden="true"
          className="hidden sm:inline-flex items-center justify-center w-6 h-6 shrink-0 text-[10px] font-bold tabular-nums opacity-80"
          style={{ color: accent }}
        >
          {surahNumber}
        </span>
      </div>

      {showBismillah && (
        <div
          dir="rtl"
          className="mt-2.5 mb-1 text-center font-quran text-[21px] sm:text-[25px] leading-relaxed"
          style={{ color: 'var(--rt-text)' }}
        >
          بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
        </div>
      )}
    </div>
  );
}

interface MahfuzMushafRendererProps {
  t: Translations;
  language: Language;
  pageData: QuranPageData;
  isDark: boolean;
  fontSize: number;
  tajweedColors: boolean;
  showTranslation: boolean;
  focusedTajweedRule?: ActiveTajweedRule | null;
  highlightMistakeHistory: boolean;
  highlightSimilarPhrases: boolean;
  savedMistakes: StoredMistakeRecord[];
  practiceMode: PracticeMode;
  hideMode: HideMode;
  revealedWordIds: Set<string>;
  onRevealWord: (wordId: string) => void;
  result: RecitationResult | null;
  selectedWordId: string | null;
  activeWordId?: string | null;
  onSelectWord: (word: QuranWord, alignment?: WordAlignment) => void;
  focusedAyahNumber: number | null;
  immersionMode?: boolean;
  isRecording?: boolean;
  onActiveRecitationDataChange?: (data: QuranPageData | null, isContinuous: boolean) => void;
}

export function MahfuzMushafRenderer({
  t,
  language,
  pageData,
  isDark,
  fontSize,
  tajweedColors,
  showTranslation,
  focusedTajweedRule = null,
  highlightMistakeHistory,
  highlightSimilarPhrases,
  savedMistakes,
  practiceMode,
  hideMode,
  revealedWordIds,
  onRevealWord,
  result,
  selectedWordId,
  activeWordId = null,
  onSelectWord,
  focusedAyahNumber,
  immersionMode = false,
  isRecording = false,
  onActiveRecitationDataChange,
}: MahfuzMushafRendererProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scope, setScope] = useState<MahfuzScope>(loadSavedScope);
  const [accentId] = useState<MahfuzAccentId>(loadSavedAccent);
  const [showScrollTop, setShowScrollTop] = useState<boolean>(false);
  const [visiblePage, setVisiblePage] = useState<number>(pageData.page);

  // Loaded continuous pages for Surah / Juz scrolling
  const [loadedPages, setLoadedPages] = useState<QuranPageData[]>([pageData]);
  const [loadingRange, setLoadingRange] = useState<boolean>(false);

  // On-demand & always-on translation state (per-language keyed cache so switching TR/UG/EN never mixes languages)
  const [trAlwaysOn, setTrAlwaysOn] = useState<boolean>(loadSavedTrOpen);
  const [trLang, setTrLang] = useState<MahfuzTrLang>(() => loadSavedTrLang(language));
  const [mahfuzFontSize, setMahfuzFontSize] = useState<number>(() => loadSavedFontSize(fontSize));
  const [openedAyahs, setOpenedAyahs] = useState<Set<number>>(() => new Set());
  const [translationCache, setTranslationCache] = useState<Record<string, string>>({});
  const fetchedTrPagesRef = useRef<Set<string>>(new Set());
  const pageDataRef = useRef<QuranPageData>(pageData);
  pageDataRef.current = pageData;
  const loadedRangeKeyRef = useRef<string>('');
  const effectiveTrAlwaysOn = showTranslation || trAlwaysOn;

  const activeSurahNumber = pageData.ayahs[0]?.surahNumber ?? pageData.surahs[0]?.number ?? 1;
  const activeJuz = useMemo(() => getJuzForPage(Math.min(604, pageData.page)), [pageData.page]);
  const activeSurahMeta = useMemo(() => getSurahMeta(activeSurahNumber), [activeSurahNumber]);

  const computeVisiblePageFromScroll = () => {
    const container = scrollRef.current;
    if (!container || loadedPages.length === 0) return;
    if (scope === 'page') {
      setVisiblePage(pageDataRef.current.page);
      return;
    }
    const markers = container.querySelectorAll<HTMLElement>('[data-mahfuz-page]');
    if (markers.length === 0) {
      setVisiblePage(loadedPages[0].page);
      return;
    }
    const containerTop = container.getBoundingClientRect().top + 48;
    let bestPage = loadedPages[0].page;
    for (let i = 0; i < markers.length; i++) {
      const el = markers[i];
      const pgNum = parseInt(el.getAttribute('data-mahfuz-page') || '', 10);
      if (Number.isNaN(pgNum)) continue;
      if (el.getBoundingClientRect().top <= containerTop) {
        bestPage = pgNum;
      } else {
        break;
      }
    }
    setVisiblePage((prev) => (prev === bestPage ? prev : bestPage));
  };

  const handleSelectScope = (next: MahfuzScope) => {
    setScope(next);
    try {
      window.localStorage.setItem(MAHFUZ_SCOPE_STORAGE_KEY, next);
    } catch {
      // ignore storage access issues
    }
    scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    setShowScrollTop(false);
  };

  // Load full Surah or full Juz pages offline ONLY when the actual range key changes
  // (never collapse/reset scroll position on unrelated parent re-renders or pageData ref swaps)
  useEffect(() => {
    let cancelled = false;
    const currentPageData = pageDataRef.current;

    if (scope === 'page') {
      loadedRangeKeyRef.current = `page:${currentPageData.page}:${language}`;
      setLoadedPages([currentPageData]);
      setLoadingRange(false);
      return;
    }

    const rangeKey =
      scope === 'surah'
        ? `surah:${activeSurahNumber}:${language}`
        : `juz:${activeJuz.number}:${language}`;

    if (loadedRangeKeyRef.current === rangeKey) {
      return;
    }
    loadedRangeKeyRef.current = rangeKey;

    const range =
      scope === 'surah'
        ? getSurahPageRange(activeSurahNumber)
        : { startPage: activeJuz.startPage, endPage: activeJuz.endPage };

    // Immediately show the active page while remaining pages load offline
    setLoadedPages([currentPageData]);
    setLoadingRange(true);

    (async () => {
      const results: QuranPageData[] = [];
      for (let p = range.startPage; p <= range.endPage; p++) {
        if (cancelled) return;
        if (p === currentPageData.page) {
          results.push(currentPageData);
          continue;
        }
        const cached = await getCachedPageOffline(p, language);
        const loaded = cached ?? (await loadLocalQuranPage(p, language));
        if (loaded) results.push(loaded);
      }
      if (!cancelled && results.length > 0) {
        setLoadedPages(results);
      }
      if (!cancelled) {
        setLoadingRange(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeJuz.endPage, activeJuz.number, activeJuz.startPage, activeSurahNumber, language, pageData.page, scope]);

  // Keep visiblePage synced immediately when switching scope or finishing range load
  useEffect(() => {
    if (scope === 'page') {
      setVisiblePage(pageData.page);
      return;
    }
    if (loadedPages.length > 0) {
      const raf = window.requestAnimationFrame(() => computeVisiblePageFromScroll());
      return () => window.cancelAnimationFrame(raf);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedPages, scope, pageData.page]);

  // Build a fast 2-page sliding QuranPageData window anchored at the currently visible page
  // so live mic recitation always matches what is actually on screen (even across page breaks!).
  const lastEmittedWindowKeyRef = useRef<string>('');
  useEffect(() => {
    if (!onActiveRecitationDataChange) return;
    if (loadedPages.length === 0) return;

    // While actively recording, keep the window anchored so incoming transcripts never reset mid-ayah
    if (isRecording && lastEmittedWindowKeyRef.current) return;

    if (scope === 'page') {
      const key = `page:${pageData.page}:${pageData.totalWords}`;
      if (lastEmittedWindowKeyRef.current !== key) {
        lastEmittedWindowKeyRef.current = key;
        onActiveRecitationDataChange(pageData, false);
      }
      return;
    }

    const startIdx = Math.max(
      0,
      loadedPages.findIndex((p) => p.page === visiblePage),
    );
    const windowPages = loadedPages.slice(startIdx, startIdx + 2);
    if (windowPages.length === 0) return;

    const seenAyahs = new Set<number>();
    const combinedAyahs: QuranAyah[] = [];
    const surahMap = new Map<number, QuranPageData['surahs'][number]>();
    let globalWordIdx = 0;

    for (const pg of windowPages) {
      for (const s of pg.surahs) {
        if (scope === 'surah' && s.number !== activeSurahNumber) continue;
        if (!surahMap.has(s.number)) surahMap.set(s.number, s);
      }
      for (const ayah of pg.ayahs) {
        if (scope === 'surah' && ayah.surahNumber !== activeSurahNumber) continue;
        if (seenAyahs.has(ayah.number)) continue;
        seenAyahs.add(ayah.number);
        combinedAyahs.push({
          ...ayah,
          words: ayah.words.map((w) => ({
            ...w,
            globalIndex: globalWordIdx++,
          })),
        });
      }
    }

    if (combinedAyahs.length === 0) return;

    const firstPage = windowPages[0];
    const key = `${scope}:${activeSurahNumber}:${firstPage.page}:${windowPages[windowPages.length - 1].page}:${combinedAyahs.length}`;
    if (lastEmittedWindowKeyRef.current === key) return;
    lastEmittedWindowKeyRef.current = key;

    onActiveRecitationDataChange(
      {
        page: firstPage.page,
        juz: firstPage.juz,
        surahs: Array.from(surahMap.values()),
        ayahs: combinedAyahs,
        totalWords: globalWordIdx,
        translationEdition: firstPage.translationEdition,
        lang: firstPage.lang,
        source: firstPage.source,
      },
      true,
    );
  }, [
    activeSurahNumber,
    isRecording,
    loadedPages,
    onActiveRecitationDataChange,
    pageData,
    scope,
    visiblePage,
  ]);

  // Smoothly auto-scroll to keep the live recited word comfortably inside the viewport
  useEffect(() => {
    if (!activeWordId || !scrollRef.current) return;
    const container = scrollRef.current;
    const selector = `[data-word-id="${activeWordId.replace(/"/g, '\\"')}"]`;
    const el = container.querySelector<HTMLElement>(selector);
    if (!el) return;

    const wordPageAttr = el.getAttribute('data-word-page');
    if (wordPageAttr) {
      const wp = parseInt(wordPageAttr, 10);
      if (!Number.isNaN(wp) && wp !== visiblePage) {
        setVisiblePage(wp);
      }
    }

    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    const upperBound = cRect.top + cRect.height * 0.16;
    const lowerBound = cRect.top + cRect.height * 0.68;
    if (eRect.top < upperBound || eRect.bottom > lowerBound) {
      const targetScrollTop =
        container.scrollTop + (eRect.top - cRect.top) - cRect.height * 0.36;
      container.scrollTo({
        top: Math.max(0, targetScrollTop),
        behavior: 'smooth',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWordId]);

  const handleToggleTrAlwaysOn = () => {
    setTrAlwaysOn((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(MAHFUZ_TR_OPEN_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage access issues
      }
      return next;
    });
  };

  const handleSelectTrLang = (nextLang: MahfuzTrLang) => {
    setTrLang(nextLang);
    try {
      window.localStorage.setItem(MAHFUZ_TR_LANG_STORAGE_KEY, nextLang);
    } catch {
      // ignore storage access issues
    }
  };

  // Reset opened per-ayah translations when switching main page/scope
  useEffect(() => {
    setOpenedAyahs(new Set());
  }, [scope, activeSurahNumber, activeJuz.number]);

  // Helper to lazily fetch translation for a single page in the chosen translation language
  const ensureTranslationForPage = async (pg: number, targetLang: MahfuzTrLang) => {
    const key = `${targetLang}:${pg}`;
    if (fetchedTrPagesRef.current.has(key)) return;
    fetchedTrPagesRef.current.add(key);
    const data = await fetchTranslationOnline(pg, targetLang);
    if (data?.byGlobalAyah) {
      const prefixed: Record<string, string> = {};
      for (const [ayahNum, text] of Object.entries(data.byGlobalAyah)) {
        prefixed[`${targetLang}:${ayahNum}`] = text;
      }
      setTranslationCache((prev) => ({ ...prev, ...prefixed }));
    } else {
      fetchedTrPagesRef.current.delete(key);
    }
  };

  // Seed translation cache ONLY when page language matches the selected translation language
  useEffect(() => {
    const incoming: Record<string, string> = {};
    let hasNew = false;
    for (const pg of loadedPages) {
      if (pg.lang !== 'tr' && pg.lang !== 'ug' && pg.lang !== 'en') continue;
      for (const ayah of pg.ayahs) {
        const cacheKey = `${pg.lang}:${ayah.number}`;
        if (ayah.translation && !translationCache[cacheKey]) {
          incoming[cacheKey] = ayah.translation;
          hasNew = true;
        }
      }
    }
    if (hasNew) {
      setTranslationCache((prev) => ({ ...prev, ...incoming }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedPages]);

  // When always-on translation is enabled (via Mahfuz button or Settings), fetch ALL loaded pages smoothly
  useEffect(() => {
    if (!effectiveTrAlwaysOn) return;
    let cancelled = false;
    const uniquePages = Array.from(new Set(loadedPages.map((p) => p.page)));
    // Prioritize current page first, then load remaining pages in small gentle batches
    const ordered = [
      ...uniquePages.filter((p) => p === pageData.page),
      ...uniquePages.filter((p) => p !== pageData.page),
    ];

    (async () => {
      for (let i = 0; i < ordered.length; i += 3) {
        if (cancelled) return;
        const batch = ordered.slice(i, i + 3);
        await Promise.allSettled(batch.map((pg) => ensureTranslationForPage(pg, trLang)));
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveTrAlwaysOn, trLang, loadedPages, pageData.page]);

  // If user manually opened individual ayahs and switches trLang, fetch their pages too
  useEffect(() => {
    if (effectiveTrAlwaysOn || openedAyahs.size === 0) return;
    const pagesNeeded = new Set<number>();
    for (const pg of loadedPages) {
      for (const ayah of pg.ayahs) {
        if (openedAyahs.has(ayah.number)) pagesNeeded.add(pg.page);
      }
    }
    pagesNeeded.forEach((pg) => {
      ensureTranslationForPage(pg, trLang).catch(() => {});
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trLang]);

  const toggleAyahTranslation = (ayah: QuranAyah) => {
    if (effectiveTrAlwaysOn) return;
    setOpenedAyahs((prev) => {
      const next = new Set(prev);
      if (next.has(ayah.number)) {
        next.delete(ayah.number);
      } else {
        next.add(ayah.number);
        const cacheKey = `${trLang}:${ayah.number}`;
        if (!translationCache[cacheKey]) {
          ensureTranslationForPage(ayah.page, trLang).catch(() => {});
        }
      }
      return next;
    });
  };

  const accentSpec = MAHFUZ_ACCENTS[accentId];
  const accent = isDark ? accentSpec.dark : accentSpec.light;
  const frameColor = isDark ? accentSpec.frameDark : accentSpec.frameLight;
  const tintColor = isDark ? accentSpec.tintDark : accentSpec.tintLight;

  const alignmentByWordId = useMemo(() => {
    const map = new Map<string, WordAlignment>();
    if (!result) return map;
    for (const al of result.alignments) {
      if (al.expectedWordId) map.set(al.expectedWordId, al);
    }
    return map;
  }, [result]);

  const historicalMistakeIds = useMemo(() => {
    const set = new Set<string>();
    if (!highlightMistakeHistory) return set;
    for (const m of savedMistakes) {
      if (!m.resolved) {
        set.add(`${m.surahNumber}:${m.ayahNumberInSurah}:${m.wordIndex}`);
      }
    }
    return set;
  }, [highlightMistakeHistory, savedMistakes]);

  const extrasByAyahKey = useMemo(() => {
    const map = new Map<string, WordAlignment[]>();
    if (!result) return map;
    for (const al of result.alignments) {
      if (al.status === 'extra') {
        const key = `${al.surahNumber}:${al.ayahNumberInSurah}`;
        const list = map.get(key) ?? [];
        list.push(al);
        map.set(key, list);
      }
    }
    return map;
  }, [result]);

  // Build ordered render list filtered cleanly by active scope (Page / Surah / Juz)
  const continuousEntries = useMemo(() => {
    type Entry =
      | { kind: 'page-divider'; key: string; page: number }
      | {
          kind: 'surah-header';
          key: string;
          surahNumber: number;
          arabicName: string;
          localName: string;
          revelationType: 'Meccan' | 'Medinan';
          numberOfAyahs: number;
          showBismillah: boolean;
        }
      | { kind: 'ayah'; key: string; ayah: QuranAyah };

    const out: Entry[] = [];
    let lastPage = -1;
    const seenAyahs = new Set<number>();

    for (const pg of loadedPages) {
      const relevantAyahs = pg.ayahs.filter((a) => {
        if (scope === 'surah') return a.surahNumber === activeSurahNumber;
        return true;
      });
      if (relevantAyahs.length === 0) continue;

      if (scope !== 'page' && lastPage !== -1 && pg.page !== lastPage) {
        out.push({ kind: 'page-divider', key: `pg-${pg.page}`, page: pg.page });
      }
      lastPage = pg.page;

      for (const ayah of relevantAyahs) {
        if (seenAyahs.has(ayah.number)) continue;
        seenAyahs.add(ayah.number);

        if (ayah.numberInSurah === 1) {
          const meta = getSurahMeta(ayah.surahNumber);
          out.push({
            kind: 'surah-header',
            key: `sh-${ayah.surahNumber}`,
            surahNumber: ayah.surahNumber,
            arabicName: meta?.arabicName || ayah.surahNameArabic,
            localName: getSurahLocalizedName(
              ayah.surahNumber,
              language,
              meta?.englishName || ayah.surahEnglishName,
            ),
            revelationType: meta?.revelationType || 'Meccan',
            numberOfAyahs: meta?.numberOfAyahs || 0,
            showBismillah: ayah.surahNumber !== 1 && ayah.surahNumber !== 9,
          });
        }
        out.push({ kind: 'ayah', key: `ay-${ayah.number}`, ayah });
      }
    }
    return out;
  }, [activeSurahNumber, language, loadedPages, scope]);

  const handleAdjustFontSize = (delta: number) => {
    setMahfuzFontSize((prev) => {
      const next = Math.max(MIN_MAHFUZ_FONT, Math.min(MAX_MAHFUZ_FONT, prev + delta));
      try {
        window.localStorage.setItem(MAHFUZ_FONT_SIZE_STORAGE_KEY, String(next));
      } catch {
        // ignore storage access issues
      }
      return next;
    });
  };

  const isLinesHiddenActive = practiceMode === 'memorize' && hideMode === 'lines';
  const effectiveFontPx = Math.max(MIN_MAHFUZ_FONT, Math.min(MAX_MAHFUZ_FONT, mahfuzFontSize));
  const effectiveTrFontPx = Math.round(Math.max(12, Math.min(20, effectiveFontPx * 0.46)));

  const scopeLabels: Record<MahfuzScope, string> = {
    page: language === 'ug' ? 'بەت' : language === 'ar' ? 'صفحة' : language === 'en' ? 'Page' : 'Sayfa',
    surah: language === 'ug' ? 'سۈرە' : language === 'ar' ? 'سورة' : language === 'en' ? 'Surah' : 'Sure',
    juz: language === 'ug' ? 'پارە' : language === 'ar' ? 'جزء' : language === 'en' ? 'Juz' : 'Cüz',
  };

  const rangeSummary =
    scope === 'surah'
      ? `${getSurahLocalizedName(activeSurahNumber, language, activeSurahMeta?.englishName || '')} · ${activeSurahMeta?.numberOfAyahs || ''} ${
          language === 'ug' ? 'ئايەت' : language === 'ar' ? 'آية' : language === 'en' ? 'ayahs' : 'ayet'
        }`
      : scope === 'juz'
        ? `${activeJuz.number}. ${scopeLabels.juz} · ${activeJuz.startPage}–${activeJuz.endPage}`
        : `${scopeLabels.page} ${pageData.page} / 604`;

  const getWordStyle = (params: {
    status: AlignmentStatus | undefined;
    isSelected: boolean;
    isActiveCursor: boolean;
    isConcealed: boolean;
    isPastMistake: boolean;
    isSimilarPhrase: boolean;
    wordText: string;
  }): React.CSSProperties => {
    const {
      status,
      isSelected,
      isActiveCursor,
      isConcealed,
      isPastMistake,
      isSimilarPhrase,
      wordText,
    } = params;

    const style: React.CSSProperties = {};
    if (isConcealed) {
      if (isActiveCursor || isSelected) style.boxShadow = `inset 0 -2px 0 ${accent}`;
      return style;
    }

    if (status === 'correct') {
      style.color = isDark ? '#5eeaa8' : '#065f46';
      style.backgroundColor = isDark ? 'rgba(16,185,129,0.22)' : 'rgba(16,185,129,0.14)';
      style.boxShadow = isDark
        ? 'inset 0 -1.5px 0 rgba(94,234,168,0.45)'
        : 'inset 0 -1.5px 0 rgba(16,185,129,0.38)';
    } else if (status === 'wrong') {
      style.color = isDark ? '#fca5a5' : '#991b1b';
      style.backgroundColor = isDark ? 'rgba(239,68,68,0.28)' : 'rgba(239,68,68,0.16)';
      style.boxShadow = isDark
        ? 'inset 0 -2px 0 rgba(248,113,113,0.9)'
        : 'inset 0 -2px 0 rgba(220,38,38,0.85)';
    } else if (status === 'skipped') {
      style.color = isDark ? '#fde047' : '#92400e';
      style.backgroundColor = isDark ? 'rgba(234,179,8,0.22)' : 'rgba(234,179,8,0.18)';
    } else if (isPastMistake) {
      style.backgroundColor = isDark ? 'rgba(239,68,68,0.2)' : 'rgba(239,68,68,0.12)';
      style.textDecoration = 'underline wavy rgba(239,68,68,0.78)';
    } else if (isSimilarPhrase) {
      style.backgroundColor = isDark ? 'rgba(96,165,250,0.18)' : 'rgba(59,130,246,0.1)';
    } else if (tajweedColors) {
      const rule = getWordTajweedRule(wordText);
      const hex = getTajweedHexColor(rule, isDark);
      if (focusedTajweedRule) {
        if (rule === focusedTajweedRule && hex) {
          style.color = hex;
          style.backgroundColor = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.06)';
        } else {
          style.opacity = 0.28;
        }
      } else if (hex) {
        style.color = hex;
      }
    }

    if (isActiveCursor) {
      style.backgroundColor = tintColor;
      style.boxShadow = `inset 0 -2px 0 ${accent}`;
    } else if (isSelected) {
      style.boxShadow = `inset 0 -2px 0 ${accent}`;
    }

    return style;
  };

  // Group consecutive ayahs into flowing book paragraphs unless inline translations are active
  const renderFlow = () => {
    const elements: React.ReactNode[] = [];
    let ayahBuffer: QuranAyah[] = [];

    const flushBuffer = (keySuffix: string) => {
      if (ayahBuffer.length === 0) return;
      const items = ayahBuffer;
      ayahBuffer = [];

      // When global translation is ON or any ayah inside the paragraph has opened its translation,
      // show clean per-ayah rows so translations align clearly right below each ayah!
      const hasAnyInlineTranslation =
        effectiveTrAlwaysOn || items.some((a) => openedAyahs.has(a.number));

      if (hasAnyInlineTranslation) {
        elements.push(
          <div key={`rows-${keySuffix}`} className="space-y-4 my-2">
            {items.map((ayah) => {
              const ayahKey = `${ayah.surahNumber}:${ayah.numberInSurah}`;
              const extras = extrasByAyahKey.get(ayahKey) ?? [];
              const isFocused = focusedAyahNumber === null || focusedAyahNumber === ayah.number;
              const isTrOpen = effectiveTrAlwaysOn || openedAyahs.has(ayah.number);
              const trText = translationCache[`${trLang}:${ayah.number}`] || '';

              return (
                <div
                  key={`ayrow-${ayah.number}`}
                  className={`rounded-xl px-2.5 py-2 transition-colors ${
                    isTrOpen && !effectiveTrAlwaysOn ? 'bg-black/[0.025] dark:bg-white/[0.035]' : ''
                  } ${isFocused ? 'opacity-100' : 'opacity-30'}`}
                >
                  <div
                    dir="rtl"
                    className="font-quran text-right"
                    style={{
                      color: 'var(--rt-text)',
                      fontSize: `${effectiveFontPx}px`,
                      lineHeight: isLinesHiddenActive ? 2.35 : 2.1,
                    }}
                  >
                    {ayah.words.map((word) => {
                      const alignment = alignmentByWordId.get(word.id);
                      const status = alignment?.status;
                      const isSelected = selectedWordId === word.id;
                      const isActiveCursor = activeWordId === word.id;
                      const shouldHide =
                        practiceMode === 'memorize' &&
                        hideMode !== 'none' &&
                        !revealedWordIds.has(word.id) &&
                        !status;
                      const isPastMistake =
                        !shouldHide && !status && historicalMistakeIds.has(word.id);
                      const isSimilarPhrase =
                        !shouldHide &&
                        !status &&
                        !isPastMistake &&
                        highlightSimilarPhrases &&
                        Boolean(MUTASHABIHAT_MAP[ayahKey]);
                      const plainLen = normalizeArabicWord(word.text).length || 3;
                      const blockWidthEm = Math.max(1.15, Math.min(3.4, plainLen * 0.44));

                      return (
                        <button
                          key={word.id}
                          type="button"
                          data-word-id={word.id}
                          data-word-page={ayah.page}
                          data-ayah-surah={word.surahNumber}
                          data-ayah-num={word.ayahNumberInSurah}
                          onClick={() => {
                            if (shouldHide) onRevealWord(word.id);
                            onSelectWord(word, alignment);
                          }}
                          style={{
                            ...getWordStyle({
                              status,
                              isSelected,
                              isActiveCursor,
                              isConcealed: shouldHide,
                              isPastMistake,
                              isSimilarPhrase,
                              wordText: word.text,
                            }),
                            WebkitTouchCallout: 'none',
                          }}
                          className={`inline-block rounded-[4px] px-[2px] mx-[1px] leading-[1.6] transition-colors cursor-pointer ${
                            isLinesHiddenActive && shouldHide
                              ? 'border-b border-[#57534e]/35 dark:border-[#a8a29e]/35'
                              : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          {shouldHide && hideMode === 'blur' ? (
                            <span className="blur-[4.5px] select-none hover:blur-[2px]">
                              {word.text}
                            </span>
                          ) : shouldHide && hideMode === 'blocks' ? (
                            <span
                              aria-label="hidden word"
                              className="inline-block h-[0.95em] rounded-[4px] bg-[#efefef] dark:bg-[#2a2a2a] border border-[#e0e0e0] dark:border-[#3a3a3a] align-middle"
                              style={{ width: `${blockWidthEm}em` }}
                            />
                          ) : shouldHide && hideMode === 'lines' ? (
                            <span
                              aria-label="hidden word"
                              className="inline-block h-[0.82em] text-transparent select-none"
                              style={{ width: `${blockWidthEm}em` }}
                            >
                              _
                            </span>
                          ) : shouldHide && hideMode === 'first-letter' ? (
                            <span className="text-[#78716c] dark:text-[#a8a29e]">
                              {getFirstLetterHint(word.text)}
                            </span>
                          ) : (
                            word.text
                          )}
                        </button>
                      );
                    })}

                    {extras.map((ex, exIdx) => (
                      <span
                        key={`ex-${ayahKey}-${exIdx}`}
                        className="inline-flex items-baseline gap-0.5 mx-0.5 px-1 rounded bg-[#7c3aed]/14 dark:bg-[#8b5cf6]/24 text-[#5b21b6] dark:text-[#c4b5fd] line-through decoration-[#7c3aed] text-[0.68em]"
                      >
                        <Plus className="w-2.5 h-2.5 inline shrink-0" />
                        {ex.spokenText}
                      </span>
                    ))}

                    <ScallopedAyahMedallion
                      number={ayah.numberInSurah}
                      surahNumber={ayah.surahNumber}
                      accent={accent}
                      isFocused={isFocused}
                      isActive={isTrOpen}
                      title={
                        language === 'ug'
                          ? 'تەرجىمىنى كۆرۈش / يوشۇرۇش'
                          : language === 'en'
                            ? 'Tap to toggle translation'
                            : 'Tercümeyi aç / kapat'
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleAyahTranslation(ayah);
                      }}
                    />
                  </div>

                  {isTrOpen && (
                    <div
                      dir={trLang === 'ug' ? 'rtl' : 'ltr'}
                      className="mt-2 pt-2 border-t leading-relaxed flex items-start gap-2"
                      style={{
                        borderColor: frameColor,
                        color: 'var(--rt-text)',
                        fontSize: `${effectiveTrFontPx}px`,
                      }}
                    >
                      <Languages
                        className="w-3.5 h-3.5 mt-1 shrink-0 opacity-70"
                        style={{ color: accent }}
                      />
                      <span className="flex-1 min-w-0">
                        {trText ? (
                          trText
                        ) : (
                          <span className="inline-flex items-center gap-1.5 opacity-65 text-xs">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            {trLang === 'ug'
                              ? 'تەرجىمە يۈكلىنىۋاتىدۇ...'
                              : trLang === 'en'
                                ? 'Loading translation...'
                                : 'Tercüme yükleniyor...'}
                          </span>
                        )}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>,
        );
        return;
      }

      // Pure distraction-free flowing book Mushaf paragraph (no translation shown unless tapped or enabled in Settings)
      elements.push(
        <div
          key={`flow-${keySuffix}`}
          dir="rtl"
          className="font-quran text-justify [text-align-last:center]"
          style={{
            color: 'var(--rt-text)',
            fontSize: `${effectiveFontPx}px`,
            lineHeight: isLinesHiddenActive ? 2.35 : 2.15,
          }}
        >
          {items.map((ayah) => {
            const ayahKey = `${ayah.surahNumber}:${ayah.numberInSurah}`;
            const extras = extrasByAyahKey.get(ayahKey) ?? [];
            const isFocused = focusedAyahNumber === null || focusedAyahNumber === ayah.number;

            return (
              <span
                key={`ay-${ayah.number}`}
                className={`transition-opacity ${isFocused ? 'opacity-100' : 'opacity-30'}`}
              >
                {ayah.words.map((word) => {
                  const alignment = alignmentByWordId.get(word.id);
                  const status = alignment?.status;
                  const isSelected = selectedWordId === word.id;
                  const isActiveCursor = activeWordId === word.id;
                  const shouldHide =
                    practiceMode === 'memorize' &&
                    hideMode !== 'none' &&
                    !revealedWordIds.has(word.id) &&
                    !status;
                  const isPastMistake =
                    !shouldHide && !status && historicalMistakeIds.has(word.id);
                  const isSimilarPhrase =
                    !shouldHide &&
                    !status &&
                    !isPastMistake &&
                    highlightSimilarPhrases &&
                    Boolean(MUTASHABIHAT_MAP[ayahKey]);
                  const plainLen = normalizeArabicWord(word.text).length || 3;
                  const blockWidthEm = Math.max(1.15, Math.min(3.4, plainLen * 0.44));

                  return (
                    <button
                      key={word.id}
                      type="button"
                      data-word-id={word.id}
                      data-word-page={ayah.page}
                      data-ayah-surah={word.surahNumber}
                      data-ayah-num={word.ayahNumberInSurah}
                      onClick={() => {
                        if (shouldHide) onRevealWord(word.id);
                        onSelectWord(word, alignment);
                      }}
                      style={{
                        ...getWordStyle({
                          status,
                          isSelected,
                          isActiveCursor,
                          isConcealed: shouldHide,
                          isPastMistake,
                          isSimilarPhrase,
                          wordText: word.text,
                        }),
                        WebkitTouchCallout: 'none',
                      }}
                      className={`inline-block rounded-[4px] px-[2px] mx-[1px] leading-[1.6] transition-colors cursor-pointer ${
                        isLinesHiddenActive && shouldHide
                          ? 'border-b border-[#57534e]/35 dark:border-[#a8a29e]/35'
                          : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {shouldHide && hideMode === 'blur' ? (
                        <span className="blur-[4.5px] select-none hover:blur-[2px]">
                          {word.text}
                        </span>
                      ) : shouldHide && hideMode === 'blocks' ? (
                        <span
                          aria-label="hidden word"
                          className="inline-block h-[0.95em] rounded-[4px] bg-[#efefef] dark:bg-[#2a2a2a] border border-[#e0e0e0] dark:border-[#3a3a3a] align-middle"
                          style={{ width: `${blockWidthEm}em` }}
                        />
                      ) : shouldHide && hideMode === 'lines' ? (
                        <span
                          aria-label="hidden word"
                          className="inline-block h-[0.82em] text-transparent select-none"
                          style={{ width: `${blockWidthEm}em` }}
                        >
                          _
                        </span>
                      ) : shouldHide && hideMode === 'first-letter' ? (
                        <span className="text-[#78716c] dark:text-[#a8a29e]">
                          {getFirstLetterHint(word.text)}
                        </span>
                      ) : (
                        word.text
                      )}
                    </button>
                  );
                })}

                {extras.map((ex, exIdx) => (
                  <span
                    key={`ex-${ayahKey}-${exIdx}`}
                    className="inline-flex items-baseline gap-0.5 mx-0.5 px-1 rounded bg-[#7c3aed]/14 dark:bg-[#8b5cf6]/24 text-[#5b21b6] dark:text-[#c4b5fd] line-through decoration-[#7c3aed] text-[0.68em]"
                  >
                    <Plus className="w-2.5 h-2.5 inline shrink-0" />
                    {ex.spokenText}
                  </span>
                ))}

                <ScallopedAyahMedallion
                  number={ayah.numberInSurah}
                  surahNumber={ayah.surahNumber}
                  accent={accent}
                  isFocused={isFocused}
                  title={
                    language === 'ar'
                      ? undefined
                      : language === 'ug'
                        ? 'تەرجىمىنى كۆرۈش ئۈچۈن بېسىڭ'
                        : language === 'en'
                          ? 'Tap for translation'
                          : 'Tercüme için dokunun'
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleAyahTranslation(ayah);
                  }}
                />
              </span>
            );
          })}
        </div>,
      );
    };

    continuousEntries.forEach((entry, idx) => {
      if (entry.kind === 'ayah') {
        ayahBuffer.push(entry.ayah);
        return;
      }
      flushBuffer(`pre-${idx}`);
      if (entry.kind === 'page-divider') {
        elements.push(
          <div
            key={entry.key}
            data-mahfuz-page={entry.page}
            dir="ltr"
            className="my-5 flex items-center gap-3 select-none"
          >
            <span className="flex-1 h-px" style={{ backgroundColor: frameColor }} />
            <span
              className="px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold tabular-nums"
              style={{ backgroundColor: tintColor, color: accent }}
            >
              {scopeLabels.page} {entry.page}
            </span>
            <span className="flex-1 h-px" style={{ backgroundColor: frameColor }} />
          </div>,
        );
      } else if (entry.kind === 'surah-header') {
        elements.push(
          <MahfuzSurahBanner
            key={entry.key}
            surahNumber={entry.surahNumber}
            arabicName={entry.arabicName}
            localName={entry.localName}
            revelationType={entry.revelationType}
            numberOfAyahs={entry.numberOfAyahs}
            accent={accent}
            tint={tintColor}
            frame={frameColor}
            language={language}
            showBismillah={entry.showBismillah}
          />,
        );
      }
    });

    flushBuffer('tail');
    return elements;
  };

  return (
    <div
      className={`w-full flex flex-col items-center ${
        immersionMode ? 'flex-1 min-h-0 px-1.5 sm:px-3 py-1 overflow-hidden' : 'py-1'
      }`}
    >
      {/* Calm double-hairline editorial book frame inspired by theilgaz/mahfuz */}
      <div
        className={`relative w-full max-w-[700px] flex flex-col rounded-[18px] border shadow-sm overflow-hidden transition-colors duration-180 ${
          immersionMode ? 'flex-1 min-h-0' : ''
        }`}
        style={{
          backgroundColor: 'var(--rt-mushaf)',
          borderColor: frameColor,
          color: 'var(--rt-text)',
        }}
      >
        {/* Subtle inner hairline border */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[6px] rounded-[13px] border"
          style={{ borderColor: frameColor, opacity: 0.6 }}
        />

        {/* Compact top control bar: Scope (Sayfa / Sure / Cüz) + Translation toggle + Font size (- / +) */}
        <div
          dir="ltr"
          className="relative z-10 shrink-0 px-3 sm:px-4 pt-2.5 pb-2 flex items-center justify-between gap-2 border-b select-none"
          style={{ borderColor: frameColor }}
        >
          <div
            role="tablist"
            aria-label="Mahfuz reading scope"
            className="inline-flex items-center p-0.5 rounded-full bg-black/[0.045] dark:bg-white/[0.07] shrink-0"
          >
            {(['page', 'surah', 'juz'] as MahfuzScope[]).map((id) => {
              const active = scope === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelectScope(id);
                  }}
                  className={`px-2 sm:px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    active ? 'shadow-xs text-white dark:text-[#0f1713]' : 'text-[#57534e] dark:text-[#a8a29e] hover:text-[#141414] dark:hover:text-white'
                  }`}
                  style={active ? { backgroundColor: accent } : undefined}
                >
                  {scopeLabels[id]}
                </button>
              );
            })}
          </div>

          {/* Inline Translation Toggle + Font Size (- / +) Controls */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleTrAlwaysOn();
              }}
              aria-pressed={effectiveTrAlwaysOn}
              title={
                language === 'ug'
                  ? 'تەرجىمە ئېچىش / يېپىش'
                  : language === 'ar'
                    ? 'إظهار / إخفاء الترجمة'
                    : language === 'en'
                      ? 'Toggle always-on translation'
                      : 'Sürekli tercümeyi aç / kapat'
              }
              aria-label={
                language === 'ug'
                  ? 'تەرجىمە'
                  : language === 'ar'
                    ? 'الترجمة'
                    : language === 'en'
                      ? 'Translation'
                      : 'Tercüme'
              }
              className={`inline-flex items-center justify-center gap-1 h-7 px-2 rounded-full text-[11px] font-semibold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                effectiveTrAlwaysOn
                  ? 'shadow-xs text-white dark:text-[#0f1713]'
                  : 'bg-black/[0.045] dark:bg-white/[0.07] text-[#57534e] dark:text-[#a8a29e] hover:text-[#141414] dark:hover:text-white'
              }`}
              style={effectiveTrAlwaysOn ? { backgroundColor: accent } : undefined}
            >
              <Languages className="w-3.5 h-3.5 shrink-0" />
              {effectiveTrAlwaysOn && <span>{trLang.toUpperCase()}</span>}
            </button>

            <div
              className="inline-flex items-center h-7 p-0.5 rounded-full bg-black/[0.045] dark:bg-white/[0.07] shrink-0"
              aria-label={language === 'en' ? 'Font size' : language === 'ug' ? 'خەت چوڭلۇقى' : language === 'ar' ? 'حجم الخط' : 'Yazı boyutu'}
            >
              <button
                type="button"
                disabled={effectiveFontPx <= MIN_MAHFUZ_FONT}
                onClick={(e) => {
                  e.stopPropagation();
                  handleAdjustFontSize(-2);
                }}
                title={
                  language === 'ug'
                    ? 'خەتنى كىچىكلىتىش'
                    : language === 'ar'
                      ? 'تصغير الخط'
                      : language === 'en'
                        ? 'Decrease font size'
                        : 'Yazıyı küçült'
                }
                aria-label={
                  language === 'ug'
                    ? 'خەتنى كىچىكلىتىش'
                    : language === 'ar'
                      ? 'تصغير الخط'
                      : language === 'en'
                        ? 'Decrease font size'
                        : 'Yazıyı küçült'
                }
                className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[#57534e] dark:text-[#d6d3d1] hover:bg-black/[0.07] dark:hover:bg-white/[0.12] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <Minus className="w-3 h-3 stroke-[2.5]" />
              </button>
              <button
                type="button"
                disabled={effectiveFontPx >= MAX_MAHFUZ_FONT}
                onClick={(e) => {
                  e.stopPropagation();
                  handleAdjustFontSize(2);
                }}
                title={
                  language === 'ug'
                    ? 'خەتنى چوڭايتىش'
                    : language === 'ar'
                      ? 'تكبير الخط'
                      : language === 'en'
                        ? 'Increase font size'
                        : 'Yazıyı büyüt'
                }
                aria-label={
                  language === 'ug'
                    ? 'خەتنى چوڭايتىش'
                    : language === 'ar'
                      ? 'تكبير الخط'
                      : language === 'en'
                        ? 'Increase font size'
                        : 'Yazıyı büyüt'
                }
                className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[#57534e] dark:text-[#d6d3d1] hover:bg-black/[0.07] dark:hover:bg-white/[0.12] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3 stroke-[2.5]" />
              </button>
            </div>
          </div>
        </div>

        {/* Translation language selector bar (shown only when always-on translation is ON) */}
        {effectiveTrAlwaysOn && (
          <div
            dir="ltr"
            className="relative z-10 shrink-0 px-3 sm:px-4 py-1.5 flex items-center justify-between gap-2 border-b select-none"
            style={{ borderColor: frameColor, backgroundColor: tintColor }}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              {MAHFUZ_TR_LANGS.map((opt) => {
                const active = trLang === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectTrLang(opt.id);
                    }}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'text-white dark:text-[#0f1713] shadow-xs'
                        : 'text-[#57534e] dark:text-[#a8a29e] hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
                    }`}
                    style={active ? { backgroundColor: accent } : undefined}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <span
              className="hidden sm:inline text-[10.5px] font-medium truncate"
              style={{ color: 'var(--rt-text-muted)' }}
            >
              {rangeSummary}
            </span>
          </div>
        )}

        {/* Continuous Vertical Scrollable Quran Reader */}
        <div
          ref={scrollRef}
          data-mahfuz-scroll="true"
          data-no-wheel-turn="true"
          onScroll={(e) => {
            const top = e.currentTarget.scrollTop;
            if (top > 360 && !showScrollTop) setShowScrollTop(true);
            else if (top <= 360 && showScrollTop) setShowScrollTop(false);
            computeVisiblePageFromScroll();
          }}
          className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y quiet-scroll px-4 sm:px-7 pt-3 pb-8"
          style={{
            WebkitOverflowScrolling: 'touch',
            touchAction: 'pan-y',
          }}
        >
          {/* Anchor marker for first loaded page in continuous Surah / Juz reading */}
          {loadedPages[0] && (
            <div data-mahfuz-page={loadedPages[0].page} aria-hidden="true" className="h-0 w-0" />
          )}
          {/* Compact mobile scope subtitle */}
          <div
            className="sm:hidden flex items-center justify-center gap-1.5 mb-2 text-[11px] font-medium"
            style={{ color: 'var(--rt-text-muted)' }}
          >
            {loadingRange && <Loader2 className="w-3 h-3 animate-spin" style={{ color: accent }} />}
            <span>{rangeSummary}</span>
          </div>

          {renderFlow()}

          {loadingRange && (
            <div className="py-5 flex items-center justify-center gap-2 text-xs text-[#57534e] dark:text-[#a8a29e]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: accent }} />
              <span>
                {language === 'ug'
                  ? 'قالغان بەتلەر يۈكلىنىۋاتىدۇ...'
                  : language === 'ar'
                    ? 'جارٍ تحميل بقية الصفحات...'
                    : language === 'en'
                      ? 'Loading remaining pages...'
                      : 'Kalan sayfalar yükleniyor...'}
              </span>
            </div>
          )}

          {/* Soft bottom end marker for Surah / Juz reading */}
          {!loadingRange && scope !== 'page' && (
            <div className="mt-6 pt-3 pb-2 text-center select-none text-[11px] font-medium text-[#78716c] dark:text-[#a8a29e]">
              ✦ {scope === 'surah'
                ? language === 'ug'
                  ? 'سۈرە تامام'
                  : language === 'ar'
                    ? 'نهاية السورة'
                    : language === 'en'
                      ? 'End of Surah'
                      : 'Sure sonu'
                : language === 'ug'
                  ? 'پارە تامام'
                  : language === 'ar'
                    ? 'نهاية الجزء'
                    : language === 'en'
                      ? 'End of Juz'
                      : 'Cüz sonu'} ✦
            </div>
          )}
        </div>

        {/* Scroll-to-top button for long Surahs / Juz */}
        {showScrollTop && (
          <button
            type="button"
            onClick={() => {
              if (scrollRef.current) {
                scrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            aria-label="Scroll to top"
            className="absolute bottom-14 right-4 z-20 w-9 h-9 rounded-full shadow-md flex items-center justify-center text-white dark:text-[#0f1713] transition-opacity cursor-pointer"
            style={{ backgroundColor: accent }}
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        )}

        {/* Quiet Editorial Footer */}
        <div
          dir="ltr"
          className="relative z-10 shrink-0 px-5 py-2 flex items-center justify-between border-t select-none text-[10.5px] tabular-nums"
          style={{ borderColor: frameColor, color: 'var(--rt-text-muted)' }}
        >
          <span className="truncate opacity-80">
            {effectiveTrAlwaysOn
              ? language === 'en'
                ? `Translation On (${trLang.toUpperCase()})`
                : language === 'ug'
                  ? `تەرجىمە ئوچۇق (${trLang.toUpperCase()})`
                  : language === 'ar'
                    ? `الترجمة مفعّلة (${trLang.toUpperCase()})`
                    : `Tercüme Açık (${trLang.toUpperCase()})`
              : language === 'en'
                ? 'Tap ۝ for translation'
                : language === 'ug'
                  ? 'تەرجىمە: ئايەت بەلگىسىنى بېسىڭ'
                  : language === 'ar'
                    ? `الجزء ${pageData.juz}`
                    : 'Tercüme: ayet numarasına dokun'}
          </span>
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-semibold shrink-0"
            style={{ backgroundColor: tintColor, color: accent }}
          >
            <span>{scopeLabels[scope]}</span>
            <span className="opacity-45">·</span>
            <span>{visiblePage} / 604</span>
          </span>
        </div>
      </div>
    </div>
  );
}
