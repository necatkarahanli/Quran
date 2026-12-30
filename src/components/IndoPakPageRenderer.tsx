import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, X } from 'lucide-react';
import type { RecitationResult } from '../types';
import type { Translations } from '../i18n/translations';

interface IndoPakPageRendererProps {
  t: Translations;
  page: number; // 1..610
  variant: 'original' | 'standardized';
  isDark?: boolean;
  fitToContainer?: boolean;
  result?: RecitationResult | null;
}

const JSDELIVR_BASE =
  'https://cdn.jsdelivr.net/gh/1uc1d23/IndoPak-15-Line-Naskh-Mushaf-Page-Images@main';
const RAW_GH_BASE =
  'https://raw.githubusercontent.com/1uc1d23/IndoPak-15-Line-Naskh-Mushaf-Page-Images/main';

function buildCandidateUrls(page: number, variant: 'original' | 'standardized'): string[] {
  const clamped = Math.max(1, Math.min(610, Math.floor(page)));
  const rel =
    variant === 'standardized'
      ? `standardized_pages/${clamped}.png`
      : `original_pages/${clamped + 5}.jpg`;
  return [
    `/api/mushaf/indopak/${variant}/${clamped}`,
    `${JSDELIVR_BASE}/${rel}`,
    `${RAW_GH_BASE}/${rel}`,
  ];
}

export function IndoPakPageRenderer({
  t,
  page,
  variant,
  isDark = false,
  fitToContainer = true,
  result,
}: IndoPakPageRendererProps) {
  const clampedPage = Math.max(1, Math.min(610, Math.floor(page)));
  const urls = useMemo(() => buildCandidateUrls(clampedPage, variant), [clampedPage, variant]);

  const [sourceIndex, setSourceIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    setSourceIndex(0);
    setLoaded(false);
    setFailed(false);
  }, [clampedPage, variant, retryNonce]);

  // Preload adjacent pages for smooth horizontal swipe turning
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const neighbors = [clampedPage - 1, clampedPage + 1].filter((p) => p >= 1 && p <= 610);
    const timers = neighbors.map((pg, idx) =>
      window.setTimeout(() => {
        const img = new Image();
        img.src = buildCandidateUrls(pg, variant)[0];
      }, 280 + idx * 140),
    );
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [clampedPage, variant]);

  const activeSrc = urls[sourceIndex];

  const handleError = () => {
    if (sourceIndex < urls.length - 1) {
      setSourceIndex((prev) => prev + 1);
    } else {
      setFailed(true);
      setLoaded(false);
    }
  };

  // Show a compact floating strip of recent live alignments during recitation on scanned pages
  const recentAlignments = useMemo(() => {
    if (!result || result.alignments.length === 0) return [];
    return result.alignments.slice(-7);
  }, [result]);

  if (failed) {
    return (
      <div className="w-full flex-1 min-h-[260px] flex flex-col items-center justify-center text-center gap-3 p-6">
        <AlertCircle className="w-8 h-8 text-[#ef4444]" />
        <p className="text-xs sm:text-sm text-[#52525b] dark:text-[#a1a1aa] max-w-sm">
          {t.errors.pageLoadFailed}
        </p>
        <button
          type="button"
          onClick={() => setRetryNonce((n) => n + 1)}
          className="px-4 py-2 rounded-full bg-[#55e6a5] text-[#092117] text-xs font-semibold hover:bg-[#45d896] cursor-pointer"
        >
          {t.actions.retry}
        </button>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full flex items-center justify-center select-none ${
        fitToContainer ? 'flex-1 min-h-0 h-full overflow-hidden' : 'min-h-[420px] py-2'
      }`}
    >
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-7 h-7 rounded-full border-2 border-[#55e6a5]/30 border-t-[#26c485] animate-spin" />
        </div>
      )}

      <img
        key={`${variant}-${clampedPage}-${sourceIndex}-${retryNonce}`}
        src={activeSrc}
        alt={`IndoPak 15-Line Mushaf ${t.labels.page} ${clampedPage}`}
        draggable={false}
        onLoad={() => setLoaded(true)}
        onError={handleError}
        className={`max-w-full max-h-full w-auto h-auto object-contain transition-opacity duration-200 ${
          loaded ? 'opacity-100' : 'opacity-0'
        } ${
          variant === 'standardized'
            ? isDark
              ? 'invert brightness-95 contrast-105'
              : 'mix-blend-multiply'
            : isDark
              ? 'brightness-[0.86] contrast-[1.04] rounded-md'
              : 'rounded-md'
        }`}
      />

      {/* Discreet live recitation tracker overlay while reciting on scanned IndoPak pages */}
      {recentAlignments.length > 0 && (
        <div
          dir="rtl"
          className="pointer-events-none absolute bottom-1.5 inset-x-2 flex justify-center"
        >
          <div className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-xl bg-white/90 dark:bg-[#181818]/90 backdrop-blur-md border border-black/10 dark:border-white/15 px-3 py-1 shadow-sm max-w-full">
            {recentAlignments.map((al, i) => {
              const cls =
                al.status === 'correct'
                  ? 'text-[#065f46] dark:text-[#5eeaa8]'
                  : al.status === 'wrong'
                    ? 'text-[#b91c1c] dark:text-[#fca5a5] underline decoration-[#ef4444] decoration-2 underline-offset-4'
                    : 'text-[#92400e] dark:text-[#fde047]';
              return (
                <span
                  key={`${al.expectedWordId ?? i}-${i}`}
                  className={`font-quran text-lg leading-none inline-flex items-center gap-0.5 ${cls}`}
                >
                  {al.status === 'wrong' && <X className="w-3 h-3 shrink-0" />}
                  {al.status === 'correct' && i === recentAlignments.length - 1 && (
                    <Check className="w-3 h-3 shrink-0" />
                  )}
                  {al.expectedText || al.spokenText}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
