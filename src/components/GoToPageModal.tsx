import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  MicOff,
  WifiOff,
  X,
} from 'lucide-react';
import { getJuzForPage } from '../data/quranIndex';
import type { Language } from '../types';

interface DownloadProgressState {
  active: boolean;
  label: string;
  current: number;
  total: number;
}

interface GoToPageModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  currentPage: number;
  maxPage: number;
  onGoToPage: (page: number) => void;
  isOnline: boolean;
  pageAyahCount: number;
  pageAudioCachedCount: number;
  downloadProgress: DownloadProgressState;
  onDownloadCurrentPage: () => void;
  onDownloadCurrentJuz: () => void;
  onCancelDownload: () => void;
  onOpenOfflineSettings: () => void;
}

export function GoToPageModal({
  open,
  onClose,
  language,
  currentPage,
  maxPage,
  onGoToPage,
  isOnline,
  pageAyahCount,
  pageAudioCachedCount,
  downloadProgress,
  onDownloadCurrentPage,
  onDownloadCurrentJuz,
  onCancelDownload,
  onOpenOfflineSettings,
}: GoToPageModalProps) {
  const [value, setValue] = useState<string>(String(currentPage));
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setValue(String(currentPage));
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, currentPage]);

  const parsedPage = useMemo(() => {
    const n = parseInt(value.trim(), 10);
    if (Number.isNaN(n)) return null;
    return Math.max(1, Math.min(maxPage, n));
  }, [maxPage, value]);

  const previewJuz = useMemo(() => {
    const pg = Math.min(604, parsedPage ?? currentPage);
    return getJuzForPage(pg);
  }, [currentPage, parsedPage]);

  if (!open) return null;

  const isAudioReady = pageAyahCount > 0 && pageAudioCachedCount >= pageAyahCount;
  const pct =
    downloadProgress.total > 0
      ? Math.round((downloadProgress.current / downloadProgress.total) * 100)
      : 0;

  const pick = (tr: string, ug: string, ar: string, en: string) =>
    language === 'ug' ? ug : language === 'ar' ? ar : language === 'en' ? en : tr;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedPage === null) return;
    onGoToPage(parsedPage);
    onClose();
  };

  const stepValue = (delta: number) => {
    const base = parsedPage ?? currentPage;
    const next = Math.max(1, Math.min(maxPage, base + delta));
    setValue(String(next));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={pick('Sayfaya Git', 'بەتكە يۆتكىلىش', 'الانتقال إلى صفحة', 'Go to Page')}
    >
      <div
        dir={language === 'ug' || language === 'ar' ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[360px] rounded-[22px] bg-white dark:bg-[#1a1a1c] border border-black/10 dark:border-white/10 shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-3 flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.08]">
          <div>
            <h2 className="text-[15px] font-semibold text-[#111111] dark:text-[#f5f5f5]">
              {pick('Sayfaya Git', 'بەتكە يۆتكىلىش', 'الانتقال إلى صفحة', 'Go to Page')}
            </h2>
            <p className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa] tabular-nums">
              {pick(
                `1 – ${maxPage} arası sayfa numarası girin`,
                `1 – ${maxPage} ئارىسىدىكى بەت نومۇرىنى كىرگۈزۈڭ`,
                `أدخل رقم صفحة بين 1 و ${maxPage}`,
                `Enter a page number between 1 and ${maxPage}`,
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={pick('Kapat', 'تاقاش', 'إغلاق', 'Close')}
            className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#52525b] dark:text-[#a1a1aa] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepValue(-1)}
              aria-label="-1"
              className="w-10 h-11 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.03] dark:bg-white/[0.05] inline-flex items-center justify-center text-[#27272a] dark:text-[#e4e4e7] hover:bg-black/[0.07] dark:hover:bg-white/[0.1] cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              ref={inputRef}
              type="number"
              inputMode="numeric"
              min={1}
              max={maxPage}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={`1-${maxPage}`}
              className="flex-1 h-11 rounded-xl border border-[#26c485]/45 bg-[#f7faf8] dark:bg-[#111915] px-3 text-center text-[20px] font-bold tabular-nums text-[#0d4e38] dark:text-[#55e6a5] focus:outline-none focus:ring-2 focus:ring-[#26c485]/50"
            />
            <button
              type="button"
              onClick={() => stepValue(1)}
              aria-label="+1"
              className="w-10 h-11 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.03] dark:bg-white/[0.05] inline-flex items-center justify-center text-[#27272a] dark:text-[#e4e4e7] hover:bg-black/[0.07] dark:hover:bg-white/[0.1] cursor-pointer shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div dir="ltr" className="grid grid-cols-4 gap-1.5 text-[11px] font-semibold">
            {[
              { label: '1', action: () => setValue('1') },
              { label: '-10', action: () => stepValue(-10) },
              { label: '+10', action: () => stepValue(10) },
              { label: String(maxPage), action: () => setValue(String(maxPage)) },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={chip.action}
                className="h-8 rounded-lg bg-black/[0.045] dark:bg-white/[0.07] text-[#3f3f46] dark:text-[#d4d4d8] hover:bg-black/[0.09] dark:hover:bg-white/[0.12] tabular-nums cursor-pointer"
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between text-[11.5px] text-[#6b7280] dark:text-[#a1a1aa] px-0.5 tabular-nums">
            <span>
              {pick(
                `${previewJuz.number}. Cüz · Sayfa ${previewJuz.startPage}–${previewJuz.endPage}`,
                `${previewJuz.number}. پارە · بەت ${previewJuz.startPage}–${previewJuz.endPage}`,
                `الجزء ${previewJuz.number} · ص ${previewJuz.startPage}–${previewJuz.endPage}`,
                `Juz ${previewJuz.number} · pp. ${previewJuz.startPage}–${previewJuz.endPage}`,
              )}
            </span>
          </div>

          <button
            type="submit"
            disabled={parsedPage === null}
            className="w-full h-11 rounded-xl bg-[#0d4e38] hover:bg-[#0b402e] dark:bg-[#55e6a5] dark:hover:bg-[#42d694] text-white dark:text-[#072619] text-[14px] font-semibold transition-colors disabled:opacity-40 cursor-pointer"
          >
            {pick(
              parsedPage ? `${parsedPage}. Sayfaya Git` : 'Sayfaya Git',
              parsedPage ? `${parsedPage}-بەتكە يۆتكىلىش` : 'بەتكە يۆتكىلىش',
              parsedPage ? `انتقل إلى صفحة ${parsedPage}` : 'الانتقال إلى صفحة',
              parsedPage ? `Go to Page ${parsedPage}` : 'Go to Page',
            )}
          </button>
        </form>

        {/* Compact Offline Voice & Audio Pack Quick Panel */}
        <div className="px-4 py-3 border-t border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.025] space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11.5px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#18181b] dark:text-[#f4f4f5]">
              {isAudioReady ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#16a34a] dark:text-[#55e6a5]" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-[#71717a]" />
              )}
              {pick('Çevrimdışı Ses', 'تورسىز ئاۋاز', 'الصوت دون إنترنت', 'Offline Audio')}
            </span>
            <span
              className={`tabular-nums font-medium ${
                isAudioReady
                  ? 'text-[#15803d] dark:text-[#55e6a5]'
                  : 'text-[#6b7280] dark:text-[#a1a1aa]'
              }`}
            >
              {isAudioReady
                ? pick('Bu sayfa hazır ✓', 'بۇ بەت تەييار ✓', 'هذه الصفحة جاهزة ✓', 'Page ready ✓')
                : `${pageAudioCachedCount} / ${pageAyahCount || '–'}`}
            </span>
          </div>

          {downloadProgress.active ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-[#0d4e38] dark:text-[#55e6a5]">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                  <span className="truncate">{downloadProgress.label}</span>
                </span>
                <span className="tabular-nums shrink-0">{pct}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#26c485] dark:bg-[#55e6a5] transition-all duration-200"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <button
                type="button"
                onClick={onCancelDownload}
                className="text-[11px] font-medium text-[#dc2626] dark:text-[#f87171] cursor-pointer"
              >
                {pick('İptal et', 'بىكار قىلىش', 'إلغاء', 'Cancel')}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!isOnline}
                onClick={onDownloadCurrentPage}
                className="flex-1 h-8 px-2 rounded-lg border border-black/10 dark:border-white/12 bg-white dark:bg-[#232325] text-[11px] font-semibold text-[#18181b] dark:text-[#e4e4e7] inline-flex items-center justify-center gap-1 hover:bg-black/[0.03] disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                {pick('Sayfa Sesi', 'بەت ئاۋازى', 'صوت الصفحة', 'Page Audio')}
              </button>
              <button
                type="button"
                disabled={!isOnline}
                onClick={onDownloadCurrentJuz}
                className="flex-1 h-8 px-2 rounded-lg border border-black/10 dark:border-white/12 bg-white dark:bg-[#232325] text-[11px] font-semibold text-[#18181b] dark:text-[#e4e4e7] inline-flex items-center justify-center gap-1 hover:bg-black/[0.03] disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                {pick('Cüz Sesi', 'پارە ئاۋازى', 'صوت الجزء', 'Juz Audio')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenOfflineSettings();
                }}
                className="h-8 px-2.5 rounded-lg bg-[#26c485]/12 text-[#0d6b46] dark:text-[#55e6a5] text-[11px] font-semibold hover:bg-[#26c485]/20 cursor-pointer whitespace-nowrap"
              >
                {pick('Tümü', 'ھەممىسى', 'الكل', 'All')}
              </button>
            </div>
          )}

          {!isOnline && (
            <p className="flex items-start gap-1.5 text-[10.5px] leading-snug text-[#71717a] dark:text-[#a1a1aa]">
              <MicOff className="w-3 h-3 mt-0.5 shrink-0" />
              <span>
                {pick(
                  'Çevrimdışı canlı mikrofon takibi için telefon ayarlarından Google Arapça (العربية) çevrimdışı ses paketini indirin.',
                  'تورسىز مىكروفون ئىشلىتىش ئۈچۈن تېلېفون تەڭشىكىدىن ئەرەبچە (العربية) تورسىز ئاۋاز تونۇش بوغچىسىنى چۈشۈرۈڭ.',
                  'للتتبع الصوتي دون إنترنت، نزّل حزمة اللغة العربية للتعرف على الصوت في إعدادات الهاتف.',
                  'For offline live voice tracking, download the Arabic offline speech pack in your phone settings.',
                )}
              </span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
