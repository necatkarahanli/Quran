import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Flame,
  GraduationCap,
  HardDrive,
  Mic,
  Sparkles,
  Star,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { getJuzForPage, getSurahLocalizedName } from '../data/quranIndex';
import { computeStreakDays, getTodayKey } from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';
import type { Language, UserState } from '../types';
import type { Translations } from '../i18n/translations';

interface TodayViewProps {
  t: Translations;
  language: Language;
  userState: UserState;
  isOnline: boolean;
  offlineStats: { cachedUniquePages: number; cachedAudioCount: number };
  onOpenPage: (page: number, startMemorize?: boolean) => void;
  onOpenCourse: (page: number) => void;
  onOpenMistakes: () => void;
  onOpenTajweed?: () => void;
  onOpenSettings: () => void;
}

export function TodayView({
  t,
  language,
  userState,
  isOnline,
  offlineStats,
  onOpenPage,
  onOpenCourse,
  onOpenMistakes,
  onOpenTajweed,
  onOpenSettings,
}: TodayViewProps) {
  const streak = computeStreakDays(userState.dailyCounts);
  const todayCount = userState.dailyCounts[getTodayKey()] ?? 0;
  const goal = Math.max(1, Math.min(10, userState.settings.dailyGoalPages || 2));
  const openMistakes = userState.savedMistakes.filter((m) => !m.resolved).length;
  const lastJuz = getJuzForPage(userState.lastPage);
  const lastSurahName = getSurahLocalizedName(lastJuz.startSurah, language);

  return (
    <section className="space-y-6">
      {/* Greeting + Architectural Header Strip */}
      <div className="relative overflow-hidden rounded-2xl border border-[#e5e7eb] dark:border-[#2a2a2a] bg-[#14251f] min-h-[176px] flex items-end">
        <img
          src="/src/assets/images/mushaf_sanctuary_banner_1798483823826.jpg"
          alt={t.brand}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#091612]/90 via-[#091612]/55 to-[#091612]/20"
        />
        <div className="relative z-10 w-full flex flex-col sm:flex-row sm:items-end justify-between gap-4 p-6 md:p-8">
          <div className="flex items-center gap-3.5">
            <img
              src="/brand-logo.png"
              alt={t.brand}
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover shadow-md border border-[#d4ad54]/45 shrink-0"
            />
            <div>
              <p className="text-xs font-medium text-[#e5e5e5]/85">{t.todayView.greeting}</p>
              <h1 className="mt-0.5 text-2xl md:text-3xl font-semibold tracking-tight text-white">
                {t.brand}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/95 bg-black/30 backdrop-blur-sm border border-white/20 px-3 py-1.5 rounded-lg">
              {isOnline ? (
                <>
                  <Wifi className="w-3.5 h-3.5 text-[#55e6a5]" /> {t.labels.onlineEnhanced}
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-[#fbbf24]" /> {t.labels.offlineLocal}
                </>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Prominent Resume Reciting + Taklit Course Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onOpenPage(userState.lastPage, true)}
          className="w-full flex items-center justify-between gap-4 p-5 rounded-2xl border border-[#26c485]/25 dark:border-[#55e6a5]/30 bg-[#ffffff] dark:bg-[#1f1f1f] hover:border-[#26c485] dark:hover:border-[#55e6a5] transition-colors text-start cursor-pointer"
        >
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-[#55e6a5] dark:bg-[#55e6a5] text-[#092117] dark:text-[#092117] flex items-center justify-center shrink-0">
              <Mic className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-base font-semibold text-[#141414] dark:text-[#f2f2f2]">
                {t.todayView.resumeCardTitle}
              </div>
              <div className="mt-0.5 text-xs sm:text-sm text-[#6b7280] dark:text-[#a1a1aa] tabular-nums truncate">
                {t.labels.page} {userState.lastPage}
                <span className="mx-1.5">·</span>
                {t.labels.juz} {lastJuz.number}
                <span className="mx-1.5">·</span>
                {lastSurahName}
              </div>
            </div>
          </div>
          <ArrowUpRight className="w-5 h-5 text-[#128c5c] dark:text-[#55e6a5] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onOpenCourse(userState.lastPage)}
          className="w-full flex items-center justify-between gap-4 p-5 rounded-2xl border border-[#9a7b3b]/35 dark:border-[#c9a85d]/35 bg-[#ffffff] dark:bg-[#1f1f1f] hover:border-[#9a7b3b] transition-colors text-start cursor-pointer"
        >
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-[#9a7b3b] text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-base font-semibold text-[#141414] dark:text-[#f2f2f2]">
                {t.courseView.tabTaklit}
              </div>
              <div className="mt-0.5 text-xs sm:text-sm text-[#6b7280] dark:text-[#a1a1aa] truncate">
                {t.courseView.subtitle}
              </div>
            </div>
          </div>
          <ArrowUpRight className="w-5 h-5 text-[#9a7b3b] dark:text-[#e6cb86] shrink-0" />
        </button>
      </div>

      {/* Streak + Daily Hifz Set */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-4 p-5 rounded-2xl border border-[#e5e7eb] dark:border-[#2a2a2a] bg-[#ffffff] dark:bg-[#1f1f1f] flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#9a7b3b]/14 dark:bg-[#d6b66f]/15 text-[#8d6e2c] dark:text-[#e3c57b] flex items-center justify-center shrink-0">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-[#6b7280] dark:text-[#9ca3af]">
              {t.todayView.streakLabel}
            </div>
            <div className="text-2xl font-semibold tabular-nums text-[#141414] dark:text-[#f2f2f2]">
              {streak} <span className="text-sm font-normal text-[#6b7280]">{t.todayView.streakUnit}</span>
            </div>
            {streak === 0 && (
              <div className="text-[11px] text-[#6b7280] dark:text-[#9ca3af]">
                {t.todayView.startStreak}
              </div>
            )}
          </div>
        </div>

        <div className="md:col-span-8 p-5 rounded-2xl border border-[#e5e7eb] dark:border-[#2a2a2a] bg-[#ffffff] dark:bg-[#1f1f1f] flex flex-col justify-between gap-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#141414] dark:text-[#f2f2f2]">
                {t.todayView.dailyGoalTitle}
              </h2>
              <p className="text-xs text-[#6b7280] dark:text-[#9ca3af] mt-0.5">
                {t.todayView.dailyGoalSubtitle}
              </p>
            </div>
            <span className="text-sm font-semibold tabular-nums text-[#128c5c] dark:text-[#55e6a5]">
              {todayCount} / {goal}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {Array.from({ length: goal }).map((_, i) => {
              const done = i < todayCount;
              return (
                <span
                  key={i}
                  aria-hidden="true"
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors ${
                    done
                      ? 'border-[#9a7b3b] bg-[#9a7b3b]/15 text-[#8a6b28] dark:text-[#e6cb86]'
                      : 'border-[#e5e7eb] dark:border-[#2e2e2e] bg-[#f5f6f7] dark:bg-[#1e1e1e] text-[#adb9b3] dark:text-[#3f594f]'
                  }`}
                >
                  <Star className={`w-4 h-4 ${done ? 'fill-current' : ''}`} />
                </span>
              );
            })}
            <button
              type="button"
              onClick={() => onOpenPage(userState.lastPage, false)}
              className="ms-auto px-4 py-2 rounded-lg bg-[#55e6a5] dark:bg-[#55e6a5] text-[#092117] dark:text-[#092117] text-xs sm:text-sm font-medium hover:bg-[#1eb076] cursor-pointer whitespace-nowrap"
            >
              {t.todayView.openMedina}
            </button>
          </div>
        </div>
      </div>

      {/* Weak Spots, Tajweed Correction & Offline Hub Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={onOpenMistakes}
          className="p-5 rounded-2xl border border-[#e5e7eb] dark:border-[#2a2a2a] bg-[#ffffff] dark:bg-[#1f1f1f] hover:border-[#dc2626]/50 transition-colors flex items-center justify-between gap-4 text-start cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#dc2626]/10 dark:bg-[#ef4444]/15 text-[#dc2626] dark:text-[#f87171] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#141414] dark:text-[#f2f2f2]">
                {t.todayView.weakSpotsCardTitle}
              </div>
              <div className="text-xs text-[#6b7280] dark:text-[#9ca3af] tabular-nums mt-0.5">
                {openMistakes} {t.todayView.weakSpotsCount}
              </div>
            </div>
          </div>
          <ArrowUpRight className="w-4 h-4 text-[#6c7d77] shrink-0" />
        </button>

        {onOpenTajweed && (
          <button
            type="button"
            onClick={onOpenTajweed}
            className="p-5 rounded-2xl border border-[#0b5a8a]/25 dark:border-[#6bc5f8]/25 bg-[#ffffff] dark:bg-[#1f1f1f] hover:border-[#0b5a8a] dark:hover:border-[#6bc5f8] transition-colors flex items-center justify-between gap-4 text-start cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#0b5a8a]/10 dark:bg-[#6bc5f8]/15 text-[#0b5a8a] dark:text-[#6bc5f8] flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#141414] dark:text-[#f2f2f2]">
                  {language === 'ug'
                    ? 'تەجۋىد تۈزىتىش'
                    : language === 'ar'
                      ? 'تصحيح التجويد'
                      : language === 'en'
                        ? 'Tajweed Correction'
                        : 'Tecvit Düzeltme'}
                </div>
                <div className="text-xs text-[#6b7280] dark:text-[#9ca3af] mt-0.5 truncate">
                  {t.labels.qalqalah} · {t.labels.ghunnah} · {t.labels.madd}
                </div>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-[#0b5a8a] dark:text-[#6bc5f8] shrink-0" />
          </button>
        )}

        <div className="p-5 rounded-2xl border border-[#e5e7eb] dark:border-[#2a2a2a] bg-[#ffffff] dark:bg-[#1f1f1f] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center gap-3.5 text-start cursor-pointer group"
            >
              <div className="w-10 h-10 rounded-xl bg-[#26c485]/10 dark:bg-[#55e6a5]/15 text-[#128c5c] dark:text-[#55e6a5] flex items-center justify-center shrink-0">
                <HardDrive className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#141414] dark:text-[#f2f2f2] group-hover:text-[#128c5c] dark:group-hover:text-[#55e6a5]">
                  {t.todayView.offlineHubTitle}
                </div>
                <div className="text-xs text-[#6b7280] dark:text-[#9ca3af] tabular-nums mt-0.5">
                  {offlineStats.cachedUniquePages} / 604 {t.labels.pages} · {offlineStats.cachedAudioCount} mp3
                </div>
              </div>
            </button>
            <PWAInstallButton t={t} compact />
          </div>
        </div>
      </div>
      {/* Frequently Read Surahs & Quick Jump Shortcuts */}
      <div className="rounded-2xl border border-[#e5e7eb] dark:border-[#2a2a2a] bg-[#ffffff] dark:bg-[#1f1f1f] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0d4e38]/10 dark:bg-[#55e6a5]/15 text-[#0d4e38] dark:text-[#55e6a5] flex items-center justify-center shrink-0">
              <BookOpen className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-[#141414] dark:text-[#f2f2f2] truncate">
                {language === 'ug'
                  ? 'تېز زىيارەت · كۆپ ئوقۇلىدىغان سۈرىلەر'
                  : language === 'ar'
                    ? 'وصول سريع · السور الأكثر قراءة'
                    : language === 'en'
                      ? 'Quick Access · Popular Surahs'
                      : 'Hızlı Erişim · Sık Okunan Sureler'}
              </h2>
              <p className="text-[11.5px] text-[#6b7280] dark:text-[#a1a1aa] truncate">
                {language === 'ug'
                  ? 'بىر چېكىش بىلەن لازىملىق سۈرىگە ئۆتۈڭ'
                  : language === 'ar'
                    ? 'انتقل مباشرة إلى السورة بنقرة واحدة'
                    : language === 'en'
                      ? 'Jump directly to frequently read pages in one tap'
                      : 'Tek dokunuşla sık okunan sure ve bölümlere gidin'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenPage(userState.lastPage, false)}
              className="px-3 py-1.5 rounded-lg border border-[#d1d5db] dark:border-[#3f3f46] text-[#141414] dark:text-[#f2f2f2] text-xs font-medium hover:bg-black/4 dark:hover:bg-white/6 transition-colors cursor-pointer whitespace-nowrap tabular-nums"
            >
              {language === 'ug'
                ? `${userState.lastPage}-بەت`
                : language === 'ar'
                  ? `ص ${userState.lastPage}`
                  : language === 'en'
                    ? `Page ${userState.lastPage}`
                    : `Sayfa ${userState.lastPage}`}
            </button>
            <button
              type="button"
              onClick={() => onOpenPage(userState.lastPage, true)}
              className="px-3 py-1.5 rounded-lg bg-[#0d4e38] dark:bg-[#55e6a5] text-white dark:text-[#092117] text-xs font-semibold hover:opacity-92 transition-opacity cursor-pointer whitespace-nowrap"
            >
              {language === 'ug'
                ? 'يادلاش'
                : language === 'ar'
                  ? 'حفظ'
                  : language === 'en'
                    ? 'Memorize'
                    : 'Ezber'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            {
              page: 1,
              arabic: 'الفَاتِحَة',
              tr: 'Fâtiha',
              ug: 'فاتىھە',
              ar: 'الفاتحة',
              en: 'Al-Fatiha',
            },
            {
              page: 2,
              arabic: 'البَقَرَة',
              tr: 'Bakara (Başı)',
              ug: 'بەقەرە',
              ar: 'البقرة',
              en: 'Al-Baqarah',
            },
            {
              page: 42,
              arabic: 'آيَةُ الكُرْسِي',
              tr: 'Âyetel Kürsî',
              ug: 'ئايەتەل كۇرسى',
              ar: 'آية الكرسي',
              en: 'Ayat al-Kursi',
            },
            {
              page: 293,
              arabic: 'الكَهْف',
              tr: 'Kehf',
              ug: 'كەھف',
              ar: 'الكهف',
              en: 'Al-Kahf',
            },
            {
              page: 440,
              arabic: 'يسٓ',
              tr: 'Yâsîn',
              ug: 'ياسىن',
              ar: 'يس',
              en: 'Ya-Sin',
            },
            {
              page: 531,
              arabic: 'الرَّحْمَٰن',
              tr: 'Rahmân',
              ug: 'رەھمان',
              ar: 'الرحمن',
              en: 'Ar-Rahman',
            },
            {
              page: 562,
              arabic: 'المُلْك',
              tr: 'Mülk',
              ug: 'مۈلك',
              ar: 'الملك',
              en: 'Al-Mulk',
            },
            {
              page: 582,
              arabic: 'جُزْء عَمَّ',
              tr: 'Amme (30. Cüz)',
              ug: 'ئەممە (30-پارە)',
              ar: 'جزء عمّ',
              en: 'Juz Amma (30)',
            },
          ].map((item) => (
            <button
              key={`quick-${item.page}`}
              type="button"
              onClick={() => onOpenPage(item.page, false)}
              className="group min-w-0 rounded-xl border border-[#e5e7eb] dark:border-[#2e2e2e] bg-[#f9fafb] dark:bg-[#252525] hover:border-[#0d4e38]/40 dark:hover:border-[#55e6a5]/45 hover:bg-[#0d4e38]/[0.04] dark:hover:bg-[#55e6a5]/[0.07] px-3 py-2.5 text-start transition-colors cursor-pointer flex flex-col justify-between gap-1"
            >
              <div className="flex items-center justify-between gap-1 w-full min-w-0">
                <span
                  dir="rtl"
                  className="font-quran text-[18px] leading-tight text-[#141414] dark:text-[#f5f5f5] truncate"
                >
                  {item.arabic}
                </span>
                <span className="text-[10.5px] font-medium tabular-nums text-[#6b7280] dark:text-[#9ca3af] shrink-0">
                  {item.page}
                </span>
              </div>
              <span className="text-xs font-medium text-[#374151] dark:text-[#d4d4d8] group-hover:text-[#0d4e38] dark:group-hover:text-[#55e6a5] truncate">
                {item[language]}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
