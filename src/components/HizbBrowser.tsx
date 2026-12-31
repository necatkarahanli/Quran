import { useMemo, useState } from 'react';
import { HIZB_LIST, getQuarterLabel } from '../data/hizbIndex';
import { JUZ_LIST } from '../data/quranIndex';
import type { Language, PageProgress } from '../types';

interface HizbBrowserProps {
  language: Language;
  pageProgress: Record<number, PageProgress>;
  onOpenPage: (page: number) => void;
}

export function HizbBrowser({ language, pageProgress, onOpenPage }: HizbBrowserProps) {
  const [juzFilter, setJuzFilter] = useState<number | 'all'>('all');

  const pick = (tr: string, ug: string, ar: string, en: string) =>
    language === 'ug' ? ug : language === 'ar' ? ar : language === 'en' ? en : tr;

  const filtered = useMemo(
    () => (juzFilter === 'all' ? HIZB_LIST : HIZB_LIST.filter((h) => h.juzNumber === juzFilter)),
    [juzFilter],
  );

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#e5e7eb] dark:border-[#2a2a2a] pb-5">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#141414] dark:text-[#f2f2f2]">
            {pick('60 Hizb ve 240 Rub’ (Çeyrek)', '60 ھىزب ۋە 240 چارەك', 'الأحزاب (60) والأرباع (240)', '60 Ahzab & 240 Quarters')}
          </h1>
          <p className="mt-1 text-sm text-[#6b7280] dark:text-[#a1a1aa]">
            {pick(
              'Her hizb içindeki başlangıç, 1/4, 1/2 ve 3/4 çeyreklerine tek dokunuşla gidin.',
              'ھەر بىر ھىزب ئىچىدىكى باشلىنىش، 1/4، 1/2 ۋە 3/4 چارەكلىرىگە تېز ئۆتۈڭ.',
              'انتقل مباشرة إلى كل حزب وأرباعه الأربعة داخل المصحف.',
              'Jump straight to any Hizb or its four Rub’ al-Hizb quarters.',
            )}
          </p>
        </div>

        <select
          aria-label={pick('Cüz filtresi', 'پارە سۈزگۈچ', 'تصفية الجزء', 'Filter by Juz')}
          value={juzFilter}
          onChange={(e) => setJuzFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          className="h-10 px-3 rounded-lg border border-[#e0e2e5] dark:border-[#363636] bg-white dark:bg-[#1f1f1f] text-sm font-medium text-[#141414] dark:text-[#f2f2f2] cursor-pointer"
        >
          <option value="all">{pick('Tüm Cüzler (1–30)', 'ھەممە پارىلار (1–30)', 'كل الأجزاء (1–30)', 'All Juz (1–30)')}</option>
          {JUZ_LIST.map((j) => (
            <option key={j.number} value={j.number}>
              {pick('Cüz', 'پارە', 'الجزء', 'Juz')} {j.number} — {j.arabicName}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {filtered.map((hizb) => {
          const totalPages = hizb.endPage - hizb.startPage + 1;
          let practiced = 0;
          for (let p = hizb.startPage; p <= hizb.endPage; p++) {
            if (pageProgress[p]) practiced++;
          }
          const pct = Math.round((practiced / Math.max(1, totalPages)) * 100);

          return (
            <div
              key={hizb.number}
              className="rounded-xl border border-[#e5e7eb] dark:border-[#2a2a2a] bg-white dark:bg-[#1f1f1f] p-4 space-y-3"
            >
              <button
                type="button"
                onClick={() => onOpenPage(hizb.startPage)}
                className="w-full flex items-center justify-between gap-3 text-start cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-lg border border-[#e0e2e5] dark:border-[#2a433a] bg-[#f5f6f7] dark:bg-[#202020] flex items-center justify-center text-xs font-bold tabular-nums text-[#128c5c] dark:text-[#55e6a5]">
                    {hizb.number}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-[#141414] dark:text-[#f2f2f2] group-hover:text-[#128c5c] dark:group-hover:text-[#55e6a5] transition-colors">
                      {pick('Hizb', 'ھىزب', 'الحزب', 'Hizb')} {hizb.number}
                    </div>
                    <div className="text-xs text-[#6b7280] dark:text-[#9ca3af] tabular-nums">
                      {pick('Cüz', 'پارە', 'الجزء', 'Juz')} {hizb.juzNumber} · {pick('Sayfa', 'بەت', 'صفحة', 'Page')} {hizb.startPage}–{hizb.endPage}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-semibold tabular-nums text-[#0e623f] dark:text-[#55e6a5]">
                  {pct}%
                </span>
              </button>

              {/* 4 Rub' Quarters inside each Hizb */}
              <div className="grid grid-cols-2 gap-1.5">
                {hizb.quarters.map((q) => (
                  <button
                    key={q.index}
                    type="button"
                    onClick={() => onOpenPage(q.approxPage)}
                    className="flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-lg border border-[#e5e7eb] dark:border-[#2e2e2e] bg-[#f8f9fa] dark:bg-[#252525] hover:border-[#26c485] dark:hover:border-[#55e6a5] text-[11px] font-medium transition-colors cursor-pointer"
                  >
                    <span className="truncate">{getQuarterLabel(q.quarterInHizb, language)}</span>
                    <span className="text-[#6b7280] dark:text-[#9ca3af] tabular-nums shrink-0">
                      s.{q.approxPage}
                    </span>
                  </button>
                ))}
              </div>

              <div className="h-1 w-full rounded-full bg-[#e5e7eb] dark:bg-[#2c2c2c] overflow-hidden">
                <div
                  className="h-full bg-[#26c485] dark:bg-[#55e6a5] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
