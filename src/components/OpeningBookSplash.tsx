import { useEffect, useState } from 'react';
import masterIcon from '../assets/images/kuranim_master_icon_1798625018637.jpg';

interface OpeningBookSplashProps {
  onDone: () => void;
  title?: string;
}

/**
 * Animated opening Quran book splash screen on app launch.
 * Features the emerald-and-gold master emblem and smooth 3D opening pages
 * before fading seamlessly into the app. Tap anywhere to skip immediately.
 */
export function OpeningBookSplash({ onDone, title = "Kur'an'ım" }: OpeningBookSplashProps) {
  const [stage, setStage] = useState<'closed' | 'opening' | 'fading'>('closed');

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const t = window.setTimeout(onDone, 350);
      return () => window.clearTimeout(t);
    }

    const t1 = window.setTimeout(() => setStage('opening'), 220);
    const t2 = window.setTimeout(() => setStage('fading'), 1750);
    const t3 = window.setTimeout(onDone, 2220);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [onDone]);

  const isOpen = stage === 'opening' || stage === 'fading';

  return (
    <div
      role="presentation"
      onClick={onDone}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#02190f] text-[#f4e5c0] transition-opacity duration-500 select-none cursor-pointer overflow-hidden ${
        stage === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle radial emerald aura behind the book */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[420px] h-[420px] rounded-full bg-[radial-gradient(circle,rgba(85,230,165,0.22)_0%,rgba(2,25,15,0)_70%)] transition-transform duration-1000"
        style={{ transform: isOpen ? 'scale(1.35)' : 'scale(0.85)' }}
      />

      {/* 3D Opening Mushaf Book */}
      <div
        className="relative w-[220px] h-[160px] flex items-center justify-center"
        style={{ perspective: '1000px' }}
      >
        {/* Spine glow */}
        <div
          aria-hidden="true"
          className="absolute inset-y-2 left-1/2 -translate-x-1/2 w-[3px] rounded-full bg-gradient-to-b from-[#d4af37]/30 via-[#55e6a5]/80 to-[#d4af37]/30 z-30 transition-opacity duration-700"
          style={{ opacity: isOpen ? 1 : 0.4 }}
        />

        {/* Right inner glowing parchment page */}
        <div
          className="absolute right-1/2 w-[104px] h-[144px] rounded-l-[10px] border border-[#d4af37]/45 bg-gradient-to-l from-[#fffdf4] to-[#f4ead1] shadow-inner flex flex-col items-center justify-center p-2 origin-right transition-transform duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            transform: isOpen ? 'rotateY(0deg)' : 'rotateY(90deg)',
          }}
        >
          <div className="w-full h-full rounded-[6px] border border-[#b8922c]/40 flex flex-col items-center justify-center gap-1.5 px-1.5">
            <span className="font-quran text-[15px] leading-tight text-[#063822]">بِسْمِ اللَّهِ</span>
            <div className="w-10 h-[1px] bg-[#b8922c]/45" />
            <div className="space-y-1 w-full px-2">
              <div className="h-[2px] rounded bg-[#0a4a2d]/25 w-full" />
              <div className="h-[2px] rounded bg-[#0a4a2d]/20 w-4/5 mx-auto" />
              <div className="h-[2px] rounded bg-[#0a4a2d]/25 w-full" />
              <div className="h-[2px] rounded bg-[#0a4a2d]/20 w-3/4 mx-auto" />
            </div>
          </div>
        </div>

        {/* Left inner glowing parchment page */}
        <div
          className="absolute left-1/2 w-[104px] h-[144px] rounded-r-[10px] border border-[#d4af37]/45 bg-gradient-to-r from-[#fffdf4] to-[#f4ead1] shadow-inner flex flex-col items-center justify-center p-2 origin-left transition-transform duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            transform: isOpen ? 'rotateY(0deg)' : 'rotateY(-90deg)',
          }}
        >
          <div className="w-full h-full rounded-[6px] border border-[#b8922c]/40 flex flex-col items-center justify-center gap-1.5 px-1.5">
            <span className="font-quran text-[15px] leading-tight text-[#063822]">الْقُرْآنُ</span>
            <div className="w-10 h-[1px] bg-[#b8922c]/45" />
            <div className="space-y-1 w-full px-2">
              <div className="h-[2px] rounded bg-[#0a4a2d]/25 w-full" />
              <div className="h-[2px] rounded bg-[#0a4a2d]/20 w-5/6 mx-auto" />
              <div className="h-[2px] rounded bg-[#0a4a2d]/25 w-full" />
              <div className="h-[2px] rounded bg-[#0a4a2d]/20 w-2/3 mx-auto" />
            </div>
          </div>
        </div>

        {/* Front animated emerald-and-gold cover flipping open */}
        <div
          className="absolute z-40 w-[112px] h-[152px] rounded-[14px] border border-[#d4af37]/75 shadow-[0_18px_40px_rgba(0,0,0,0.65)] overflow-hidden transition-all duration-[1150ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            transform: isOpen
              ? 'translateX(-58px) rotateY(-145deg) scale(0.95)'
              : 'translateX(0px) rotateY(0deg) scale(1.04)',
            opacity: isOpen ? 0.15 : 1,
            transformOrigin: 'left center',
            backfaceVisibility: 'hidden',
          }}
        >
          <img
            src={masterIcon}
            alt={title}
            className="w-full h-full object-cover"
          />
        </div>

        {/* Subtle golden-emerald emblem floating above open pages */}
        <div
          className="relative z-20 w-[64px] h-[64px] rounded-2xl overflow-hidden border border-[#d4af37]/70 shadow-[0_8px_28px_rgba(85,230,165,0.3)] transition-all duration-700 delay-300"
          style={{
            opacity: isOpen ? 1 : 0,
            transform: isOpen ? 'translateY(-10px) scale(1)' : 'translateY(8px) scale(0.75)',
          }}
        >
          <img
            src={masterIcon}
            alt={title}
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      {/* App Title */}
      <div
        className="mt-5 text-center transition-all duration-700 delay-200"
        style={{
          opacity: isOpen ? 1 : 0.8,
          transform: isOpen ? 'translateY(0)' : 'translateY(6px)',
        }}
      >
        <div className="font-quran text-3xl text-[#f4e5c0] tracking-normal leading-tight">
          الْقُرْآنُ الْكَرِيمُ
        </div>
        <div className="mt-1 text-xs font-semibold tracking-[0.22em] uppercase text-[#55e6a5]">
          {title}
        </div>
      </div>
    </div>
  );
}
