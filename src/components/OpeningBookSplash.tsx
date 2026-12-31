import { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import type { Language } from '../types';

interface OpeningBookSplashProps {
  onDone: () => void;
  title?: string;
  previewMode?: boolean;
  language?: Language;
}

type SplashStage = 'closed' | 'opening' | 'open' | 'fading';

const GOLDEN_MOTES = [
  { left: '42%', top: '54%', delay: '0.35s', dur: '3.2s', size: 3 },
  { left: '48%', top: '50%', delay: '0.6s', dur: '3.8s', size: 4 },
  { left: '53%', top: '52%', delay: '0.85s', dur: '3.4s', size: 2.5 },
  { left: '46%', top: '48%', delay: '1.1s', dur: '4.1s', size: 3 },
  { left: '57%', top: '55%', delay: '1.35s', dur: '3.6s', size: 3.5 },
  { left: '50%', top: '56%', delay: '1.6s', dur: '3.9s', size: 2.5 },
  { left: '39%', top: '52%', delay: '1.85s', dur: '3.5s', size: 2 },
  { left: '61%', top: '51%', delay: '2.05s', dur: '4.0s', size: 2.5 },
];

/**
 * Luxury 3D opening Quran book splash animation.
 * Pure leather-bound emerald-and-gold Mushaf (no app logo on cover or inside):
 * embossed gold filigree cover swings open in 3D, parchment pages fan open,
 * and clean illuminated inner spreads appear with subtle rising golden light.
 */
export function OpeningBookSplash({
  onDone,
  title = "Kur'an'ım",
  previewMode = false,
  language = 'tr',
}: OpeningBookSplashProps) {
  const [stage, setStage] = useState<SplashStage>('closed');
  const [playCount, setPlayCount] = useState<number>(0);

  useEffect(() => {
    setStage('closed');
    const prefersReduced =
      !previewMode &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const t = window.setTimeout(onDone, 360);
      return () => window.clearTimeout(t);
    }

    const t1 = window.setTimeout(() => setStage('opening'), 360);
    const t2 = window.setTimeout(() => setStage('open'), 1280);

    if (previewMode) {
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }

    const t3 = window.setTimeout(() => setStage('fading'), 2650);
    const t4 = window.setTimeout(onDone, 3200);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [onDone, playCount, previewMode]);

  const isOpeningOrOpen = stage === 'opening' || stage === 'open' || stage === 'fading';
  const isFullyOpen = stage === 'open' || stage === 'fading';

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
      onClick={previewMode ? undefined : onDone}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_center,#063322_0%,#021a11_55%,#010c08_100%)] text-[#f4e5c0] transition-opacity duration-500 select-none overflow-hidden ${
        previewMode ? 'cursor-default' : 'cursor-pointer'
      } ${stage === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
    >
      {/* Subtle rotating sacred 8-point geometric rosette watermark */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 400"
        className="splash-lattice pointer-events-none absolute w-[540px] h-[540px] sm:w-[660px] sm:h-[660px] opacity-[0.06]"
      >
        <g fill="none" stroke="#d4af37" strokeWidth="1.2">
          <rect x="85" y="85" width="230" height="230" />
          <rect x="85" y="85" width="230" height="230" transform="rotate(45 200 200)" />
          <circle cx="200" cy="200" r="158" />
          <circle cx="200" cy="200" r="118" strokeDasharray="4 8" />
          <rect x="128" y="128" width="144" height="144" transform="rotate(22.5 200 200)" />
          <rect x="128" y="128" width="144" height="144" transform="rotate(67.5 200 200)" />
        </g>
      </svg>

      {/* Soft ambient emerald-gold volumetric aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[480px] h-[480px] rounded-full bg-[radial-gradient(circle,rgba(85,230,165,0.2)_0%,rgba(212,175,55,0.12)_38%,rgba(1,12,8,0)_70%)] transition-all duration-[1200ms] ease-out"
        style={{
          transform: isFullyOpen ? 'scale(1.38)' : isOpeningOrOpen ? 'scale(1.12)' : 'scale(0.75)',
          opacity: isOpeningOrOpen ? 1 : 0.45,
        }}
      />

      {/* Rising golden light dust motes */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {isOpeningOrOpen &&
          GOLDEN_MOTES.map((m, i) => (
            <span
              key={i}
              className="splash-mote absolute rounded-full bg-[#ffe8a3] shadow-[0_0_8px_rgba(255,232,163,0.9)]"
              style={{
                left: m.left,
                top: m.top,
                width: `${m.size}px`,
                height: `${m.size}px`,
                animationDelay: m.delay,
                animationDuration: m.dur,
              }}
            />
          ))}
      </div>

      {/* 3D Manuscript Stage */}
      <div
        className="relative w-[290px] sm:w-[328px] h-[204px] sm:h-[220px] flex items-center justify-center"
        style={{ perspective: '1400px' }}
      >
        {/* Expanding floor shadow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 h-[22px] rounded-full bg-black/72 blur-lg transition-all duration-[1100ms] ease-out"
          style={{
            width: isOpeningOrOpen ? '292px' : '152px',
            opacity: isOpeningOrOpen ? 0.74 : 0.56,
          }}
        />

        {/* Hardcover dark-emerald backing boards & gilt page stack thickness */}
        <div
          aria-hidden="true"
          className="absolute w-[262px] sm:w-[284px] h-[180px] sm:h-[194px] rounded-[10px] bg-gradient-to-b from-[#0b4931] via-[#073322] to-[#042116] border border-[#cfa748]/70 shadow-[0_24px_50px_rgba(0,0,0,0.7)] transition-all duration-[950ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            transform: isOpeningOrOpen
              ? 'rotateX(12deg) scaleX(1)'
              : 'rotateX(6deg) scaleX(0.52)',
            opacity: isOpeningOrOpen ? 1 : 0.4,
          }}
        >
          {/* Gilt golden page stack edges */}
          <div className="absolute inset-y-[6px] left-[4px] w-[5px] rounded-l bg-gradient-to-r from-[#8f6c1e] via-[#f4d988] to-[#b8922c]" />
          <div className="absolute inset-y-[6px] right-[4px] w-[5px] rounded-r bg-gradient-to-l from-[#8f6c1e] via-[#f4d988] to-[#b8922c]" />
        </div>

        {/* Soft volumetric light ray rising from center spine */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1/2 left-1/2 -translate-x-1/2 w-[156px] h-[186px] bg-[radial-gradient(ellipse_at_bottom,rgba(255,236,173,0.4)_0%,rgba(85,230,165,0.14)_45%,transparent_75%)] transition-all duration-[1100ms]"
          style={{
            opacity: isFullyOpen ? 0.95 : isOpeningOrOpen ? 0.5 : 0,
            transform: isFullyOpen ? 'translateY(6px) scaleY(1.15)' : 'translateY(14px) scaleY(0.6)',
          }}
        />

        {/* 3D Open Spread Book Container */}
        <div
          className="relative w-[248px] sm:w-[268px] h-[168px] sm:h-[182px] transition-transform duration-[1100ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            transformStyle: 'preserve-3d',
            transform: isOpeningOrOpen ? 'rotateX(12deg) translateY(0px)' : 'rotateX(6deg) translateY(6px)',
          }}
        >
          {/* Right Illuminated Parchment Page */}
          <div
            className="absolute right-0 w-1/2 h-full rounded-r-[7px] border-y border-r border-[#d4af37]/60 bg-gradient-to-r from-[#e6d9ba] via-[#faf4e4] to-[#fffdf7] shadow-[inset_10px_0_18px_rgba(0,0,0,0.09)] p-2.5 origin-left transition-transform duration-[950ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              transform: isOpeningOrOpen ? 'rotateY(0deg)' : 'rotateY(-90deg)',
            }}
          >
            <div className="w-full h-full rounded-[5px] border border-[#b8922c]/60 p-[3px]">
              <div className="w-full h-full rounded-[3px] border border-[#0a4a2d]/22 flex flex-col items-center justify-center gap-2 px-2">
                <span className="font-quran text-[14px] sm:text-[15px] leading-snug text-[#063822] text-center">
                  بِسْمِ اللَّهِ الرَّحْمَٰنِ
                </span>
                <div className="flex items-center gap-1.5 w-full justify-center">
                  <span className="h-[1px] flex-1 bg-gradient-to-l from-[#b8922c]/65 to-transparent" />
                  <span className="w-1.5 h-1.5 rotate-45 bg-[#b8922c]/75" />
                  <span className="h-[1px] flex-1 bg-gradient-to-r from-[#b8922c]/65 to-transparent" />
                </div>
                <div className="space-y-1.5 w-full px-1">
                  <div className="h-[2px] rounded-full bg-[#0a4a2d]/25 w-full" />
                  <div className="h-[2px] rounded-full bg-[#0a4a2d]/20 w-5/6 mx-auto" />
                  <div className="h-[2px] rounded-full bg-[#0a4a2d]/25 w-full" />
                  <div className="h-[2px] rounded-full bg-[#0a4a2d]/18 w-3/4 mx-auto" />
                  <div className="h-[2px] rounded-full bg-[#0a4a2d]/22 w-11/12 mx-auto" />
                </div>
              </div>
            </div>
          </div>

          {/* Left Illuminated Parchment Page */}
          <div
            className="absolute left-0 w-1/2 h-full rounded-l-[7px] border-y border-l border-[#d4af37]/60 bg-gradient-to-l from-[#e6d9ba] via-[#faf4e4] to-[#fffdf7] shadow-[inset_-10px_0_18px_rgba(0,0,0,0.09)] p-2.5 origin-right transition-transform duration-[950ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              transform: isOpeningOrOpen ? 'rotateY(0deg)' : 'rotateY(90deg)',
            }}
          >
            <div className="w-full h-full rounded-[5px] border border-[#b8922c]/60 p-[3px]">
              <div className="w-full h-full rounded-[3px] border border-[#0a4a2d]/22 flex flex-col items-center justify-center gap-2 px-2">
                <span className="font-quran text-[14px] sm:text-[15px] leading-snug text-[#063822] text-center">
                  الْقُرْآنُ الْكَرِيمُ
                </span>
                <div className="flex items-center gap-1.5 w-full justify-center">
                  <span className="h-[1px] flex-1 bg-gradient-to-l from-[#b8922c]/65 to-transparent" />
                  <span className="w-1.5 h-1.5 rotate-45 bg-[#b8922c]/75" />
                  <span className="h-[1px] flex-1 bg-gradient-to-r from-[#b8922c]/65 to-transparent" />
                </div>
                <div className="space-y-1.5 w-full px-1">
                  <div className="h-[2px] rounded-full bg-[#0a4a2d]/25 w-full" />
                  <div className="h-[2px] rounded-full bg-[#0a4a2d]/18 w-4/5 mx-auto" />
                  <div className="h-[2px] rounded-full bg-[#0a4a2d]/25 w-11/12 mx-auto" />
                  <div className="h-[2px] rounded-full bg-[#0a4a2d]/20 w-2/3 mx-auto" />
                  <div className="h-[2px] rounded-full bg-[#0a4a2d]/22 w-full" />
                </div>
              </div>
            </div>
          </div>

          {/* Fluttering silk parchment leaf 1 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 w-1/2 h-full rounded-r-[6px] bg-gradient-to-r from-[#e5d8b8]/95 to-[#fffdf6]/95 border-y border-r border-[#d4af37]/35 origin-left transition-all duration-[880ms] delay-[180ms] ease-[cubic-bezier(0.32,0.72,0.28,1)]"
            style={{
              transform: isOpeningOrOpen ? 'rotateY(-180deg)' : 'rotateY(0deg)',
              opacity: isFullyOpen ? 0 : 0.9,
              backfaceVisibility: 'hidden',
            }}
          />

          {/* Fluttering silk parchment leaf 2 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 w-1/2 h-full rounded-r-[6px] bg-gradient-to-r from-[#ebe0c4]/90 to-[#fffefa]/90 border-y border-r border-[#d4af37]/30 origin-left transition-all duration-[920ms] delay-[300ms] ease-[cubic-bezier(0.32,0.72,0.28,1)]"
            style={{
              transform: isOpeningOrOpen ? 'rotateY(-180deg)' : 'rotateY(0deg)',
              opacity: isFullyOpen ? 0 : 0.8,
              backfaceVisibility: 'hidden',
            }}
          />

          {/* Golden center spine crease */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-[2px] left-1/2 -translate-x-1/2 w-[3px] rounded-full bg-gradient-to-b from-[#b8922c]/45 via-[#ffe7a3] to-[#b8922c]/45 z-20 transition-opacity duration-700"
            style={{
              opacity: isOpeningOrOpen ? 1 : 0.35,
              boxShadow: isFullyOpen ? '0 0 12px rgba(255,231,163,0.65)' : 'none',
            }}
          />

          {/* Classic Ornate Leather-Bound Quran Cover (NO logo image — pure embossed Mushaf) */}
          <div
            className="absolute left-1/2 -translate-x-1/2 w-[126px] sm:w-[136px] h-full rounded-l-[5px] rounded-r-[11px] bg-gradient-to-br from-[#0e5a3d] via-[#073a26] to-[#042317] border border-[#e5c158]/85 shadow-[0_22px_48px_rgba(0,0,0,0.76),inset_0_0_24px_rgba(0,0,0,0.45)] overflow-hidden z-30 transition-all duration-[1080ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              transformOrigin: 'left center',
              transform: isOpeningOrOpen
                ? 'translateX(-64px) rotateY(-168deg) scale(0.96)'
                : 'translateX(0px) rotateY(0deg) scale(1.06)',
              opacity: isOpeningOrOpen ? 0.05 : 1,
              backfaceVisibility: 'hidden',
            }}
          >
            {/* Ribbed gold-tooled spine band on left edge */}
            <div
              aria-hidden="true"
              className="absolute inset-y-0 left-0 w-[12px] bg-gradient-to-r from-[#021910] via-[#0b4931] to-[#042518] border-r border-[#d4af37]/50 flex flex-col justify-evenly py-3"
            >
              <span className="w-full h-[2px] bg-[#d4af37]/65" />
              <span className="w-full h-[2px] bg-[#d4af37]/65" />
              <span className="w-full h-[2px] bg-[#d4af37]/65" />
              <span className="w-full h-[2px] bg-[#d4af37]/65" />
            </div>

            {/* Ornate gilded double-frame border & corner flourishes */}
            <div className="absolute inset-y-[9px] left-[17px] right-[9px] rounded-[5px] border border-[#e5c158]/75 p-[3px] flex flex-col items-center justify-center">
              <div className="relative w-full h-full rounded-[3px] border border-[#d4af37]/45 flex flex-col items-center justify-center">
                {/* Tiny corner diamonds (köşebent motif) */}
                <span className="absolute top-1 left-1 w-1.5 h-1.5 rotate-45 bg-[#e5c158]/75" />
                <span className="absolute top-1 right-1 w-1.5 h-1.5 rotate-45 bg-[#e5c158]/75" />
                <span className="absolute bottom-1 left-1 w-1.5 h-1.5 rotate-45 bg-[#e5c158]/75" />
                <span className="absolute bottom-1 right-1 w-1.5 h-1.5 rotate-45 bg-[#e5c158]/75" />

                {/* Classic central Şemse medallion with Quran calligraphy */}
                <div className="relative flex flex-col items-center justify-center w-[76px] h-[98px]">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 100 130"
                    className="absolute inset-0 w-full h-full drop-shadow-[0_1px_6px_rgba(229,193,88,0.35)]"
                  >
                    <path
                      d="M50 4 L62 20 L82 28 L88 65 L82 102 L62 110 L50 126 L38 110 L18 102 L12 65 L18 28 L38 20 Z"
                      fill="#052a1b"
                      fillOpacity="0.65"
                      stroke="#e5c158"
                      strokeWidth="1.8"
                    />
                    <path
                      d="M50 13 L59 26 L75 33 L80 65 L75 97 L59 104 L50 117 L41 104 L25 97 L20 65 L25 33 L41 26 Z"
                      fill="none"
                      stroke="#e5c158"
                      strokeWidth="0.9"
                      strokeOpacity="0.7"
                    />
                  </svg>
                  <span
                    dir="rtl"
                    className="relative z-10 font-quran text-[17px] leading-[1.2] text-[#f7e2a0] text-center drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]"
                  >
                    الْقُرْآنُ
                    <br />
                    الْكَرِيمُ
                  </span>
                </div>
              </div>
            </div>

            {/* Metallic specular sheen sweeping across closed cover */}
            <div
              aria-hidden="true"
              className="splash-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent"
            />
          </div>
        </div>
      </div>

      {/* Illuminated Typography Title */}
      <div
        className="mt-7 flex flex-col items-center text-center transition-all duration-[850ms] delay-[260ms] ease-out"
        style={{
          opacity: isOpeningOrOpen ? 1 : 0.72,
          transform: isOpeningOrOpen ? 'translateY(0)' : 'translateY(10px)',
        }}
      >
        <div className="splash-gold-text font-quran text-[34px] sm:text-[38px] leading-tight tracking-normal">
          الْقُرْآنُ الْكَرِيمُ
        </div>

        {/* Ornamental gold divider expanding outward */}
        <div
          aria-hidden="true"
          className="mt-1.5 flex items-center gap-2 transition-all duration-[900ms] delay-[350ms]"
          style={{
            width: isFullyOpen ? '176px' : '90px',
            opacity: isOpeningOrOpen ? 1 : 0.3,
          }}
        >
          <span className="h-[1px] flex-1 bg-gradient-to-l from-[#e5c158] to-transparent" />
          <span className="w-1.5 h-1.5 rotate-45 bg-[#55e6a5] shadow-[0_0_8px_rgba(85,230,165,0.8)]" />
          <span className="h-[1px] flex-1 bg-gradient-to-r from-[#e5c158] to-transparent" />
        </div>

        <div className="mt-2 text-[12px] font-semibold tracking-[0.26em] uppercase text-[#55e6a5]/95">
          {title}
        </div>
      </div>

      {/* Replay & continue controls when watching in preview mode */}
      {previewMode && (
        <div className="mt-8 flex items-center gap-3 z-50">
          <button
            type="button"
            onClick={() => setPlayCount((n) => n + 1)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#55e6a5]/45 bg-[#073320]/90 hover:bg-[#0b472d] px-4 py-2.5 text-sm font-semibold text-[#55e6a5] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            {replayLabel}
          </button>
          <button
            type="button"
            onClick={onDone}
            className="inline-flex items-center gap-2 rounded-xl bg-[#55e6a5] hover:bg-[#6ef0b6] px-4 py-2.5 text-sm font-semibold text-[#02190f] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
            {closeLabel}
          </button>
        </div>
      )}
    </div>
  );
}
