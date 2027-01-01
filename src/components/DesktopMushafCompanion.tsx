import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronsLeft,
  EyeOff,
  List,
  Minus,
  Plus,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { SurahBrowser } from './SurahBrowser';
import { JuzBrowser } from './JuzBrowser';
import { HizbBrowser } from './HizbBrowser';
import { BookmarksBrowser } from './BookmarksBrowser';
import { getSurahLocalizedName } from '../data/quranIndex';
import {
  TAJWEED_RULES_ORDER,
  getTajweedHexColor,
  getTajweedRuleMeta,
  segmentWordTajweed,
  type ActiveTajweedRule,
} from '../utils/tajweed';
import type {
  HideMode,
  Language,
  MadinaLayoutId,
  PageProgress,
  PracticeMode,
  QuranPageData,
  RecitationResult,
  StoredMistakeRecord,
} from '../types';
import type { Translations } from '../i18n/translations';

type CompanionTab = 'mistakes' | 'tajweed' | 'index' | 'memorize';
type IndexSubTab = 'surah' | 'juz' | 'hizb' | 'bookmarks';

interface DesktopMushafCompanionProps {
  t: Translations;
  language: Language;
  isDark: boolean;
  currentPage: number;
  maxPage: number;
  pageData: QuranPageData | null;
  pageProgress: Record<number, PageProgress>;
  bookmarks: number[];
  isBookmarked: boolean;
  onToggleBookmark: () => void;
  onToggleBookmarkPage: (page: number) => void;
  onChangeLanguage: (lang: Language) => void;
  onToggleTheme: () => void;
  onGoToPage: (page: number) => void;
  result: RecitationResult | null;
  savedMistakes: StoredMistakeRecord[];
  onHearWord: (text: string) => void;
  liveTranscript: string;
  isRecording: boolean;
  actionError: string | null;
  practiceMode: PracticeMode;
  onChangePracticeMode: (mode: PracticeMode) => void;
  hideMode: HideMode;
  onChangeHideMode: (mode: HideMode) => void;
  onHintNextWord: () => void;
  onHintNextAyah: () => void;
  onRevealAll: () => void;
  tajweedColors: boolean;
  onToggleTajweedColors: () => void;
  focusedTajweedRule: ActiveTajweedRule | null;
  onSelectTajweedRule: (rule: ActiveTajweedRule | null) => void;
  onOpenFullTajweed: () => void;
  fontSize: number;
  onChangeFontSize: (size: number) => void;
  madinaLayout: MadinaLayoutId;
  onChangeMadinaLayout: (layout: MadinaLayoutId) => void;
  onOpenAnalyzer: () => void;
}

