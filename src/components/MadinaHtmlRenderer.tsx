import { useEffect, useMemo, useRef, useState } from 'react';
import { MUTASHABIHAT_MAP } from '../data/mutashabihat';
import {
  MEDINA_1405_TAJWEED_DARK,
  MEDINA_1405_TAJWEED_LIGHT,
  getTajweedClassName,
  getWordTajweedRule,
  type ActiveTajweedRule,
} from '../utils/tajweed';
import type { MadinaLineMetric } from './MushafAnalyzerSheet';
import type {
  HideMode,
  MadinaLayoutId,
  PracticeMode,
  QuranPageData,
  QuranWord,
  RecitationResult,
  StoredMistakeRecord,
  WordAlignment,
} from '../types';

const QMH_SCRIPT_ID = 'quran-madina-html-loader-script';
const QMH_TAG = 'quran-madina-html';

let qmhLoadPromise: Promise<void> | null = null;
let loadedLayout: MadinaLayoutId | null = null;

function ensureQuranMadinaLoaded(layout: MadinaLayoutId = '1405H'): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve();
  }
  if (window.customElements?.get(QMH_TAG)) {
    if (!loadedLayout) loadedLayout = layout;
    return Promise.resolve();
  }
  if (qmhLoadPromise) return qmhLoadPromise;

  qmhLoadPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById(QMH_SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      if (window.customElements?.get(QMH_TAG)) {
        loadedLayout = layout;
        resolve();
        return;
      }
      existing.addEventListener('load', () => {
        loadedLayout = layout;
        resolve();
      }, { once: true });
      existing.addEventListener('error', () => {
        qmhLoadPromise = null;
        reject(new Error('Failed to load bundled quran-madina-html script.'));
      }, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.id = QMH_SCRIPT_ID;
    script.src = '/quran-madina/engine/quran-madina-html.js';
    script.async = true;
    script.setAttribute('data-cdn', '/quran-madina/');
    script.setAttribute('data-layout', layout);
    script.onload = () => {
      loadedLayout = layout;
      resolve();
    };
    script.onerror = () => {
      qmhLoadPromise = null;
      reject(new Error('Failed to load bundled quran-madina-html script.'));
    };
    document.head.appendChild(script);
  });

  return qmhLoadPromise;
}

export function getLoadedMadinaLayout(): MadinaLayoutId | null {
  return loadedLayout;
}

const TAJWEED_HEX_LIGHT: Record<string, string> = MEDINA_1405_TAJWEED_LIGHT;
const TAJWEED_HEX_DARK: Record<string, string> = MEDINA_1405_TAJWEED_DARK;

interface MadinaHtmlRendererProps {
  page: number;
  pageData: QuranPageData;
  isDark: boolean;
  madinaLayout?: MadinaLayoutId;
  fontSizeScale?: number;
  tajweedColors: boolean;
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
  fitToContainer?: boolean;
  onLineMetricsChange?: (metrics: MadinaLineMetric[]) => void;
  onReadyFailed?: () => void;
}

const BASE_QMH_FONT = 22;

