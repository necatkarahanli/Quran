import { useMemo } from 'react';
import { BarChart3, BookOpen, Check, Layers, Sparkles, X } from 'lucide-react';
import { getHizbForPage, getQuarterLabel } from '../data/hizbIndex';
import { getSurahLocalizedName } from '../data/quranIndex';
import {
  TAJWEED_RULES_ORDER,
  getTajweedHexColor,
  getTajweedRuleMeta,
  getWordTajweedRule,
  type ActiveTajweedRule,
} from '../utils/tajweed';
import type { Language, MadinaLayoutId, QuranPageData, ViewMode } from '../types';

export interface MadinaLineMetric {
  lineNumber: number;
  wordCount: number;
  charCount: number;
  widthPx: number;
  fillRatio: number; // 0..1 relative to widest line on page
  isHeader?: boolean;
  preview: string;
}

interface MushafAnalyzerSheetProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  isDark: boolean;
  viewMode: ViewMode;
  displayPage?: number;
  pageData: QuranPageData;
  madinaLayout: MadinaLayoutId;
  onChangeMadinaLayout: (layout: MadinaLayoutId) => void;
  lineMetrics: MadinaLineMetric[];
  focusedTajweedRule: ActiveTajweedRule | null;
  onSelectTajweedRule: (rule: ActiveTajweedRule | null) => void;
}

function getCompactQuarterLabel(quarterInHizb: 0 | 1 | 2 | 3, language: Language): string {
  if (quarterInHizb === 0) {
    return language === 'ar' ? 'بداية' : language === 'ug' ? 'باش' : language === 'en' ? 'Start' : 'Baş';
  }
  if (quarterInHizb === 1) return '1/4';
  if (quarterInHizb === 2) return '1/2';
  return '3/4';
}

