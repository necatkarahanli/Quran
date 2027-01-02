import { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import type { Language } from '../types';

interface OpeningBookSplashProps {
  onDone: () => void;
  title?: string;
  previewMode?: boolean;
  language?: Language;
}

/**
 * Refined, modern architectural intro animation.
 * Minimal obsidian-emerald canvas, fine-line geometric Rub el Hizb emblem drawn
 * via SVG stroke animation, soft focus-in Arabic calligraphy, expanding hairline,
 * and crisp wordmark reveal. Fast (~2s), serene, and tap-to-skip.
 */
export function OpeningBookSplash({
  onDone,
  title = 'Quranim',
  previewMode = false,
  language = 'tr',
}: OpeningBookSplashProps) {
  const [exiting, setExiting] = useState(false);
  const [playKey, setPlayKey] = useState(0);

  useEffect(() => {
    setExiting(false);

    const prefersReduced =
      !previewMode &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const t = window.setTimeout(onDone, 280);
      return () => window.clearTimeout(t);
    }

    if (previewMode) return;

    const fadeTimer = window.setTimeout(() => setExiting(true), 1750);
    const doneTimer = window.setTimeout(onDone, 2220);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onDone, playKey, previewMode]);

  const handleDismiss = () => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(onDone, 320);
  };

  const replayLabel =
    language === 'ug'
      ? 'قايتا كۆرۈش'
      : language === 'ar'
        ? 'إعادة العرض'
        : language === 'en'
          ? 'Replay'
          : 'Tekrar İzle';
  const closeLabel =
    language === 'ug'
      ? 'داۋاملاشتۇرۇش'
      : language === 'ar'
        ? 'متابعة'
        : language === 'en'
          ? 'Continue'
          : 'Devam Et';

  return (
    <div
      role="presentation"
      onClick={previewMode ? undefined : handleDismiss}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#06130e] text-[#f5f2e9] select-none overflow-hidden transition-all duration-[460ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        previewMode ? 'cursor-default' : 'cursor-pointer'
      } ${exiting ? 'opacity-0 scale-[1.03] pointer-events-none' : 'opacity-100 scale-100'}`}
    >
      {/* Subtle layered obsidian-emerald atmospheric wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(20,104,72,0.36)_0%,rgba(7,27,20,0.92)_48%,#040c09_100%)]"
      />

      {/* Quiet breathing halo behind emblem */}
      <div
        aria-hidden="true"
        className="splash-halo pointer-events-none absolute w-[360px] h-[360px] sm:w-[440px] sm:h-[440px] rounded-full bg-[radial-gradient(circle,rgba(85,230,165,0.16)_0%,rgba(218,186,108,0.06)_45%,transparent_72%)]"
      />

      {/* Minimal center lockup */}
      <div key={playKey} className="relative z-10 flex flex-col items-center px-6">
        {/* Fine-line 8-point sacred geometric emblem (Rub el Hizb) */}
        <div className="relative w-24 h-24 sm:w-[108px] sm:h-[108px] flex items-center justify-center mb-7">
          <svg
            aria-hidden="true"
            viewBox="0 0 120 120"
            className="w-full h-full overflow-visible"
            fill="none"
          >
            {/* Outer crisp circle halo */}
            <circle
              cx="60"
              cy="60"
              r="53"
              stroke="rgba(229, 200, 128, 0.22)"
              strokeWidth="0.75"
              className="splash-stroke-draw"
            />
            {/* Interlocking square 1 */}
            <rect
              x="29"
              y="29"
              width="62"
              height="62"
              rx="2.5"
              stroke="#e5c880"
              strokeWidth="1.25"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="splash-stroke-draw"
            />
            {/* Interlocking square 2 (45°) */}
            <rect
              x="29"
              y="29"
              width="62"
              height="62"
              rx="2.5"
              transform="rotate(45 60 60)"
              stroke="rgba(85, 230, 165, 0.85)"
              strokeWidth="1.15"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="splash-stroke-draw-delay"
            />
            {/* Inner medallion ring */}
            <circle
              cx="60"
              cy="60"
              r="18"
              stroke="rgba(245, 242, 233, 0.35)"
              strokeWidth="0.9"
              className="splash-stroke-draw-delay"
            />
          </svg>

          {/* Subtle luminous center diamond */}
          <span
            aria-hidden="true"
            className="splash-calligraphy-in absolute w-2.5 h-2.5 rotate-45 bg-[#55e6a5] shadow-[0_0_16px_rgba(85,230,165,0.75)]"
          />
        </div>

        {/* Crisp Arabic calligraphy reveal */}
        <div
          dir="rtl"
          className="splash-calligraphy-in font-quran text-[36px] sm:text-[44px] leading-[1.3] text-[#f5efe0] tracking-normal text-center"
        >
          الْقُرْآنُ الْكَرِيمُ
        </div>

        {/* Razor-thin symmetrical gold hairline */}
        <div
          aria-hidden="true"
          className="splash-divider-in mt-3.5 mb-3 w-36 sm:w-44 h-px bg-gradient-to-r from-transparent via-[#e5c880]/75 to-transparent"
        />

        {/* Minimal tracked modern wordmark */}
        <div className="splash-wordmark-in text-[12px] sm:text-[13px] font-medium tracking-[0.34em] uppercase text-[#a8e8cb]/90">
          {title}
        </div>
      </div>

      {/* Subtle bottom cue in normal launch mode */}
      {!previewMode && (
        <div className="splash-wordmark-in absolute bottom-9 inset-x-0 flex justify-center pointer-events-none">
          <span className="h-[2px] w-10 rounded-full bg-white/15 overflow-hidden">
            <span className="block h-full w-full bg-[#55e6a5]/70 origin-left animate-[splash-line-expand_1.65s_ease-out_forwards]" />
          </span>
        </div>
      )}

      {/* Replay & continue controls when viewed in preview mode */}
      {previewMode && (
        <div className="relative z-10 mt-10 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setPlayKey((n) => n + 1)}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] px-4 py-2 text-xs font-semibold text-[#f5f2e9] transition-colors cursor-pointer backdrop-blur-sm"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {replayLabel}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="inline-flex items-center gap-2 rounded-full bg-[#55e6a5] hover:bg-[#6ef0b6] px-5 py-2 text-xs font-semibold text-[#051810] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            {closeLabel}
          </button>
        </div>
      )}
    </div>
  );
}
