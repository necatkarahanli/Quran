import { ArrowUpRight, Bookmark, BookmarkPlus, Clock, Trash2 } from 'lucide-react';
import { getHizbForPage, getQuarterLabel } from '../data/hizbIndex';
import { getJuzForPage, getSurahLocalizedName } from '../data/quranIndex';
import type { Language } from '../types';

interface BookmarksBrowserProps {
  language: Language;
  bookmarks: number[];
  lastPage: number;
  onOpenPage: (page: number) => void;
  onToggleBookmark: (page: number) => void;
}

export function BookmarksBrowser({
  language,
  bookmarks,
  lastPage,
  onOpenPage,
  onToggleBookmark,
}: BookmarksBrowserProps) {
  const pick = (tr: string, ug: string, ar: string, en: string) =>
    language === 'ug' ? ug : language === 'ar' ? ar : language === 'en' ? en : tr;

  const sorted = Array.from(new Set(bookmarks)).sort((a, b) => a - b);
  const lastJuz = getJuzForPage(lastPage);
  const lastHizb = getHizbForPage(lastPage);
  const lastSurahName = getSurahLocalizedName(lastJuz.startSurah, language);
  const lastIsBookmarked = sorted.includes(lastPage);

  return (
    <section className="space-y-6">
      {/* Auto-saved Last Read Page Card (from aymendn/quran-app) */}
      <div className="rounded-2xl border border-[#26c485]/35 bg-[#26c485]/8 dark:bg-[#55e6a5]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#0e623f] dark:bg-[#55e6a5] text-white dark:text-[#0b2319] flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-[#0e623f] dark:text-[#55e6a5]">
              {pick('Son Okunan Sayfa (Otomatik Kaydedildi)', 'ئاخىرقى ئوقۇلغان بەت', 'آخر صفحة مقروءة', 'Last Read Page (Auto-Saved)')}
            </div>
            <div className="mt-0.5 text-lg font-bold text-[#141414] dark:text-[#f2f2f2] tabular-nums">
              {pick('Sayfa', 'بەت', 'صفحة', 'Page')} {lastPage} · {lastSurahName}
            </div>
            <div className="text-xs text-[#52525b] dark:text-[#a1a1aa] tabular-nums">
              {pick('Cüz', 'پارە', 'الجزء', 'Juz')} {lastJuz.number} · {pick('Hizb', 'ھىزب', 'الحزب', 'Hizb')} {lastHizb.hizb.number} · {getQuarterLabel(lastHizb.quarter.quarterInHizb, language)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!lastIsBookmarked && (
            <button
              type="button"
              onClick={() => onToggleBookmark(lastPage)}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-[#0e623f]/30 dark:border-[#55e6a5]/35 bg-white dark:bg-[#1f1f1f] text-xs font-semibold text-[#0e623f] dark:text-[#55e6a5] cursor-pointer"
            >
              <BookmarkPlus className="w-4 h-4" />
              <span>{pick('Kaydet', 'ساقلاش', 'حفظ', 'Bookmark')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenPage(lastPage)}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#0e623f] dark:bg-[#55e6a5] text-white dark:text-[#0b2319] text-sm font-semibold cursor-pointer"
          >
            <span>{pick('Devam Et', 'داۋاملاشتۇرۇش', 'متابعة', 'Resume')}</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex items-end justify-between border-b border-[#e5e7eb] dark:border-[#2a2a2a] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#141414] dark:text-[#f2f2f2]">
            {pick('Yer İmleri', 'بەلگە بەتلەر', 'الإشارات المرجعية', 'Bookmarks')}
          </h1>
          <p className="mt-1 text-sm text-[#6b7280] dark:text-[#a1a1aa] tabular-nums">
            {sorted.length} {pick('kayıtlı sayfa', 'ساقلانغان بەت', 'صفحة محفوظة', 'saved pages')}
          </p>
        </div>
      </div>

      {sorted.length === 0 ? (
        <div className="py-14 text-center rounded-2xl border border-dashed border-[#d4d4d8] dark:border-[#323232] text-sm text-[#6b7280] dark:text-[#9ca3af] space-y-2">
          <Bookmark className="w-7 h-7 mx-auto opacity-45" />
          <div>
            {pick(
              'Henüz yer imi eklemediniz. Mushaf ekranından dilediğiniz sayfayı kaydedebilirsiniz.',
              'ھازىرچە بەلگە قويۇلغان بەت يوق. مۇسھەپ ئېكرانىدىن بەت ساقلىيالايسىز.',
              'لا توجد إشارات مرجعية بعد. يمكنك حفظ أي صفحة من شاشة المصحف.',
              'No bookmarks yet. Tap the bookmark button inside the Mushaf to save a page.',
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {sorted.map((page) => {
            const juz = getJuzForPage(page);
            const hizbInfo = getHizbForPage(page);
            const surahName = getSurahLocalizedName(juz.startSurah, language);
            return (
              <div
                key={page}
                className="flex items-center justify-between gap-3 p-4 rounded-xl border border-[#e5e7eb] dark:border-[#2a2a2a] bg-white dark:bg-[#1f1f1f] hover:border-[#26c485] dark:hover:border-[#55e6a5] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenPage(page)}
                  className="flex items-center gap-3.5 min-w-0 flex-1 text-start cursor-pointer"
                >
                  <span className="w-11 h-11 rounded-xl bg-[#9a7b3b]/12 dark:bg-[#d4ad54]/16 text-[#85672c] dark:text-[#e5c578] flex items-center justify-center font-bold tabular-nums shrink-0">
                    {page}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#141414] dark:text-[#f2f2f2] truncate">
                      {surahName}
                    </div>
                    <div className="text-xs text-[#6b7280] dark:text-[#9ca3af] tabular-nums truncate">
                      {pick('Cüz', 'پارە', 'الجزء', 'Juz')} {juz.number} · {pick('Hizb', 'ھىزب', 'الحزب', 'Hizb')} {hizbInfo.hizb.number}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleBookmark(page)}
                  aria-label={pick('Yer imini kaldır', 'ئۆچۈرۈش', 'إزالة الإشارة', 'Remove bookmark')}
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-[#9ca3af] hover:text-[#ef4444] hover:bg-[#ef4444]/10 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
