import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { MUTASHABIHAT_MAP } from '../data/mutashabihat';
import { getJuzForPage, toArabicDigits } from '../data/quranIndex';
import {
  fetchIndoPak15Page,
  getCachedIndoPak15Page,
  prefetchIndoPak15Neighbors,
  type IndoPak15PageData,
  type IndoPakLineWordItem,
} from '../services/indopakLayoutApi';
import { getFirstLetterHint, normalizeArabicWord } from '../utils/arabicAlign';
import {
  MEDINA_1405_BISMILLAH,
  getMadina1405SurahTitle,
  getMadina1405WordText,
  loadMadina1405GlyphsForJuz,
  toMadina1405Text,
} from '../utils/madina1405Glyphs';
import {
  MEDINA_1405_INK,
  MEDINA_1405_TAJWEED_DARK,
  MEDINA_1405_TAJWEED_LIGHT,
  getTajweedHexColor,
  getWordTajweedRule,
} from '../utils/tajweed';
import type {
  AlignmentStatus,
  HideMode,
  Language,
  PracticeMode,
  QuranPageData,
  QuranWord,
  RecitationResult,
  StoredMistakeRecord,
  WordAlignment,
} from '../types';
import type { Translations } from '../i18n/translations';

// Authentic printed 15-line Mushaf leaf proportions tuned for "QMH Old Madina" metrics
// Extra vertical headroom ensures line 15 harakat never crowd the bottom Tajweed key.
const LEAF_WIDTH = 430;
const LEAF_HEIGHT = 696;
const ROW_HEIGHT_PX = 40;
const ROW_FONT_PX = 21;

function getWordBaseClasses(isConcealed: boolean): string {
  const base =
    'inline-flex items-center justify-center rounded-[3px] px-[1px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#55e6a5] whitespace-nowrap leading-none font-madina-1405';
  if (isConcealed) return `${base} hover:opacity-85`;
  return `${base} hover:bg-black/[0.04] dark:hover:bg-white/[0.07]`;
}

/**
 * Computes exact Medina Mushaf 1405H inline color & feedback styles matching MadinaHtmlRenderer.tsx
 * so every letter, Tajweed class, ink tone, and live voice feedback highlight is 100% identical.
 */
function getMedina1405WordStyle(params: {
  status: AlignmentStatus | undefined;
  isSelected: boolean;
  isConcealed: boolean;
  isPastMistake: boolean;
  isSimilarPhrase: boolean;
  tajweedColors: boolean;
  displayText: string;
  isDark: boolean;
}): React.CSSProperties {
  const {
    status,
    isSelected,
    isConcealed,
    isPastMistake,
    isSimilarPhrase,
    tajweedColors,
    displayText,
    isDark,
  } = params;

  const ink = isDark ? MEDINA_1405_INK.dark : MEDINA_1405_INK.light;
  const style: React.CSSProperties = { color: ink };

  if (isConcealed) {
    if (isSelected) style.boxShadow = 'inset 0 -2px 0 #55e6a5';
    return style;
  }

  if (status === 'correct') {
    style.color = isDark ? '#5eeaa8' : '#065f46';
    style.backgroundColor = isDark ? 'rgba(16,185,129,0.22)' : 'rgba(16,185,129,0.16)';
    style.boxShadow = isDark
      ? 'inset 0 -1.5px 0 rgba(94,234,168,0.45)'
      : 'inset 0 -1.5px 0 rgba(16,185,129,0.38)';
  } else if (status === 'wrong') {
    style.color = isDark ? '#fca5a5' : '#991b1b';
    style.backgroundColor = isDark ? 'rgba(239,68,68,0.30)' : 'rgba(239,68,68,0.18)';
    style.boxShadow = isDark
      ? 'inset 0 -2px 0 rgba(248,113,113,0.9)'
      : 'inset 0 -2px 0 rgba(220,38,38,0.85)';
  } else if (status === 'skipped') {
    style.color = isDark ? '#fde047' : '#92400e';
    style.backgroundColor = isDark ? 'rgba(234,179,8,0.22)' : 'rgba(234,179,8,0.20)';
  } else if (isPastMistake) {
    style.backgroundColor = isDark ? 'rgba(239,68,68,0.22)' : 'rgba(239,68,68,0.14)';
    style.textDecoration = 'underline wavy rgba(239,68,68,0.82)';
  } else if (isSimilarPhrase) {
    style.backgroundColor = isDark ? 'rgba(96,165,250,0.20)' : 'rgba(59,130,246,0.12)';
  } else if (tajweedColors) {
    const rule = getWordTajweedRule(displayText);
    const hex = getTajweedHexColor(rule, isDark);
    if (hex) style.color = hex;
  }

  if (isSelected) {
    style.boxShadow = 'inset 0 -2px 0 #55e6a5';
  }

  return style;
}