export function MushafAnalyzerSheet({
  open,
  onClose,
  language,
  isDark,
  viewMode,
  displayPage,
  pageData,
  madinaLayout,
  onChangeMadinaLayout,
  lineMetrics,
  focusedTajweedRule,
  onSelectTajweedRule,
}: MushafAnalyzerSheetProps) {
  const effectivePage = displayPage ?? pageData.page;
  const { hizb, quarter } = useMemo(
    () => getHizbForPage(Math.min(604, Math.max(1, pageData.page))),
    [pageData.page],
  );

  const stats = useMemo(() => {
    const ruleCounts: Record<ActiveTajweedRule, number> = {
      qalqalah: 0,
      ghunnah: 0,
      idgham: 0,
      ikhfa: 0,
      iqlab: 0,
      madd: 0,
      silent: 0,
    };
    let totalLetters = 0;
    let totalDiacritics = 0;
    const diacriticRe = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF]/g;
    const letterRe = /[\u0621-\u064A\u066E-\u06D3]/g;

    for (const ayah of pageData.ayahs) {
      for (const word of ayah.words) {
        totalLetters += (word.text.match(letterRe) || []).length;
        totalDiacritics += (word.text.match(diacriticRe) || []).length;
        const rule = getWordTajweedRule(word.text);
        if (rule !== 'none') ruleCounts[rule]++;
      }
    }

    return { ruleCounts, totalLetters, totalDiacritics };
  }, [pageData]);

  if (!open) return null;

  const pick = (tr: string, ug: string, ar: string, en: string) =>
    language === 'ug' ? ug : language === 'ar' ? ar : language === 'en' ? en : tr;

  const surahNames = pageData.surahs
    .map((s) => getSurahLocalizedName(s.number, language, s.englishName))
    .join(' · ');

  const isFixed15Line =
    viewMode === 'medina' ||
    viewMode === 'pakistani-html' ||
    viewMode === 'indopak-original' ||
    viewMode === 'indopak-clean';

  const lineOrAyahMetric = isFixed15Line
    ? { label: pick('Satır', 'قۇر', 'سطور', 'Lines'), value: lineMetrics.length || 15 }
    : { label: pick('Ayet', 'ئايەت', 'آيات', 'Ayahs'), value: pageData.ayahs.length };

  const titleText =
    viewMode === 'medina'
      ? pick('Medine Mushaf Analizi', 'مەدىنە مۇسھەپ تەھلىلى', 'تحليل مصحف المدينة', 'Madinah Mushaf Analyzer')
      : pick('Mushaf Analizi', 'مۇسھەپ تەھلىلى', 'تحليل المصحف', 'Mushaf Analyzer');

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titleText}
        onClick={(e) => e.stopPropagation()}
        dir={language === 'ug' || language === 'ar' ? 'rtl' : 'ltr'}
        className="w-full sm:max-w-[520px] max-h-[88vh] overflow-y-auto quiet-scroll rounded-t-[28px] sm:rounded-[24px] shadow-2xl pb-6"
        style={{
          backgroundColor: 'var(--rt-app-bg)',
          color: 'var(--rt-text)',
        }}
      >
        <div className="pt-2.5 pb-1 flex justify-center sm:hidden">
          <span className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/20" />
        </div>

        <div
          className="flex items-center justify-between px-5 pt-3 pb-3 border-b"
          style={{ borderColor: 'var(--rt-border)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0e623f]/12 dark:bg-[#55e6a5]/18 flex items-center justify-center text-[#0e623f] dark:text-[#55e6a5] shrink-0">
              <BarChart3 className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[17px] font-bold leading-tight truncate">{titleText}</h2>
              <p
                className="text-xs tabular-nums truncate"
                style={{ color: 'var(--rt-text-muted)' }}
              >
                {pick('Sayfa', 'بەت', 'صفحة', 'Page')} {effectivePage} · {surahNames}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/6 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 pt-4 space-y-4">
          {/* Edition Switcher: 1405H Classic vs 1441H New Edition (available across all Mushafs) */}
          <div
            className="rounded-2xl border p-3.5 space-y-2.5"
            style={{
              backgroundColor: 'var(--rt-surface)',
              borderColor: 'var(--rt-border)',
            }}
          >
            <div
              className="flex items-center gap-2 text-xs font-semibold"
              style={{ color: 'var(--rt-text-muted)' }}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{pick('Medine Mushaf Baskısı', 'مەدىنە مۇسھەپ نەشرى', 'طبعة مصحف المدينة', 'Madinah Mushaf Edition')}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {([
                {
                  id: '1405H' as const,
                  title: '1405H',
                  desc: pick('Klasik Kral Fahd hattı', 'كلاسسىك پادىشاھ فەھد', 'الطبعة القديمة ١٤٠٥هـ', 'Classic King Fahd'),
                },
                {
                  id: '1441H' as const,
                  title: '1441H',
                  desc: pick('Yeni hizalamalı baskı', 'يېڭى تەڭشەلگەن نەشر', 'طبعة ١٤٤١هـ الجديدة', 'New aligned edition'),
                },
              ]).map((ed) => {
                const active = madinaLayout === ed.id;
                return (
                  <button
                    key={ed.id}
                    type="button"
                    onClick={() => onChangeMadinaLayout(ed.id)}
                    className={`relative rounded-xl border px-3 py-2.5 text-start transition-colors cursor-pointer ${
                      active
                        ? 'border-[#26c485] bg-[#26c485]/10 dark:bg-[#55e6a5]/14'
                        : 'hover:bg-black/3 dark:hover:bg-white/4'
                    }`}
                    style={!active ? { borderColor: 'var(--rt-border)' } : undefined}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold tabular-nums">{ed.title}</span>
                      {active && <Check className="w-4 h-4 text-[#0e623f] dark:text-[#55e6a5]" />}
                    </div>
                    <div
                      className="text-[11px] mt-0.5 leading-snug"
                      style={{ color: 'var(--rt-text-muted)' }}
                    >
                      {ed.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Key Page Structure Metrics */}
          <div className="grid grid-cols-4 gap-2">
            {[
              { label: pick('Cüz', 'پارە', 'الجزء', 'Juz'), value: pageData.juz, title: undefined },
              { label: pick('Hizb', 'ھىزب', 'الحزب', 'Hizb'), value: `${hizb.number}`, title: undefined },
              {
                label: pick('Rub', 'چارەك', 'الربع', 'Rub'),
                value: getCompactQuarterLabel(quarter.quarterInHizb, language),
                title: getQuarterLabel(quarter.quarterInHizb, language),
              },
              { label: lineOrAyahMetric.label, value: lineOrAyahMetric.value, title: undefined },
            ].map((item) => (
              <div
                key={item.label}
                title={item.title}
                className="rounded-xl border px-2 py-2.5 text-center"
                style={{
                  backgroundColor: 'var(--rt-surface)',
                  borderColor: 'var(--rt-border)',
                }}
              >
                <div className="text-[11px]" style={{ color: 'var(--rt-text-muted)' }}>
                  {item.label}
                </div>
                <div className="mt-0.5 text-sm font-bold tabular-nums whitespace-nowrap">
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { label: pick('Kelime', 'سۆز', 'كلمات', 'Words'), value: pageData.totalWords },
              { label: pick('Harf', 'ھەرپ', 'حروف', 'Letters'), value: stats.totalLetters },
              { label: pick('Hareke', 'ھەرىكە', 'حركات', 'Diacritics'), value: stats.totalDiacritics },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border px-2 py-2 text-center"
                style={{
                  backgroundColor: 'var(--rt-surface)',
                  borderColor: 'var(--rt-border)',
                }}
              >
                <div className="text-[11px]" style={{ color: 'var(--rt-text-muted)' }}>
                  {item.label}
                </div>
                <div className="text-sm font-semibold tabular-nums text-[#0e623f] dark:text-[#55e6a5]">
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          {/* 7-Rule Tajweed Density & Quick Spotlight */}
          <div
            className="rounded-2xl border p-3.5 space-y-2.5"
            style={{
              backgroundColor: 'var(--rt-surface)',
              borderColor: 'var(--rt-border)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div
                className="flex items-center gap-2 text-xs font-semibold"
                style={{ color: 'var(--rt-text-muted)' }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{pick('Bu Sayfadaki 7 Tecvid Kuralı', 'بۇ بەتتىكى 7 تەجۋىد قائىدىسى', 'أحكام التجويد السبعة في الصفحة', '7 Tajweed Rules on This Page')}</span>
              </div>
              {focusedTajweedRule && (
                <button
                  type="button"
                  onClick={() => onSelectTajweedRule(null)}
                  className="text-[11px] font-semibold text-[#0e623f] dark:text-[#55e6a5] hover:underline cursor-pointer"
                >
                  {pick('Tümünü göster', 'ھەممىسىنى كۆرسەت', 'عرض الكل', 'Show all')}
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {TAJWEED_RULES_ORDER.map((rule) => {
                const meta = getTajweedRuleMeta(rule);
                const loc = meta[language];
                const hex = getTajweedHexColor(rule, isDark);
                const active = focusedTajweedRule === rule;
                const count = stats.ruleCounts[rule];
                return (
                  <button
                    key={rule}
                    type="button"
                    onClick={() => onSelectTajweedRule(active ? null : rule)}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-start transition-colors cursor-pointer ${
                      active
                        ? 'border-[#26c485] bg-[#26c485]/10 dark:bg-[#55e6a5]/14'
                        : 'hover:bg-black/3 dark:hover:bg-white/4'
                    }`}
                    style={!active ? { borderColor: 'var(--rt-border)' } : undefined}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: hex }} />
                      <span className="text-xs font-semibold truncate">{loc.name}</span>
                    </span>
                    <span className="text-[11px] font-bold tabular-nums opacity-75 shrink-0">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Line-by-line Justification & Density Breakdown (when measured in Medina layout) */}
          {lineMetrics.length > 0 && (
            <div
              className="rounded-2xl border p-3.5 space-y-2.5"
              style={{
                backgroundColor: 'var(--rt-surface)',
                borderColor: 'var(--rt-border)',
              }}
            >
              <div
                className="flex items-center gap-2 text-xs font-semibold"
                style={{ color: 'var(--rt-text-muted)' }}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{pick('Satır Bazlı Hizalama & Yoğunluk', 'قۇر بويىچە توغرىلىنىش', 'تحليل الأسطر والضبط', 'Line-by-Line Justification')}</span>
              </div>
              <div className="space-y-1.5 max-h-[220px] overflow-y-auto quiet-scroll pe-1">
                {lineMetrics.map((ln) => (
                  <div key={ln.lineNumber} className="flex items-center gap-2.5 text-xs">
                    <span
                      className="w-6 text-[11px] font-semibold tabular-nums shrink-0"
                      style={{ color: 'var(--rt-text-muted)' }}
                    >
                      {ln.lineNumber}
                    </span>
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          dir="rtl"
                          className="font-quran text-[13px] truncate opacity-85"
                        >
                          {ln.preview || '—'}
                        </span>
                        <span
                          className="text-[10px] tabular-nums shrink-0"
                          style={{ color: 'var(--rt-text-muted)' }}
                        >
                          {ln.isHeader
                            ? pick('Başlık', 'سۈرە ماۋزۇسى', 'عنوان', 'Header')
                            : `${ln.wordCount} ${pick('kelime', 'سۆز', 'كلمة', 'w')} · ${Math.round(ln.fillRatio * 100)}%`}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-black/6 dark:bg-white/8 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.max(8, Math.min(100, Math.round(ln.fillRatio * 100)))}%`,
                            backgroundColor: ln.isHeader ? '#d4ad54' : isDark ? '#55e6a5' : '#0e623f',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