export function MadinaHtmlRenderer({
  page,
  pageData,
  isDark,
  madinaLayout = '1405H',
  tajweedColors,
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
  fitToContainer = true,
  onLineMetricsChange,
  onReadyFailed,
}: MadinaHtmlRendererProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tagRef = useRef<HTMLElement | null>(null);
  const [ready, setReady] = useState<boolean>(() =>
    typeof window !== 'undefined' ? Boolean(window.customElements?.get(QMH_TAG)) : false,
  );
  const [failed, setFailed] = useState(false);
  const [pageScale, setPageScale] = useState<number>(1);
  const pageScaleRef = useRef<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const offsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [measuredPage, setMeasuredPage] = useState<number | null>(null);
  const [natSize, setNatSize] = useState<{ w: number; h: number } | null>(null);

  // Load bundled offline Madina engine (1405H or 1441H) once
  useEffect(() => {
    let active = true;
    ensureQuranMadinaLoaded(madinaLayout)
      .then(() => {
        if (active) setReady(true);
      })
      .catch(() => {
        if (active) {
          setFailed(true);
          onReadyFailed?.();
        }
      });
    return () => {
      active = false;
    };
  }, [madinaLayout, onReadyFailed]);

  // Measure container width+height AND the true unscaled rendered 15-line page ink box
  // (using the real <quran-madina-html-line> tag + every word span so RTL leftward overflow
  // on Android WebView / HarfBuzz is always captured, scaled down, and dead-centered).
  useEffect(() => {
    const container = containerRef.current;
    const host = tagRef.current;
    if (!container || !ready || !host) return;

    // Reset stale centering offset & hide briefly until exact scale for this page/layout is measured
    offsetRef.current = { x: 0, y: 0 };
    setOffset((prev) => (prev.x === 0 && prev.y === 0 ? prev : { x: 0, y: 0 }));
    setMeasuredPage((prev) => (prev === null ? prev : null));

    let rafId = 0;
    const recalc = () => {
      const availW = container.clientWidth;
      const availH = container.clientHeight;
      if (availW <= 0) return;

      const cRect = container.getBoundingClientRect();
      const conCenterX = cRect.left + availW / 2;
      const conCenterY = cRect.top + availH / 2;
      const curScale = pageScaleRef.current > 0 ? pageScaleRef.current : 1;
      const curOff = offsetRef.current;

      // Engine creates <quran-madina-html-line> custom element tags (NOT a CSS class!)
      const lines = host.querySelectorAll<HTMLElement>(
        'quran-madina-html-line, .quran-madina-html-line',
      );
      if (lines.length === 0) return;

      let maxLineW = 0;
      let minLeft = Infinity;
      let maxRight = -Infinity;
      let minTop = Infinity;
      let maxBottom = -Infinity;
      const rawMetrics: { w: number; words: number; chars: number; isHeader: boolean; preview: string }[] = [];

      const includeRect = (r: DOMRect) => {
        if (r.width > 0 && r.height > 0) {
          minLeft = Math.min(minLeft, r.left);
          maxRight = Math.max(maxRight, r.right);
          minTop = Math.min(minTop, r.top);
          maxBottom = Math.max(maxBottom, r.bottom);
        }
      };

      lines.forEach((ln) => {
        const w = Math.max(ln.offsetWidth, ln.scrollWidth);
        maxLineW = Math.max(maxLineW, w);
        includeRect(ln.getBoundingClientRect());
        const ink = document.createRange();
        ink.selectNodeContents(ln);
        includeRect(ink.getBoundingClientRect());

        const wordEls = ln.querySelectorAll<HTMLElement>('.quran-madina-html-word');
        wordEls.forEach((we) => includeRect(we.getBoundingClientRect()));

        const text = (ln.textContent || '').trim();
        const isHeader = Boolean(ln.querySelector('.quran-madina-html-sura-start'));
        rawMetrics.push({
          w,
          words: Array.from(wordEls).filter((el) => /[\u0621-\u064A\u066E-\u06D3]/.test(el.textContent || '')).length,
          chars: text.length,
          isHeader,
          preview: text.slice(0, 34),
        });
      });

      if (onLineMetricsChange && rawMetrics.length > 0) {
        const denom = Math.max(1, maxLineW);
        onLineMetricsChange(
          rawMetrics.map((m, idx) => ({
            lineNumber: idx + 1,
            wordCount: m.words,
            charCount: m.chars,
            widthPx: Math.round(m.w),
            fillRatio: Math.max(0.08, Math.min(1, m.w / denom)),
            isHeader: m.isHeader,
            preview: m.preview,
          })),
        );
      }

      const contentEl = (host.firstElementChild as HTMLElement | null) ?? host;
      const hostRect = host.getBoundingClientRect();
      const hasBbox =
        Number.isFinite(minLeft) && Number.isFinite(maxRight) && maxRight > minLeft;
      const bboxW = hasBbox ? (maxRight - minLeft) / curScale : 0;
      const bboxH =
        Number.isFinite(minTop) && Number.isFinite(maxBottom) && maxBottom > minTop
          ? (maxBottom - minTop) / curScale
          : 0;

      const natW = Math.ceil(
        Math.max(
          maxLineW,
          bboxW,
          contentEl.scrollWidth,
          contentEl.offsetWidth,
          host.scrollWidth,
          host.offsetWidth,
          hostRect.width > 0 ? hostRect.width / curScale : 0,
        ),
      );
      const natH = Math.ceil(
        Math.max(
          bboxH,
          contentEl.scrollHeight,
          contentEl.offsetHeight,
          host.scrollHeight,
          host.offsetHeight,
          hostRect.height > 0 ? hostRect.height / curScale : 0,
        ),
      );
      if (natW <= 0 || natH <= 0) return;

      setNatSize((prev) => (prev && prev.w === natW && prev.h === natH ? prev : { w: natW, h: natH }));

      // Balanced breathing margin so letters, tashkeel, and rosettes never clip or touch vertical edge labels
      const safePadX = 14;
      const safePadY = 12;
      const maxFitW = Math.max(40, availW - safePadX);
      const maxFitH = Math.max(40, availH - safePadY);
      const scaleX = Math.max(0.2, maxFitW / natW);
      const nextScale =
        fitToContainer && availH > 60
          ? Math.max(0.2, Math.min(2.1, Math.min(scaleX, maxFitH / natH)))
          : Math.max(0.2, Math.min(2.1, scaleX));

      // Re-center the ACTUAL rendered ink bounding box using uniform scale (zero distortion, zero clipping!)
      let nextOffX = curOff.x;
      let nextOffY = curOff.y;
      if (hasBbox) {
        const visCenterX = (minLeft + maxRight) / 2;
        const visCenterY = (minTop + maxBottom) / 2;
        const unscaledDistX = (visCenterX - (conCenterX + curOff.x)) / curScale;
        const unscaledDistY = (visCenterY - (conCenterY + curOff.y)) / curScale;
        const maxOffX = Math.max(0, (availW - bboxW * nextScale) / 2);
        const maxOffY = fitToContainer ? Math.max(0, (availH - bboxH * nextScale) / 2) : availH * 0.2;
        nextOffX = Math.max(-maxOffX, Math.min(maxOffX, -unscaledDistX * nextScale));
        nextOffY = Math.max(-maxOffY, Math.min(maxOffY, -unscaledDistY * nextScale));
      }

      if (Math.abs(nextScale - pageScaleRef.current) > 0.004) {
        pageScaleRef.current = nextScale;
        setPageScale(nextScale);
      }
      if (
        Math.abs(nextOffX - curOff.x) > 0.75 ||
        Math.abs(nextOffY - curOff.y) > 0.75
      ) {
        offsetRef.current = { x: nextOffX, y: nextOffY };
        setOffset({ x: nextOffX, y: nextOffY });
      }
      setMeasuredPage(page);
    };

    const scheduleRecalc = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        recalc();
        rafId = requestAnimationFrame(recalc);
      });
    };

    scheduleRecalc();
    const ro = new ResizeObserver(scheduleRecalc);
    ro.observe(container);
    ro.observe(host);

    const mo = new MutationObserver(scheduleRecalc);
    mo.observe(host, { childList: true, subtree: true });

    let cancelled = false;
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) scheduleRecalc();
      });
    }
    const onFontsDone = () => {
      if (!cancelled) scheduleRecalc();
    };
    document.fonts?.addEventListener?.('loadingdone', onFontsDone);

    const t1 = window.setTimeout(scheduleRecalc, 120);
    const t2 = window.setTimeout(scheduleRecalc, 380);
    const t3 = window.setTimeout(scheduleRecalc, 800);
    const t4 = window.setTimeout(scheduleRecalc, 1400);

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      ro.disconnect();
      mo.disconnect();
      document.fonts?.removeEventListener?.('loadingdone', onFontsDone);
    };
  }, [fitToContainer, madinaLayout, onLineMetricsChange, page, ready]);

  // Fast lookups for alignment, QuranWord metadata, and historical mistakes
  const alignmentByWordId = useMemo(() => {
    const map = new Map<string, WordAlignment>();
    if (!result) return map;
    for (const al of result.alignments) {
      if (al.expectedWordId) map.set(al.expectedWordId, al);
    }
    return map;
  }, [result]);

  const wordMap = useMemo(() => {
    const map = new Map<string, QuranWord>();
    if (pageData.page !== page) return map;
    for (const ayah of pageData.ayahs) {
      for (const w of ayah.words) map.set(w.id, w);
    }
    return map;
  }, [page, pageData]);

  const ayahGlobalByKey = useMemo(() => {
    const map = new Map<string, number>();
    if (pageData.page !== page) return map;
    for (const ayah of pageData.ayahs) {
      map.set(`${ayah.surahNumber}:${ayah.numberInSurah}`, ayah.number);
    }
    return map;
  }, [page, pageData]);

  const historicalMistakeIds = useMemo(() => {
    const set = new Set<string>();
    if (!highlightMistakeHistory) return set;
    for (const m of savedMistakes) {
      if (m.page === page && !m.resolved) {
        set.add(`${m.surahNumber}:${m.ayahNumberInSurah}:${m.wordIndex}`);
      }
    }
    return set;
  }, [highlightMistakeHistory, page, savedMistakes]);

  // Apply non-destructive color/mask styling directly to the rendered 15-line DOM
  // (zero padding/margin/border changes so printed letter-stretch justification stays 100% exact!)
  useEffect(() => {
    const host = tagRef.current;
    if (!ready || !host) return;

    const decorate = () => {
      const parts = host.querySelectorAll<HTMLElement>('.quran-madina-html-part');
      const wordIndexCounterByAyah = new Map<string, number>();
      const palette = isDark ? TAJWEED_HEX_DARK : TAJWEED_HEX_LIGHT;

      parts.forEach((part) => {
        // Parse class "quran-madina-html-067-001"
        const match = Array.from(part.classList)
          .map((c) => c.match(/^quran-madina-html-(\d{3})-(\d{3})$/))
          .find(Boolean);
        if (!match) return;

        const surahNum = parseInt(match[1], 10);
        const ayahNum = parseInt(match[2], 10);
        const ayahKey = `${surahNum}:${ayahNum}`;

        // Skip Surah title / decorative basmala header slots (aya <= 0 except Al-Fatiha aya 1)
        const isDecorative = ayahNum <= 0;
        const globalNum = ayahGlobalByKey.get(ayahKey);
        const isFocused =
          focusedAyahNumber === null || globalNum === undefined || globalNum === focusedAyahNumber;
        part.style.opacity = isFocused ? '1' : '0.32';

        if (isDecorative) return;

        const isSimilar = highlightSimilarPhrases && Boolean(MUTASHABIHAT_MAP[ayahKey]);
        const wordEls = part.querySelectorAll<HTMLElement>('.quran-madina-html-word');

        wordEls.forEach((wordEl) => {
          const rawWordText = wordEl.textContent || '';
          const isRealWord =
            wordEl.hasAttribute('data-qmh-w') || /[\u0621-\u064A\u066E-\u06D3]/.test(rawWordText);
          if (!isRealWord) {
            wordEl.style.backgroundColor = '';
            wordEl.style.backgroundImage = '';
            wordEl.style.color = '';
            wordEl.style.filter = '';
            wordEl.style.boxShadow = '';
            wordEl.style.opacity = '';
            return;
          }

          const prevIdx = wordIndexCounterByAyah.get(ayahKey) ?? 0;
          wordIndexCounterByAyah.set(ayahKey, prevIdx + 1);
          const wordId = `${surahNum}:${ayahNum}:${prevIdx}`;
          const alignment = alignmentByWordId.get(wordId);
          const status = alignment?.status;
          const isSelected = selectedWordId === wordId;
          const isActiveCursor = activeWordId === wordId;
          const isPastMistake = historicalMistakeIds.has(wordId);
          const isConcealed =
            practiceMode === 'memorize' &&
            hideMode !== 'none' &&
            !revealedWordIds.has(wordId) &&
            !status;

          wordEl.dataset.qmhWordId = wordId;
          wordEl.style.cursor = 'pointer';
          wordEl.style.borderRadius = '3px';
          wordEl.style.transition = 'background-color 140ms ease, color 140ms ease, filter 140ms ease, opacity 140ms ease';

          // Reset visual styles cleanly
          wordEl.style.backgroundColor = '';
          wordEl.style.color = '';
          wordEl.style.filter = '';
          wordEl.style.textDecoration = '';
          wordEl.style.boxShadow = '';
          wordEl.style.backgroundImage = '';
          wordEl.style.opacity = '';

          if (isConcealed) {
            if (hideMode === 'blur') {
              wordEl.style.filter = 'blur(5px)';
            } else if (hideMode === 'blocks') {
              wordEl.style.color = 'transparent';
              wordEl.style.backgroundColor = isDark ? 'rgba(255,255,255,0.11)' : 'rgba(15,23,42,0.08)';
            } else if (hideMode === 'lines') {
              wordEl.style.color = 'transparent';
              wordEl.style.backgroundImage = isDark
                ? 'linear-gradient(to top, transparent 22%, rgba(203,213,225,0.38) 22%, rgba(203,213,225,0.38) 31%, transparent 31%)'
                : 'linear-gradient(to top, transparent 22%, rgba(100,116,139,0.34) 22%, rgba(100,116,139,0.34) 31%, transparent 31%)';
            } else if (hideMode === 'first-letter') {
              wordEl.style.color = isDark ? 'rgba(242,242,242,0.2)' : 'rgba(17,17,17,0.18)';
            }
            if (isActiveCursor || isSelected) {
              wordEl.style.boxShadow = 'inset 0 -2px 0 #55e6a5';
            }
            return;
          }

          if (status === 'correct') {
            wordEl.style.color = isDark ? '#5eeaa8' : '#065f46';
            wordEl.style.backgroundColor = isDark ? 'rgba(16,185,129,0.22)' : 'rgba(16,185,129,0.16)';
            wordEl.style.boxShadow = isDark
              ? 'inset 0 -1.5px 0 rgba(94,234,168,0.45)'
              : 'inset 0 -1.5px 0 rgba(16,185,129,0.38)';
          } else if (status === 'wrong') {
            wordEl.style.color = isDark ? '#fca5a5' : '#991b1b';
            wordEl.style.backgroundColor = isDark ? 'rgba(239,68,68,0.30)' : 'rgba(239,68,68,0.18)';
            wordEl.style.boxShadow = isDark
              ? 'inset 0 -2px 0 rgba(248,113,113,0.9)'
              : 'inset 0 -2px 0 rgba(220,38,38,0.85)';
          } else if (status === 'skipped') {
            wordEl.style.color = isDark ? '#fde047' : '#92400e';
            wordEl.style.backgroundColor = isDark ? 'rgba(234,179,8,0.22)' : 'rgba(234,179,8,0.20)';
          } else if (isPastMistake) {
            wordEl.style.backgroundColor = isDark ? 'rgba(239,68,68,0.22)' : 'rgba(239,68,68,0.14)';
            wordEl.style.textDecoration = 'underline wavy rgba(239,68,68,0.82)';
          } else if (isSimilar) {
            wordEl.style.backgroundColor = isDark ? 'rgba(96,165,250,0.20)' : 'rgba(59,130,246,0.12)';
          } else if (tajweedColors) {
            const rule = getWordTajweedRule(rawWordText);
            if (focusedTajweedRule) {
              // Spotlight mode from interactive Tajweed legend (Quran-Tajweed-Web)
              if (rule === focusedTajweedRule && palette[rule]) {
                wordEl.style.color = palette[rule];
                wordEl.style.backgroundColor = isDark
                  ? 'rgba(255,255,255,0.10)'
                  : 'rgba(15,23,42,0.06)';
              } else {
                wordEl.style.opacity = '0.28';
              }
            } else if (rule !== 'none' && palette[rule]) {
              wordEl.style.color = palette[rule];
            }
          }

          // Smooth active-word voice/audio cursor highlight
          if (isActiveCursor) {
            wordEl.style.backgroundColor = isDark
              ? 'rgba(85,230,165,0.28)'
              : 'rgba(38,196,133,0.24)';
            wordEl.style.boxShadow = isDark
              ? 'inset 0 -2px 0 #55e6a5'
              : 'inset 0 -2px 0 #0e623f';
          } else if (isSelected) {
            wordEl.style.boxShadow = 'inset 0 -2px 0 #55e6a5';
          }
        });
      });

      void getTajweedClassName;
    };

    decorate();
    const observer = new MutationObserver(() => {
      decorate();
    });
    observer.observe(host, { childList: true, subtree: true });

    const handleClick = (ev: MouseEvent) => {
      const target = (ev.target as HTMLElement | null)?.closest<HTMLElement>('.quran-madina-html-word');
      if (!target) return;
      const wordId = target.dataset.qmhWordId;
      if (!wordId) return;
      ev.stopPropagation();

      if (practiceMode === 'memorize' && hideMode !== 'none' && !revealedWordIds.has(wordId)) {
        onRevealWord(wordId);
      }
      const w = wordMap.get(wordId);
      if (w) {
        onSelectWord(w, alignmentByWordId.get(wordId));
      }
    };

    host.addEventListener('click', handleClick, true);
    return () => {
      observer.disconnect();
      host.removeEventListener('click', handleClick, true);
    };
  }, [
    activeWordId,
    alignmentByWordId,
    ayahGlobalByKey,
    focusedAyahNumber,
    focusedTajweedRule,
    hideMode,
    highlightSimilarPhrases,
    historicalMistakeIds,
    isDark,
    onRevealWord,
    onSelectWord,
    page,
    practiceMode,
    ready,
    revealedWordIds,
    selectedWordId,
    tajweedColors,
    wordMap,
  ]);

  if (failed) return null;

  const wrapperStyle: React.CSSProperties =
    !fitToContainer && natSize
      ? {
          height: `${Math.ceil(natSize.h * pageScale) + 8}px`,
        }
      : {};

  return (
    <div
      ref={containerRef}
      dir="ltr"
      className={`relative w-full overflow-hidden select-text ${
        fitToContainer ? 'h-full min-h-0 flex-1' : 'py-1'
      }`}
      style={wrapperStyle}
    >
      {!ready ? (
        <div className="w-full h-full min-h-[240px] flex flex-col items-center justify-center gap-3">
          <div className="w-7 h-7 rounded-full border-2 border-[#55e6a5]/30 border-t-[#26c485] animate-spin" />
        </div>
      ) : (
        <div
          dir="rtl"
          className={`absolute left-1/2 top-1/2 w-max max-w-none flex items-center justify-center transition-opacity duration-100 ${
            measuredPage === page ? 'opacity-100' : 'opacity-0'
          }`}
          style={
            {
              width: 'max-content',
              maxWidth: 'none',
              color: 'var(--rt-text)',
              '--qmh-background': 'transparent',
              '--qmh-header': 'var(--rt-text)',
              '--qmh-highlight': isDark ? 'rgba(85,230,165,0.2)' : 'rgba(255,243,176,0.9)',
              '--qmh-error': isDark ? 'rgba(239,68,68,0.28)' : 'rgba(245,198,203,0.9)',
              '--qmh-highlight-text': 'var(--rt-text)',
              '--qmh-error-text': isDark ? '#fecaca' : '#7f1d1d',
              fontSize: `${BASE_QMH_FONT}px`,
              transform: `translate(calc(-50% + ${offset.x.toFixed(1)}px), calc(-50% + ${offset.y.toFixed(1)}px)) scale(${pageScale})`,
              transformOrigin: 'center center',
            } as React.CSSProperties
          }
        >
          {/* @ts-expect-error Custom element registered by bundled quran-madina-html */}
          <quran-madina-html
            ref={tagRef}
            key={`qmh-p-${madinaLayout}-${page}`}
            page={String(page)}
            headless="true"
            actions="none"
            style={{
              display: 'inline-block',
              width: 'max-content',
              maxWidth: 'none',
              overflow: 'visible',
              fontSize: `${BASE_QMH_FONT}px`,
              backgroundColor: 'transparent',
              color: 'var(--rt-text)',
            }}
          />
        </div>
      )}
    </div>
  );
}