// Authentic Medina Mushaf 1405H Surah header ornamental stencil (sura_border_sym4.svg)
function Medina1405SurahBanner({
  surahNumber,
  arabicName,
  isDark,
}: {
  surahNumber: number;
  arabicName: string;
  isDark: boolean;
}) {
  const title = getMadina1405SurahTitle(surahNumber, arabicName);
  const ink = isDark ? MEDINA_1405_INK.dark : MEDINA_1405_INK.light;

  return (
    <div
      dir="rtl"
      className="medina-1405-sura-frame w-full h-full flex items-center justify-center select-none"
      style={{ color: ink }}
    >
      <span
        dir="rtl"
        className="relative z-10 font-madina-1405 leading-none truncate px-8"
        style={{ fontSize: '18.5px', color: ink }}
      >
        {title}
      </span>
    </div>
  );
}

// Native Medina Mushaf 1405H (QMH Old Madina) Ayah-end rosette glyph: U+06DD + Arabic-Indic digits
function Medina1405AyahRosette({ number, isDark }: { number: number; isDark: boolean }) {
  return (
    <span
      dir="rtl"
      aria-label={`Ayah ${number}`}
      className="inline-flex items-center justify-center shrink-0 font-madina-1405 select-none leading-none px-[1px]"
      style={{
        color: isDark ? MEDINA_1405_INK.dark : MEDINA_1405_INK.light,
        fontSize: '0.96em',
      }}
    >
      {`\u06DD${toArabicDigits(number)}`}
    </span>
  );
}

/**
 * Single authentic printed Mushaf line (1..15) that dynamically shrinks its width slightly
 * ONLY if a very dense line would otherwise overflow horizontally — preserving the exact
 * printed Pakistani 15-line break positions on every single page while never clipping harakat.
 */
function MushafLineRow({
  children,
  isCentered,
  isRuledLine,
  baseFontPx,
  measureKey,
}: {
  children: React.ReactNode;
  isCentered: boolean;
  isRuledLine: boolean;
  baseFontPx: number;
  measureKey: string | number;
}) {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [lineScale, setLineScale] = useState<number>(1);

  useEffect(() => {
    const row = rowRef.current;
    const inner = innerRef.current;
    if (!row || !inner) return;

    const recalc = () => {
      const avail = row.clientWidth;
      const needed = inner.scrollWidth;
      if (avail > 0 && needed > avail + 1) {
        setLineScale(Math.max(0.68, avail / needed));
      } else {
        setLineScale(1);
      }
    };

    const raf = requestAnimationFrame(recalc);
    let cancelled = false;
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) requestAnimationFrame(recalc);
      });
    }
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [children, baseFontPx, measureKey]);

  return (
    <div
      ref={rowRef}
      dir="rtl"
      className={`w-full flex-1 min-h-0 flex items-center overflow-visible ${
        isRuledLine ? 'border-b border-[#111111]/16 dark:border-white/18' : ''
      } ${isCentered ? 'justify-center' : 'justify-between'}`}
      style={{ height: `${ROW_HEIGHT_PX}px` }}
    >
      <div
        ref={innerRef}
        className={`flex items-center whitespace-nowrap font-madina-1405 ${
          isCentered ? 'justify-center gap-[0.34em]' : 'w-full justify-between gap-[0.14em]'
        }`}
        style={{
          fontSize: `${baseFontPx}px`,
          lineHeight: 1.38,
          transform: lineScale < 1 ? `scaleX(${lineScale})` : undefined,
          transformOrigin: isCentered ? 'center center' : 'right center',
        }}
      >
        {children}
      </div>
    </div>
  );
}