export function DesktopMushafCompanion({
  t,
  language,
  isDark,
  currentPage,
  maxPage,
  pageData,
  pageProgress,
  bookmarks,
  isBookmarked,
  onToggleBookmark,
  onToggleBookmarkPage,
  onChangeLanguage,
  onToggleTheme,
  onGoToPage,
  result,
  savedMistakes,
  onHearWord,
  liveTranscript,
  isRecording,
  actionError,
  practiceMode,
  onChangePracticeMode,
  hideMode,
  onChangeHideMode,
  onHintNextWord,
  onHintNextAyah,
  onRevealAll,
  tajweedColors,
  onToggleTajweedColors,
  focusedTajweedRule,
  onSelectTajweedRule,
  onOpenFullTajweed,
  fontSize,
  onChangeFontSize,
  madinaLayout,
  onChangeMadinaLayout,
  onOpenAnalyzer,
}: DesktopMushafCompanionProps) {
  const [tab, setTab] = useState<CompanionTab>('mistakes');
  const [indexSubTab, setIndexSubTab] = useState<IndexSubTab>('surah');
  const [jumpInput, setJumpInput] = useState(String(currentPage));

  const pick = (tr: string, ug: string, ar: string, en: string) =>
    language === 'ug' ? ug : language === 'ar' ? ar : language === 'en' ? en : tr;

  const pageSavedMistakes = useMemo(
    () => savedMistakes.filter((m) => m.page === currentPage && !m.resolved),
    [savedMistakes, currentPage],
  );

  const ruleCounts = useMemo(() => {
    const map: Record<ActiveTajweedRule, number> = {
      qalqalah: 0,
      ghunnah: 0,
      idgham: 0,
      ikhfa: 0,
      iqlab: 0,
      madd: 0,
      silent: 0,
    };
    if (!pageData) return map;
    for (const ayah of pageData.ayahs) {
      for (const word of ayah.words) {
        const seen = new Set<ActiveTajweedRule>();
        for (const seg of segmentWordTajweed(word.text)) {
          if (seg.rule !== 'none') seen.add(seg.rule);
        }
        seen.forEach((r) => {
          map[r] += 1;
        });
      }
    }
    return map;
  }, [pageData]);

  const totalMistakeBadge = (result?.mistakes.length ?? 0) + pageSavedMistakes.length;

  const tabs: { id: CompanionTab; label: string; icon: typeof AlertTriangle; badge?: number }[] = [
    {
      id: 'mistakes',
      label: pick('Hatalar', 'خاتالىقلار', 'الأخطاء', 'Mistakes'),
      icon: AlertTriangle,
      badge: totalMistakeBadge > 0 ? totalMistakeBadge : undefined,
    },
    {
      id: 'tajweed',
      label: pick('Tecvit', 'تەجۋىد', 'التجويد', 'Tajweed'),
      icon: Sparkles,
    },
    {
      id: 'index',
      label: pick('Dizin', 'مۇندەرىجە', 'الفهرس', 'Index'),
      icon: List,
    },
    {
      id: 'memorize',
      label: pick('Ezber', 'ياقا ئېلىش', 'الحفظ', 'Memorize'),
      icon: EyeOff,
    },
  ];

  const handleJump = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(jumpInput, 10);
    if (!Number.isNaN(num)) {
      onGoToPage(Math.max(1, Math.min(maxPage, num)));
    }
  };

  return (
    <aside className="hidden lg:flex flex-col h-full min-h-0 rounded-2xl border border-[#e5e7eb] dark:border-[#2a2a2a] reading-surface-card overflow-hidden">
      {/* Top 4-tab bar */}
      <div className="shrink-0 p-2 border-b border-[#e5e7eb] dark:border-[#2a2a2a] flex items-center gap-1">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex-1 h-9 px-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#149964] dark:bg-[#55e6a5] text-white dark:text-[#082217]'
                  : 'text-[#52525b] dark:text-[#a1a1aa] hover:bg-black/5 dark:hover:bg-white/8'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
              {item.badge !== undefined && (
                <span
                  className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold inline-flex items-center justify-center ${
                    active ? 'bg-white/25 text-current' : 'bg-[#ef4444] text-white'
                  }`}
                >
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Live status ribbon (always visible when recording or when there is a mic notice) */}
      {(isRecording || actionError) && (
        <div
          className={`shrink-0 px-3 py-2 border-b text-xs ${
            actionError
              ? 'border-[#ef4444]/30 bg-[#ef4444]/10 text-[#b91c1c] dark:text-[#fca5a5]'
              : 'border-[#149964]/30 bg-[#55e6a5]/12 text-[#0b6842] dark:text-[#55e6a5]'
          }`}
        >
          {actionError ? (
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{actionError}</span>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-semibold">
                <span className="w-2 h-2 rounded-full bg-[#10b981] animate-pulse" />
                <span>{t.labels.listeningMic}</span>
              </div>
              {liveTranscript && (
                <p
                  dir="rtl"
                  className="font-quran text-lg leading-relaxed text-[#141414] dark:text-[#f2f2f2] line-clamp-2"
                >
                  {liveTranscript}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Scrollable panel body */}
      <div className="flex-1 min-h-0 overflow-y-auto quiet-scroll p-3 space-y-3">
        {tab === 'mistakes' && (
          <div className="space-y-3">
            {result ? (
              <div className="rounded-xl border border-[#e5e7eb] dark:border-[#303030] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-lg font-bold tabular-nums text-[#149964] dark:text-[#55e6a5]">
                    %{result.accuracy}
                  </div>
                  <div className="text-xs text-[#6b7280] dark:text-[#a1a1aa] tabular-nums">
                    {t.labels.correct}: {result.correctCount} · {t.labels.wrong}: {result.wrongCount} ·{' '}
                    {t.labels.skipped}: {result.skippedCount}
                  </div>
                </div>
                {result.mistakes.length === 0 ? (
                  <div className="flex items-center gap-2 text-xs font-medium text-[#065f46] dark:text-[#5eeaa8]">
                    <Check className="w-4 h-4" />
                    <span>{t.labels.noMistakes}</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {result.mistakes.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl border border-[#ef4444]/25 bg-[#ef4444]/6 p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-[#b91c1c] dark:text-[#fca5a5]">
                            {getSurahLocalizedName(m.surahNumber, language, '')} · {t.labels.ayah}{' '}
                            {m.ayahNumberInSurah}
                          </div>
                          <div dir="rtl" className="font-quran text-2xl leading-snug">
                            {m.expectedText}
                          </div>
                          {m.spokenText && (
                            <div className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                              {pick('Okunan', 'ئوقۇلغان', 'المقروء', 'Spoken')}:{' '}
                              <span dir="rtl" className="font-quran text-base">
                                {m.spokenText}
                              </span>
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onHearWord(m.expectedText)}
                          aria-label={t.actions.hearWord}
                          className="w-9 h-9 rounded-full border border-[#e5e7eb] dark:border-[#363636] bg-white/80 dark:bg-[#2a2a2a] text-[#149964] dark:text-[#55e6a5] inline-flex items-center justify-center shrink-0 cursor-pointer hover:scale-105 transition-transform"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#d4d4d8] dark:border-[#333] p-4 text-center space-y-1">
                <div className="text-xs font-semibold">
                  {pick('Canlı Tilavet Takibi', 'جانلىق قىرائەت كۆزىتىش', 'متابعة التلاوة المباشرة', 'Live Recitation Review')}
                </div>
                <p className="text-[11.5px] text-[#6b7280] dark:text-[#9ca3af] leading-relaxed">
                  {pick(
                    'Mikrofonu başlatıp okuduğunuzda doğru ve yanlış kelimeler anlık olarak burada listelenir.',
                    'مىكروفوننى قوزغىتىپ ئوقۇغاندا توغرا ۋە خاتا سۆزلەر بۇ يەردە كۆرۈنىدۇ.',
                    'عند بدء الميكروفون ستظهر الكلمات الصحيحة والخاطئة هنا مباشرة.',
                    'Start the microphone to view live correct and missed words right next to the Mushaf.',
                  )}
                </p>
              </div>
            )}

            {pageSavedMistakes.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11.5px] font-semibold text-[#6b7280] dark:text-[#9ca3af]">
                  {pick(
                    'Bu sayfadaki kayıtlı hatalar',
                    'بۇ بەتتىكى خاتالىقلار',
                    'الأخطاء المسجلة في هذه الصفحة',
                    'Saved mistakes on this page',
                  )}{' '}
                  ({pageSavedMistakes.length})
                </div>
                {pageSavedMistakes.slice(0, 12).map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-[#e5e7eb] dark:border-[#2e2e2e] p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] text-[#6b7280] dark:text-[#9ca3af]">
                        {getSurahLocalizedName(m.surahNumber, language, '')} · {t.labels.ayah}{' '}
                        {m.ayahNumberInSurah}
                      </div>
                      <div dir="rtl" className="font-quran text-xl">
                        {m.expectedText}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onHearWord(m.expectedText)}
                      aria-label={t.actions.hearWord}
                      className="w-8 h-8 rounded-full border border-[#e5e7eb] dark:border-[#363636] text-[#149964] dark:text-[#55e6a5] inline-flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'tajweed' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onToggleTajweedColors}
                className={`h-8 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                  tajweedColors
                    ? 'border-[#149964]/45 bg-[#55e6a5]/15 text-[#0b6842] dark:text-[#55e6a5]'
                    : 'border-[#e5e7eb] dark:border-[#333] text-[#52525b] dark:text-[#a1a1aa]'
                }`}
              >
                {tajweedColors
                  ? pick('Tecvit Renkleri: Açık', 'رەڭلەر: ئوچۇق', 'الألوان: مفعلة', 'Colors: On')
                  : pick('Tecvit Renkleri: Kapalı', 'رەڭلەر: ئېتىك', 'الألوان: متوقفة', 'Colors: Off')}
              </button>

              <button
                type="button"
                onClick={onOpenFullTajweed}
                className="h-8 px-3 rounded-xl bg-[#149964] dark:bg-[#55e6a5] text-white dark:text-[#082217] text-xs font-semibold cursor-pointer"
              >
                {pick('Tam Tecvit Ekranı', 'تەجۋىد بېتى', 'شاشة التجويد', 'Full Tajweed')}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {TAJWEED_RULES_ORDER.map((rule) => {
                const meta = getTajweedRuleMeta(rule);
                const hex = getTajweedHexColor(rule, isDark);
                const active = focusedTajweedRule === rule;
                const label = meta[language].name;
                const desc = meta[language].desc;
                return (
                  <button
                    key={rule}
                    type="button"
                    onClick={() => onSelectTajweedRule(active ? null : rule)}
                    className={`w-full rounded-xl border p-2.5 text-start transition-all cursor-pointer ${
                      active
                        ? 'ring-2 ring-current/30 bg-black/[0.03] dark:bg-white/[0.06]'
                        : 'border-[#e5e7eb] dark:border-[#2e2e2e] hover:bg-black/[0.02] dark:hover:bg-white/[0.04]'
                    }`}
                    style={active && hex ? { borderColor: hex, color: hex } : undefined}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: hex }}
                        />
                        <span>{label}</span>
                      </span>
                      <span className="text-[11px] font-bold tabular-nums opacity-75">
                        {ruleCounts[rule]}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#6b7280] dark:text-[#9ca3af] mt-1 leading-snug">
                      {desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'index' && (
          <div className="space-y-3">
            <form onSubmit={handleJump} className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={maxPage}
                value={jumpInput}
                onChange={(e) => setJumpInput(e.target.value)}
                placeholder="1-604"
                className="flex-1 h-9 px-3 rounded-xl border border-[#e5e7eb] dark:border-[#333] bg-transparent text-xs font-semibold tabular-nums"
              />
              <button
                type="submit"
                className="h-9 px-3 rounded-xl bg-[#149964] dark:bg-[#55e6a5] text-white dark:text-[#082217] text-xs font-semibold cursor-pointer"
              >
                {pick('Git', 'بېرىش', 'انتقال', 'Go')}
              </button>
              <button
                type="button"
                onClick={onToggleBookmark}
                aria-label={t.actions.bookmark}
                className={`w-9 h-9 rounded-xl border inline-flex items-center justify-center cursor-pointer ${
                  isBookmarked
                    ? 'border-[#149964] bg-[#55e6a5]/20 text-[#149964] dark:text-[#55e6a5]'
                    : 'border-[#e5e7eb] dark:border-[#333] text-[#6b7280]'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
              </button>
            </form>

            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
              {(
                [
                  { id: 'surah' as IndexSubTab, label: pick('Sure', 'سۈرە', 'سورة', 'Surah') },
                  { id: 'juz' as IndexSubTab, label: pick('Cüz', 'جۈز', 'جزء', 'Juz') },
                  { id: 'hizb' as IndexSubTab, label: pick('Hizb', 'ھىزب', 'حزب', 'Hizb') },
                  { id: 'bookmarks' as IndexSubTab, label: pick('Ayraç', 'بەلگە', 'إشارة', 'Marks') },
                ]
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setIndexSubTab(st.id)}
                  className={`h-7 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    indexSubTab === st.id
                      ? 'bg-white dark:bg-[#2a2a2a] shadow-sm text-[#141414] dark:text-white'
                      : 'text-[#6b7280] dark:text-[#9ca3af]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {indexSubTab === 'surah' && (
              <SurahBrowser t={t} language={language} onOpenPage={onGoToPage} />
            )}
            {indexSubTab === 'juz' && (
              <JuzBrowser
                t={t}
                language={language}
                onChangeLanguage={onChangeLanguage}
                theme={isDark ? 'dark' : 'light'}
                onToggleTheme={onToggleTheme}
                pageProgress={pageProgress}
                onOpenPage={onGoToPage}
              />
            )}
            {indexSubTab === 'hizb' && (
              <HizbBrowser
                language={language}
                pageProgress={pageProgress}
                onOpenPage={onGoToPage}
              />
            )}
            {indexSubTab === 'bookmarks' && (
              <BookmarksBrowser
                language={language}
                bookmarks={bookmarks}
                lastPage={currentPage}
                onOpenPage={onGoToPage}
                onToggleBookmark={onToggleBookmarkPage}
              />
            )}
          </div>
        )}

        {tab === 'memorize' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChangePracticeMode('read')}
                className={`h-10 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  practiceMode === 'read'
                    ? 'bg-[#141414] dark:bg-[#f2f2f2] text-white dark:text-[#141414] border-transparent'
                    : 'border-[#e5e7eb] dark:border-[#333]'
                }`}
              >
                <BookOpen className="w-4 h-4" />
                <span>{pick('Okuma', 'ئوقۇش', 'قراءة', 'Read')}</span>
              </button>
              <button
                type="button"
                onClick={() => onChangePracticeMode('memorize')}
                className={`h-10 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  practiceMode === 'memorize'
                    ? 'bg-[#149964] dark:bg-[#55e6a5] text-white dark:text-[#082217] border-transparent'
                    : 'border-[#e5e7eb] dark:border-[#333]'
                }`}
              >
                <EyeOff className="w-4 h-4" />
                <span>{pick('Ezberleme', 'ياقا ئېلىش', 'حفظ', 'Memorize')}</span>
              </button>
            </div>

            <div className="rounded-xl border border-[#e5e7eb] dark:border-[#2e2e2e] p-3 space-y-2">
              <div className="text-[11.5px] font-semibold text-[#6b7280] dark:text-[#9ca3af]">
                {pick('Gizleme Stili', 'يوشۇرۇش ئۇسۇلى', 'طريقة الإخفاء', 'Hide Mode')}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'lines' as HideMode, label: pick('Çizgiler', 'سىزىقلار', 'سطور', 'Lines') },
                    { id: 'blocks' as HideMode, label: pick('Bloklar', 'بۆلەكلەر', 'مربعات', 'Blocks') },
                    { id: 'blur' as HideMode, label: pick('Bulanık', 'غۇۋا', 'تمويه', 'Blur') },
                    { id: 'first-letter' as HideMode, label: pick('İlk Harf', 'باش ھەرپ', 'الحرف الأول', 'First Letter') },
                  ]
                ).map((hm) => (
                  <button
                    key={hm.id}
                    type="button"
                    onClick={() => {
                      onChangePracticeMode('memorize');
                      onChangeHideMode(hm.id);
                    }}
                    className={`h-8 rounded-lg border text-xs font-medium cursor-pointer ${
                      hideMode === hm.id && practiceMode === 'memorize'
                        ? 'border-[#149964] bg-[#55e6a5]/18 text-[#0b6842] dark:text-[#55e6a5]'
                        : 'border-[#e5e7eb] dark:border-[#333]'
                    }`}
                  >
                    {hm.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={onHintNextWord}
                  className="h-8 rounded-lg border border-[#e5e7eb] dark:border-[#333] text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer hover:bg-black/5 dark:hover:bg-white/8"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>{pick('Kelime', 'سۆز', 'كلمة', 'Word')}</span>
                </button>
                <button
                  type="button"
                  onClick={onHintNextAyah}
                  className="h-8 rounded-lg border border-[#e5e7eb] dark:border-[#333] text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer hover:bg-black/5 dark:hover:bg-white/8"
                >
                  <ChevronsLeft className="w-3.5 h-3.5" />
                  <span>{pick('Ayet', 'ئايەت', 'آية', 'Ayah')}</span>
                </button>
                <button
                  type="button"
                  onClick={onRevealAll}
                  className="h-8 rounded-lg border border-[#e5e7eb] dark:border-[#333] text-xs font-medium inline-flex items-center justify-center cursor-pointer hover:bg-black/5 dark:hover:bg-white/8"
                >
                  {pick('Göster', 'كۆرسەت', 'إظهار', 'Reveal')}
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[#e5e7eb] dark:border-[#2e2e2e] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-semibold text-[#6b7280] dark:text-[#9ca3af]">
                  {pick('Yazı Boyutu', 'خەت چوڭلۇقى', 'حجم الخط', 'Font Size')}
                </span>
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeFontSize(Math.max(22, fontSize - 2))}
                    className="w-7 h-7 rounded-lg border border-[#e5e7eb] dark:border-[#333] inline-flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-7 text-center text-xs font-bold tabular-nums">{fontSize}</span>
                  <button
                    type="button"
                    onClick={() => onChangeFontSize(Math.min(46, fontSize + 2))}
                    className="w-7 h-7 rounded-lg border border-[#e5e7eb] dark:border-[#333] inline-flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-semibold text-[#6b7280] dark:text-[#9ca3af]">
                  {pick('Medine Baskısı', 'مەدىنە باسمىسى', 'طبعة المدينة', 'Madina Edition')}
                </span>
                <div className="inline-flex rounded-lg border border-[#e5e7eb] dark:border-[#333] p-0.5">
                  {(['1405H', '1441H'] as MadinaLayoutId[]).map((ed) => (
                    <button
                      key={ed}
                      type="button"
                      onClick={() => onChangeMadinaLayout(ed)}
                      className={`h-6 px-2 rounded-md text-[11px] font-semibold cursor-pointer ${
                        madinaLayout === ed
                          ? 'bg-[#149964] dark:bg-[#55e6a5] text-white dark:text-[#082217]'
                          : 'text-[#6b7280]'
                      }`}
                    >
                      {ed}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenAnalyzer}
                className="w-full h-9 rounded-xl border border-[#e5e7eb] dark:border-[#333] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-black/5 dark:hover:bg-white/8"
              >
                <BarChart3 className="w-4 h-4" />
                <span>{pick('Mushaf Analizini Aç', 'مۇسھەپ تەھلىلى', 'تحليل المصحف', 'Open Analyzer')}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