interface PakistaniHtmlRendererProps {
  t: Translations;
  language?: Language;
  pageData: QuranPageData;
  indopakPage?: number;
  indopak15Data?: IndoPak15PageData | null;
  isDark?: boolean;
  fontSize: number;
  tajweedColors: boolean;
  highlightMistakeHistory?: boolean;
  highlightSimilarPhrases?: boolean;
  savedMistakes?: StoredMistakeRecord[];
  practiceMode: PracticeMode;
  hideMode: HideMode;
  revealedWordIds: Set<string>;
  onRevealWord: (wordId: string) => void;
  result: RecitationResult | null;
  selectedWordId: string | null;
  onSelectWord: (word: QuranWord, alignment?: WordAlignment) => void;
  focusedAyahNumber: number | null;
  immersionMode?: boolean;
}

export function PakistaniHtmlRenderer({
  t,
  language = 'tr',
  pageData,
  indopakPage,
  indopak15Data,
  isDark = false,
  tajweedColors,
  highlightMistakeHistory = false,
  highlightSimilarPhrases = false,
  savedMistakes = [],
  practiceMode,
  hideMode,
  revealedWordIds,
  onRevealWord,
  result,
  selectedWordId,
  onSelectWord,
  focusedAyahNumber,
  immersionMode = false,
}: PakistaniHtmlRendererProps) {
  const targetPage = Math.max(1, Math.min(610, Math.floor(indopakPage ?? pageData.page)));

  const containerRef = useRef<HTMLDivElement | null>(null);
  const leafRef = useRef<HTMLDivElement | null>(null);

  const [localLayout, setLocalLayout] = useState<IndoPak15PageData | null>(() => {
    if (indopak15Data && indopak15Data.page === targetPage) return indopak15Data;
    return getCachedIndoPak15Page(targetPage);
  });
  const [loadingLayout, setLoadingLayout] = useState<boolean>(() => {
    if (indopak15Data && indopak15Data.page === targetPage) return false;
    return !getCachedIndoPak15Page(targetPage);
  });
  const [failedPage, setFailedPage] = useState<number | null>(null);
  const [glyphVersion, setGlyphVersion] = useState<number>(0);
  const [pageScale, setPageScale] = useState<number>(1);
  const [scaledHeight, setScaledHeight] = useState<number>(LEAF_HEIGHT);

  // Strictly match targetPage so swiping or switching modes NEVER flashes another page's text
  const layout =
    indopak15Data && indopak15Data.page === targetPage
      ? indopak15Data
      : localLayout && localLayout.page === targetPage
        ? localLayout
        : null;
  const activeJuzNumber = layout?.juz ?? pageData.juz;
  const isWaitingForPage = !layout && failedPage !== targetPage;

  useEffect(() => {
    if (indopak15Data && indopak15Data.page === targetPage) {
      setLocalLayout(indopak15Data);
      setLoadingLayout(false);
      setFailedPage(null);
      prefetchIndoPak15Neighbors(targetPage, language);
      return;
    }

    const cached = getCachedIndoPak15Page(targetPage);
    if (cached) {
      setLocalLayout(cached);
      setLoadingLayout(false);
      setFailedPage(null);
      prefetchIndoPak15Neighbors(targetPage, language);
      return;
    }

    let cancelled = false;
    setLoadingLayout(true);
    setFailedPage(null);
    fetchIndoPak15Page(targetPage, language).then((data) => {
      if (cancelled) return;
      if (data) {
        setLocalLayout(data);
        setFailedPage(null);
        prefetchIndoPak15Neighbors(targetPage, language);
      } else {
        setFailedPage(targetPage);
      }
      setLoadingLayout(false);
    });

    return () => {
      cancelled = true;
    };
  }, [indopak15Data, language, targetPage]);

  // Load exact offline Medina 1405H glyph tables & manifest for the active juz (+ neighbors)
  useEffect(() => {
    let cancelled = false;
    loadMadina1405GlyphsForJuz(activeJuzNumber).then(() => {
      if (!cancelled) setGlyphVersion((v) => v + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [activeJuzNumber]);

  // Scale strictly from fixed LEAF_WIDTH × LEAF_HEIGHT constants so EVERY page (1..610)
  // renders at the exact same physical width and height on screen.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let rafId = 0;
    const recalc = () => {
      const availW = container.clientWidth;
      const availH = container.clientHeight;
      if (availW <= 0) return;

      const scaleX = Math.max(0.28, (availW - 8) / LEAF_WIDTH);
      let nextScale = Math.max(0.28, Math.min(1.9, scaleX));
      if (immersionMode && availH > 60) {
        const scaleY = Math.max(0.28, (availH - 10) / LEAF_HEIGHT);
        nextScale = Math.max(0.28, Math.min(2.1, Math.min(scaleX, scaleY)));
      }
      setPageScale(nextScale);
      setScaledHeight(Math.round(LEAF_HEIGHT * nextScale));
    };

    const schedule = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        recalc();
        rafId = requestAnimationFrame(recalc);
      });
    };

    schedule();
    const ro = new ResizeObserver(schedule);
    ro.observe(container);

    const t1 = window.setTimeout(schedule, 120);
    const t2 = window.setTimeout(schedule, 360);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      ro.disconnect();
    };
  }, [immersionMode]);

  const alignmentByWordId = useMemo(() => {
    const map = new Map<string, WordAlignment>();
    if (!result) return map;
    for (const al of result.alignments) {
      if (al.expectedWordId) map.set(al.expectedWordId, al);
    }
    return map;
  }, [result]);

  const historicalMistakeWordIds = useMemo(() => {
    const set = new Set<string>();
    if (!highlightMistakeHistory) return set;
    for (const m of savedMistakes) {
      if (m.page === targetPage && !m.resolved) {
        set.add(`${m.surahNumber}:${m.ayahNumberInSurah}:${m.wordIndex}`);
      }
    }
    return set;
  }, [highlightMistakeHistory, savedMistakes, targetPage]);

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

  const isLinesHiddenActive = practiceMode === 'memorize' && hideMode === 'lines';
  const isOpeningPage = targetPage === 1 || targetPage === 2;

  const juzInfo = getJuzForPage(Math.min(604, targetPage));
  const juzArabicLabel = toMadina1405Text(
    layout?.juz && layout.juz !== juzInfo?.number
      ? `الجزء ${toArabicDigits(activeJuzNumber)}`
      : juzInfo?.arabicName || `الجزء ${toArabicDigits(activeJuzNumber)}`,
  );

  // Trigger verbatim lookup with glyphVersion dependency so titles update once manifest loads
  // Avoid flashing Medina's surah header while an IndoPak page is still loading
  const firstSurah = layout
    ? layout.pageData.surahs[0]
    : failedPage === targetPage
      ? pageData.surahs[0]
      : undefined;
  const headerSurahArabic = useMemo(
    () => (firstSurah ? getMadina1405SurahTitle(firstSurah.number, firstSurah.nameArabic) : ''),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [firstSurah?.number, firstSurah?.nameArabic, glyphVersion],
  );

  const inkColor = isDark ? MEDINA_1405_INK.dark : MEDINA_1405_INK.light;
  const legendPalette = isDark ? MEDINA_1405_TAJWEED_DARK : MEDINA_1405_TAJWEED_LIGHT;
  const bismillahWords = useMemo(() => MEDINA_1405_BISMILLAH.split(' '), []);

  const renderWord = (item: IndoPakLineWordItem) => {
    const word = item.wordRef;
    if (!word) return null;

    // Never pass split-ayah page word count; wordIndex is always the full-ayah 0-based index
    const displayText = getMadina1405WordText(
      word.surahNumber,
      word.ayahNumberInSurah,
      word.wordIndex,
      item.textUthmani || item.textIndopak,
    );
    const alignment = alignmentByWordId.get(word.id);
    const status = alignment?.status;
    const isSelected = selectedWordId === word.id;
    const isFocused = focusedAyahNumber === null || focusedAyahNumber === item.globalAyahNumber;

    const shouldHide =
      practiceMode === 'memorize' &&
      hideMode !== 'none' &&
      !revealedWordIds.has(word.id) &&
      !status;

    const handleClick = () => {
      if (shouldHide) onRevealWord(word.id);
      onSelectWord(word, alignment);
    };

    const plainLen = normalizeArabicWord(displayText).length || 3;
    const blockWidthEm = Math.max(1.15, Math.min(3.4, plainLen * 0.44));
    const isPastMistake = !shouldHide && !status && historicalMistakeWordIds.has(word.id);
    const isSimilarPhrase =
      !shouldHide &&
      !status &&
      !isPastMistake &&
      highlightSimilarPhrases &&
      Boolean(MUTASHABIHAT_MAP[`${word.surahNumber}:${word.ayahNumberInSurah}`]);

    const wordStyle = getMedina1405WordStyle({
      status,
      isSelected,
      isConcealed: shouldHide,
      isPastMistake,
      isSimilarPhrase,
      tajweedColors,
      displayText,
      isDark,
    });

    return (
      <button
        key={item.id}
        type="button"
        onClick={handleClick}
        data-ayah-surah={word.surahNumber}
        data-ayah-num={word.ayahNumberInSurah}
        style={{ ...wordStyle, WebkitTouchCallout: 'none' }}
        className={`${getWordBaseClasses(shouldHide)} ${isFocused ? 'opacity-100' : 'opacity-30'}`}
        title={
          shouldHide
            ? t.labels.tapHiddenHint
            : alignment?.status === 'wrong'
              ? `${t.labels.expected}: ${displayText} | ${t.labels.youSaid}: ${alignment.spokenText}`
              : t.labels.tapWordHint
        }
      >
        {shouldHide && hideMode === 'blur' ? (
          <span className="blur-[4.5px] select-none hover:blur-[2px]">{displayText}</span>
        ) : shouldHide && hideMode === 'blocks' ? (
          <span
            aria-label="hidden word"
            className="inline-block h-[0.95em] rounded-[4px] bg-[#efefef] dark:bg-[#2a2a2a] border border-[#e0e0e0] dark:border-[#3a3a3a] align-middle"
            style={{ width: `${blockWidthEm}em` }}
          />
        ) : shouldHide && hideMode === 'lines' ? (
          <span
            aria-label="hidden word"
            className="inline-block h-[0.86em] text-transparent select-none"
            style={{ width: `${blockWidthEm}em` }}
          >
            _
          </span>
        ) : shouldHide && hideMode === 'first-letter' ? (
          <span className="text-[#6b7280] dark:text-[#9ca3af]">
            {getFirstLetterHint(displayText)}
          </span>
        ) : (
          displayText
        )}
      </button>
    );
  };

  // Build exact 15 line slots from authentic Pakistani 15-line layout data
  const lineNumbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  const bannerByLine = new Map<number, { surahNumber: number; arabicName: string }>();
  const bismillahLines = new Set<number>();

  if (layout) {
    for (const b of layout.banners) {
      bannerByLine.set(b.bannerLine, {
        surahNumber: b.surahNumber,
        arabicName: b.arabicName,
      });
      if (b.bismillahLine !== null) bismillahLines.add(b.bismillahLine);
    }
  }

  const scaledWrapperWidth = Math.round(LEAF_WIDTH * pageScale);
  const scaledWrapperHeight = Math.round(LEAF_HEIGHT * pageScale);

  return (
    <div
      ref={containerRef}
      dir="ltr"
      className={`w-full flex items-center justify-center overflow-hidden select-text ${
        immersionMode ? 'h-full min-h-0 flex-1' : 'py-1'
      }`}
      style={!immersionMode ? { minHeight: `${scaledHeight}px` } : undefined}
    >
      <div
        dir="ltr"
        className="relative flex items-center justify-center shrink-0 overflow-hidden"
        style={{
          width: `${scaledWrapperWidth}px`,
          height: `${scaledWrapperHeight}px`,
        }}
      >
        {/* Exact Medina Mushaf 1405H typography ("QMH Old Madina"), Surah frame SVG,
            native Ayah rosettes, and exact 1405H Tajweed/ink hex colors — locked to a
            strictly uniform 430×682 frame across ALL 610 Pakistani 15-line pages! */}
        <div
          ref={leafRef}
          dir="rtl"
          className="relative flex flex-col justify-between bg-white dark:bg-[#1b1b1b] border border-[#111111]/14 dark:border-white/14 rounded-[4px] box-border overflow-hidden shrink-0"
          style={{
            width: `${LEAF_WIDTH}px`,
            height: `${LEAF_HEIGHT}px`,
            minWidth: `${LEAF_WIDTH}px`,
            maxWidth: `${LEAF_WIDTH}px`,
            minHeight: `${LEAF_HEIGHT}px`,
            maxHeight: `${LEAF_HEIGHT}px`,
            padding: '10px 12px 10px 12px',
            color: inkColor,
            transform: `scale(${pageScale})`,
            transformOrigin: 'center center',
          }}
        >
          {/* Subtle inner Medina rule */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-[5px] rounded-[2px] border border-[#111111]/10 dark:border-white/10"
          />

          {/* Top Running Page Header matching Medina 1405H */}
          <div className="relative z-10 h-[24px] flex items-center justify-between px-3.5 pb-1 border-b border-[#111111]/14 dark:border-white/14 select-none shrink-0">
            <span
              className="font-madina-1405 text-[14.5px] leading-tight"
              style={{ color: inkColor }}
            >
              {headerSurahArabic}
            </span>
            {(loadingLayout || isWaitingForPage) && (
              <Loader2 className="w-3 h-3 animate-spin text-[#149964] dark:text-[#55e6a5]" />
            )}
            <span
              className="font-madina-1405 text-[14.5px] leading-tight"
              style={{ color: inkColor }}
            >
              {juzArabicLabel}
            </span>
          </div>

          {/* Exact 15-Line Pakistani Mushaf Grid Body (identical box dimensions on every page 1..610) */}
          <div className="relative z-10 flex-1 min-h-0 flex flex-col justify-between px-[12px] py-[5px] overflow-hidden">
            {layout ? (
              lineNumbers.map((lineNum) => {
                const banner = bannerByLine.get(lineNum);
                if (banner) {
                  return (
                    <div
                      key={`L-${lineNum}`}
                      className="w-full flex-1 min-h-0 flex items-center"
                      style={{ height: `${ROW_HEIGHT_PX}px` }}
                    >
                      <Medina1405SurahBanner
                        surahNumber={banner.surahNumber}
                        arabicName={banner.arabicName}
                        isDark={isDark}
                      />
                    </div>
                  );
                }

                if (bismillahLines.has(lineNum)) {
                  return (
                    <div
                      key={`L-${lineNum}`}
                      dir="rtl"
                      className="w-full flex-1 min-h-0 flex items-center justify-center gap-[0.26em] font-madina-1405 select-none"
                      style={{
                        height: `${ROW_HEIGHT_PX}px`,
                        fontSize: `${ROW_FONT_PX}px`,
                        color: inkColor,
                      }}
                    >
                      {bismillahWords.map((w, wi) => {
                        const hex = tajweedColors
                          ? getTajweedHexColor(getWordTajweedRule(w), isDark)
                          : null;
                        return (
                          <span key={`bsm-${lineNum}-${wi}`} style={{ color: hex || inkColor }}>
                            {w}
                          </span>
                        );
                      })}
                    </div>
                  );
                }

                const items = layout.lines[lineNum] || [];
                if (items.length === 0) {
                  return (
                    <div
                      key={`L-${lineNum}`}
                      className={`w-full flex-1 min-h-0 ${
                        isLinesHiddenActive ? 'border-b border-[#111111]/12 dark:border-white/12' : ''
                      }`}
                      style={{ height: `${ROW_HEIGHT_PX}px` }}
                    />
                  );
                }

                const wordCount = items.filter((it) => it.type === 'word').length;
                const nextLineHasBanner =
                  bannerByLine.has(lineNum + 1) ||
                  bismillahLines.has(lineNum + 1) ||
                  lineNum === layout.maxLineUsed;
                const isCentered = isOpeningPage || (wordCount <= 5 && nextLineHasBanner);

                return (
                  <MushafLineRow
                    key={`L-${lineNum}`}
                    isCentered={isCentered}
                    isRuledLine={isLinesHiddenActive}
                    baseFontPx={ROW_FONT_PX}
                    measureKey={`${targetPage}-${glyphVersion}`}
                  >
                    {items.map((item) => {
                      if (item.type === 'end') {
                        const extras =
                          extrasByAyahKey.get(`${item.surahNumber}:${item.ayahNumberInSurah}`) ?? [];
                        const isFocused =
                          focusedAyahNumber === null || focusedAyahNumber === item.globalAyahNumber;
                        return (
                          <span
                            key={item.id}
                            data-ayah-surah={item.surahNumber}
                            data-ayah-num={item.ayahNumberInSurah}
                            className={`inline-flex items-center gap-[2px] shrink-0 ${
                              isFocused ? 'opacity-100' : 'opacity-30'
                            }`}
                          >
                            {extras.map((ex, exIdx) => (
                              <span
                                key={`ex-${item.id}-${exIdx}`}
                                title={`${t.labels.legendUnclear}: ${ex.spokenText}`}
                                className="inline-flex items-baseline gap-0.5 px-1 rounded bg-[#7c3aed]/14 dark:bg-[#8b5cf6]/24 text-[#5b21b6] dark:text-[#c4b5fd] line-through decoration-[#7c3aed] text-[0.68em]"
                              >
                                <Plus className="w-2.5 h-2.5 inline shrink-0" />
                                {ex.spokenText}
                              </span>
                            ))}
                            <Medina1405AyahRosette
                              number={item.ayahNumberInSurah}
                              isDark={isDark}
                            />
                          </span>
                        );
                      }
                      return renderWord(item);
                    })}
                  </MushafLineRow>
                );
              })
            ) : isWaitingForPage || loadingLayout ? (
              <div className="flex-1 flex flex-col justify-between py-2 opacity-40">
                {lineNumbers.map((l) => (
                  <div
                    key={`sk-${l}`}
                    className="h-[18px] w-full rounded bg-[#e5e7eb] dark:bg-[#2a2a2a] animate-pulse"
                  />
                ))}
              </div>
            ) : (
              /* Graceful offline fallback using locally bundled Quran text in Medina 1405H style */
              <div
                dir="rtl"
                className="flex-1 min-h-0 overflow-y-auto quiet-scroll flex flex-col justify-start font-madina-1405 text-justify [text-align-last:center] py-1"
                style={{ fontSize: '18.5px', lineHeight: 1.72, color: inkColor }}
              >
                {pageData.ayahs.map((ayah) => (
                  <span key={`fb-${ayah.number}`}>
                    {ayah.words.map((w, wi) => {
                      const fbText = toMadina1405Text(w.text);
                      const fbStyle = getMedina1405WordStyle({
                        status: alignmentByWordId.get(w.id)?.status,
                        isSelected: selectedWordId === w.id,
                        isConcealed: false,
                        isPastMistake: false,
                        isSimilarPhrase: false,
                        tajweedColors,
                        displayText: fbText,
                        isDark,
                      });
                      return (
                        <span key={w.id}>
                          <button
                            type="button"
                            data-ayah-surah={w.surahNumber}
                            data-ayah-num={w.ayahNumberInSurah}
                            onClick={() => onSelectWord(w, alignmentByWordId.get(w.id))}
                            style={{ ...fbStyle, WebkitTouchCallout: 'none' }}
                            className={getWordBaseClasses(false)}
                          >
                            {fbText}
                          </button>
                          {wi < ayah.words.length - 1 ? ' ' : ' '}
                        </span>
                      );
                    })}
                    <Medina1405AyahRosette number={ayah.numberInSurah} isDark={isDark} />{' '}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Bottom Medina 1405H Page Number flanked by exact Medina 1405H Tajweed color key */}
          <div className="relative z-10 h-[26px] mt-[2px] flex items-center justify-between px-2 pt-1 border-t border-[#111111]/12 dark:border-white/12 select-none shrink-0">
            {tajweedColors ? (
              <div className="flex items-center gap-2 text-[8.5px] leading-none font-medium">
                <span
                  className="inline-flex items-center gap-1 whitespace-nowrap"
                  style={{ color: legendPalette.qalqalah }}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
                  {t.labels.qalqalah}
                </span>
                <span
                  className="inline-flex items-center gap-1 whitespace-nowrap"
                  style={{ color: legendPalette.ghunnah }}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
                  {t.labels.ghunnah}
                </span>
              </div>
            ) : (
              <span className="w-1" />
            )}

            <span
              className="font-madina-1405 text-[14.5px] leading-none px-2 shrink-0"
              style={{ color: inkColor }}
            >
              {toArabicDigits(targetPage)}
            </span>

            {tajweedColors ? (
              <div className="flex items-center gap-2 text-[8.5px] leading-none font-medium">
                <span
                  className="inline-flex items-center gap-1 whitespace-nowrap"
                  style={{ color: legendPalette.madd }}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
                  {t.labels.madd}
                </span>
                <span
                  className="inline-flex items-center gap-1 whitespace-nowrap"
                  style={{ color: legendPalette.silent }}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
                  {t.labels.silent}
                </span>
              </div>
            ) : (
              <span className="w-1" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
