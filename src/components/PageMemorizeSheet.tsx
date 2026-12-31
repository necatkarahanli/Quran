import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronsLeft,
  Eye,
  EyeOff,
  History,
  Layers,
  Mic,
  Volume2,
  X,
} from 'lucide-react';
import { MUTASHABIHAT_MAP } from '../data/mutashabihat';
import { getSurahLocalizedName } from '../data/quranIndex';
import type {
  FeedbackSettings,
  HideMode,
  Language,
  MistakeItem,
  QuranPageData,
  RecitationResult,
  StoredMistakeRecord,
} from '../types';

interface PageMemorizeSheetProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  activePage: number;
  pageData: QuranPageData | null;
  result: RecitationResult | null;
  savedMistakes: StoredMistakeRecord[];
  practiceMode: 'read' | 'memorize';
  hideMode: HideMode;
  settings: FeedbackSettings;
  onUpdateSettings: (patch: Partial<FeedbackSettings>) => void;
  onToggleMemorizeMode: (enabled: boolean) => void;
  onChangeHideMode: (mode: HideMode) => void;
  onHintNextWord: () => void;
  onHintNextAyah: () => void;
  onRevealAll: () => void;
  onHideAll: () => void;
  onHearWord: (arabicWord: string) => void;
  onStartFromAyah: (surahNumber: number, ayahNumberInSurah: number, wordId?: string) => void;
  onToggleMistakeResolved: (id: string) => void;
}

type SheetTab = 'mistakes' | 'similar' | 'controls';

export function PageMemorizeSheet({
  open,
  onClose,
  language,
  activePage,
  pageData,
  result,
  savedMistakes,
  practiceMode,
  hideMode,
  settings,
  onUpdateSettings,
  onToggleMemorizeMode,
  onChangeHideMode,
  onHintNextWord,
  onHintNextAyah,
  onRevealAll,
  onHideAll,
  onHearWord,
  onStartFromAyah,
  onToggleMistakeResolved,
}: PageMemorizeSheetProps) {
  const [tab, setTab] = useState<SheetTab>('mistakes');
  const [showResolvedPast, setShowResolvedPast] = useState(false);

  const pick = (tr: string, ug: string, ar: string, en: string) =>
    language === 'ug' ? ug : language === 'ar' ? ar : language === 'en' ? en : tr;

  const liveMistakes: MistakeItem[] = result?.mistakes ?? [];

  const pagePastMistakes = useMemo(() => {
    const matching = savedMistakes.filter((m) => m.page === activePage);
    return showResolvedPast ? matching : matching.filter((m) => !m.resolved);
  }, [activePage, savedMistakes, showResolvedPast]);

  const pageResolvedCount = useMemo(
    () => savedMistakes.filter((m) => m.page === activePage && m.resolved).length,
    [activePage, savedMistakes],
  );

  const pageSimilarItems = useMemo(() => {
    if (!pageData) return [];
    const seen = new Set<string>();
    const items: Array<{
      key: string;
      surahNumber: number;
      ayahNumberInSurah: number;
      refs: string[];
      note: string;
      arabicPreview: string;
    }> = [];
    for (const ayah of pageData.ayahs) {
      const key = `${ayah.surahNumber}:${ayah.numberInSurah}`;
      if (seen.has(key)) continue;
      const hint = MUTASHABIHAT_MAP[key];
      if (!hint) continue;
      seen.add(key);
      items.push({
        key,
        surahNumber: ayah.surahNumber,
        ayahNumberInSurah: ayah.numberInSurah,
        refs: hint.similarRefs,
        note: pick(hint.noteTr, hint.noteUg, hint.noteAr, hint.noteEn),
        arabicPreview: ayah.text,
      });
    }
    return items;
  }, [language, pageData]);

  if (!open) return null;

  const wrongCount = result?.wrongCount ?? 0;
  const skippedCount = result?.skippedCount ?? 0;
  const extraCount = result?.extraCount ?? 0;
  const isRtl = language === 'ug' || language === 'ar';

  const statusMeta = (status: 'wrong' | 'skipped' | 'extra') => {
    if (status === 'skipped') {
      return {
        label: pick('Atlandı', 'چۈشۈپ قالغان', 'محذوفة', 'Skipped'),
        cls: 'bg-[#eab308]/15 text-[#92400e] dark:text-[#fde047] border-[#eab308]/35',
      };
    }
    if (status === 'extra') {
      return {
        label: pick('Fazladan', 'ئارتۇق', 'زائدة', 'Extra'),
        cls: 'bg-[#7c3aed]/12 text-[#6d28d9] dark:text-[#c4b5fd] border-[#7c3aed]/30',
      };
    }
    return {
      label: pick('Yanlış', 'خاتا', 'خطأ', 'Wrong'),
      cls: 'bg-[#ef4444]/12 text-[#b91c1c] dark:text-[#fca5a5] border-[#ef4444]/35',
    };
  };

  const renderToggle = (checked: boolean, onToggle: () => void, label: string) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`relative inline-flex h-[26px] w-[46px] shrink-0 items-center rounded-full transition-colors cursor-pointer ${
        checked ? 'bg-[#10b981] dark:bg-[#55e6a5]' : 'bg-[#d4d4d8] dark:bg-[#3f3f46]'
      }`}
    >
      <span
        className={`inline-block h-[20px] w-[20px] transform rounded-full bg-white shadow transition-transform ${
          checked ? (isRtl ? '-translate-x-[23px]' : 'translate-x-[23px]') : isRtl ? '-translate-x-[3px]' : 'translate-x-[3px]'
        }`}
      />
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[600px] max-h-[82vh] flex flex-col rounded-t-[26px] bg-[#f8f9fa] dark:bg-[#171719] text-[#111111] dark:text-[#f5f5f5] border-t border-black/10 dark:border-white/10 shadow-2xl overflow-hidden"
      >
        {/* Drag handle & Header */}
        <div className="px-4 pt-2.5 pb-3 border-b border-black/8 dark:border-white/10 bg-white dark:bg-[#1e1e21] shrink-0">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-black/15 dark:bg-white/20" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#10b981]/14 dark:bg-[#55e6a5]/16 text-[#059669] dark:text-[#55e6a5] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-[16px] font-bold leading-tight truncate">
                  {pick(
                    `Sayfa ${activePage} · Ezber Hataları`,
                    `${activePage}-بەت · يادلاش خاتالىقلىرى`,
                    `صفحة ${activePage} · أخطاء الحفظ`,
                    `Page ${activePage} · Memorization Errors`,
                  )}
                </h2>
                <p className="text-[12px] text-[#6b7280] dark:text-[#a1a1aa] truncate">
                  {pick(
                    'Ezber Hata Tespiti ve Gelişmiş Ezber Modu',
                    'يادلاش خاتالىق تەكشۈرۈش ۋە يۇقىرى دەرىجىلىك ھالەت',
                    'كشف أخطاء الحفظ ووضع الحفظ المتقدم',
                    'Mistake detection & advanced memorization',
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={pick('Kapat', 'تاقاش', 'إغلاق', 'Close')}
              className="w-8 h-8 rounded-full bg-black/6 dark:bg-white/10 flex items-center justify-center hover:bg-black/12 dark:hover:bg-white/18 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 3 Clean Tabs */}
          <div className="mt-3 grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#eceef0] dark:bg-[#27272b]">
            <button
              type="button"
              onClick={() => setTab('mistakes')}
              className={`py-1.5 px-2 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'mistakes'
                  ? 'bg-white dark:bg-[#34343a] text-[#111111] dark:text-white shadow-xs'
                  : 'text-[#6b7280] dark:text-[#a1a1aa]'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{pick('Hatalar', 'خاتالىقلار', 'الأخطاء', 'Errors')}</span>
              {(liveMistakes.length + pagePastMistakes.length) > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-[#ef4444] text-white leading-tight">
                  {liveMistakes.length + pagePastMistakes.filter((m) => !m.resolved).length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('similar')}
              className={`py-1.5 px-2 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'similar'
                  ? 'bg-white dark:bg-[#34343a] text-[#111111] dark:text-white shadow-xs'
                  : 'text-[#6b7280] dark:text-[#a1a1aa]'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{pick('Benzerler', 'ئوخشاشلار', 'المتشابهات', 'Similar')}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('controls')}
              className={`py-1.5 px-2 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'controls'
                  ? 'bg-white dark:bg-[#34343a] text-[#111111] dark:text-white shadow-xs'
                  : 'text-[#6b7280] dark:text-[#a1a1aa]'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{pick('Ezber Modu', 'يادلاش ھالىتى', 'وضع الحفظ', 'Mode')}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {tab === 'mistakes' && (
            <>
              {/* Live Summary Strip: Wrong / Skipped / Extra */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-white dark:bg-[#222226] border border-[#ef4444]/25 p-2.5 text-center">
                  <div className="text-xl font-bold text-[#dc2626] dark:text-[#f87171] tabular-nums leading-none">
                    {wrongCount}
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-[#6b7280] dark:text-[#a1a1aa]">
                    {pick('Yanlış', 'خاتا', 'خطأ', 'Wrong')}
                  </div>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#222226] border border-[#eab308]/30 p-2.5 text-center">
                  <div className="text-xl font-bold text-[#b45309] dark:text-[#fde047] tabular-nums leading-none">
                    {skippedCount}
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-[#6b7280] dark:text-[#a1a1aa]">
                    {pick('Atlanan', 'چۈشۈپ قالغان', 'محذوفة', 'Skipped')}
                  </div>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#222226] border border-[#7c3aed]/25 p-2.5 text-center">
                  <div className="text-xl font-bold text-[#7c3aed] dark:text-[#c4b5fd] tabular-nums leading-none">
                    {extraCount}
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-[#6b7280] dark:text-[#a1a1aa]">
                    {pick('Fazladan', 'ئارتۇق', 'زائدة', 'Extra')}
                  </div>
                </div>
              </div>

              {/* Current Live Session Mistakes */}
              <section className="space-y-2">
                <h3 className="text-[12px] font-bold uppercase tracking-wide text-[#6b7280] dark:text-[#a1a1aa]">
                  {pick('Bu Oturumdaki Hatalar', 'بۇ قېتىمقى خاتالىقلار', 'أخطاء هذه الجلسة', 'Current Session Errors')}
                </h3>
                {liveMistakes.length === 0 ? (
                  <div className="rounded-xl bg-white dark:bg-[#222226] border border-black/6 dark:border-white/8 p-4 text-center text-[13px] text-[#6b7280] dark:text-[#a1a1aa]">
                    {result
                      ? pick(
                          'Tebrikler! Bu okumada hata bulunmadı.',
                          'تەبرىكلەيمىز! بۇ قىرائەتتە خاتالىق يوق.',
                          'ممتاز! لا توجد أخطاء في هذه التلاوة.',
                          'Great! No mistakes detected in this recitation.',
                        )
                      : pick(
                          'Mikrofona basıp okumaya başlayın; hatalarınız burada anlık listelenir.',
                          'مىكروفوننى بېسىپ ئوقۇڭ؛ خاتالىقلار بۇ يەردە دەرھال كۆرىنىدۇ.',
                          'اضغط الميكروفون وابدأ التلاوة لتظهر الأخطاء هنا فوراً.',
                          'Tap the microphone and recite; mistakes appear here live.',
                        )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {liveMistakes.map((m) => {
                      const meta = statusMeta(m.status);
                      const targetWordId = `${m.surahNumber}:${m.ayahNumberInSurah}:${m.wordIndex}`;
                      return (
                        <div
                          key={m.id}
                          className="rounded-xl bg-white dark:bg-[#222226] border border-black/8 dark:border-white/10 p-3 flex flex-col gap-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.cls}`}
                                >
                                  {meta.label}
                                </span>
                                <span className="text-[11px] font-medium text-[#6b7280] dark:text-[#a1a1aa]">
                                  {getSurahLocalizedName(m.surahNumber, language)} · {m.ayahNumberInSurah}
                                </span>
                              </div>
                              <div className="mt-1.5 flex items-baseline gap-2.5 flex-wrap" dir="rtl">
                                {m.expectedText && (
                                  <span className="font-quran text-[24px] leading-snug text-[#111111] dark:text-white">
                                    {m.expectedText}
                                  </span>
                                )}
                                {m.spokenText && (
                                  <span className="text-[13px] text-[#dc2626] dark:text-[#fca5a5] line-through">
                                    {m.spokenText}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {m.expectedText && (
                              <button
                                type="button"
                                onClick={() => onHearWord(m.expectedText)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold bg-[#10b981]/12 text-[#059669] dark:text-[#55e6a5] hover:bg-[#10b981]/20 cursor-pointer"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                                {pick('Dinle', 'ئاڭلاش', 'استمع', 'Listen')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onStartFromAyah(
                                  m.surahNumber,
                                  m.ayahNumberInSurah,
                                  m.status === 'extra' ? undefined : targetWordId,
                                );
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer"
                            >
                              <Mic className="w-3.5 h-3.5" />
                              {pick('Buradan Çalış', 'مۇشۇ يەردىن مەشىق', 'تمرن من هنا', 'Practice Here')}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Saved Past Mistakes on This Page */}
              <section className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[12px] font-bold uppercase tracking-wide text-[#6b7280] dark:text-[#a1a1aa] flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" />
                    {pick('Geçmiş Hatalarım (Bu Sayfa)', 'ئىلگىرىكى خاتالىقلار (بۇ بەت)', 'أخطائي السابقة (هذه الصفحة)', 'Past Errors (This Page)')}
                  </h3>
                  {pageResolvedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowResolvedPast((v) => !v)}
                      className="text-[11px] font-semibold text-[#059669] dark:text-[#55e6a5] cursor-pointer"
                    >
                      {showResolvedPast
                        ? pick('Öğrenilenleri Gizle', 'ئۆگەنگەنلەرنى يوشۇرۇش', 'إخفاء المتقنة', 'Hide Learned')
                        : pick(`Öğrenilenler (${pageResolvedCount})`, `ئۆگەنگەن (${pageResolvedCount})`, `متقنة (${pageResolvedCount})`, `Learned (${pageResolvedCount})`)}
                    </button>
                  )}
                </div>

                {pagePastMistakes.length === 0 ? (
                  <div className="rounded-xl bg-white dark:bg-[#222226] border border-black/6 dark:border-white/8 p-3.5 text-[12.5px] text-[#6b7280] dark:text-[#a1a1aa] text-center">
                    {pick(
                      'Bu sayfada kayıtlı açık geçmiş hata yok.',
                      'بۇ بەتتە خاتىرىلەنگەن ئوچۇق خاتالىق يوق.',
                      'لا توجد أخطاء سابقة مسجلة في هذه الصفحة.',
                      'No unresolved past errors saved for this page.',
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {pagePastMistakes.map((m) => {
                      const meta = statusMeta(m.status);
                      const wordId = `${m.surahNumber}:${m.ayahNumberInSurah}:${m.wordIndex}`;
                      return (
                        <div
                          key={m.id}
                          className={`rounded-xl bg-white dark:bg-[#222226] border border-black/8 dark:border-white/10 p-3 space-y-2 ${
                            m.resolved ? 'opacity-65' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.cls}`}>
                                {meta.label}
                              </span>
                              <span className="text-[11px] font-medium text-[#6b7280] dark:text-[#a1a1aa]">
                                {getSurahLocalizedName(m.surahNumber, language)} · {m.ayahNumberInSurah}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onToggleMistakeResolved(m.id)}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                                m.resolved
                                  ? 'bg-[#10b981]/18 text-[#059669] dark:text-[#55e6a5]'
                                  : 'bg-black/6 dark:bg-white/10 text-[#374151] dark:text-[#e4e4e7] hover:bg-[#10b981]/15'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {m.resolved
                                ? pick('Öğrenildi', 'ئۆگىنىلدى', 'تم الإتقان', 'Learned')
                                : pick('Öğrendim', 'ئۆگەندىم', 'أتقنتها', 'Mark Learned')}
                            </button>
                          </div>
                          <div className="flex items-baseline gap-2.5 flex-wrap" dir="rtl">
                            {m.expectedText && (
                              <span className="font-quran text-[23px] leading-snug text-[#111111] dark:text-white">
                                {m.expectedText}
                              </span>
                            )}
                            {m.spokenText && (
                              <span className="text-[12.5px] text-[#dc2626] dark:text-[#fca5a5] line-through">
                                {m.spokenText}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {m.expectedText && (
                              <button
                                type="button"
                                onClick={() => onHearWord(m.expectedText)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold bg-[#10b981]/12 text-[#059669] dark:text-[#55e6a5] cursor-pointer"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                                {pick('Dinle', 'ئاڭلاش', 'استمع', 'Listen')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onStartFromAyah(
                                  m.surahNumber,
                                  m.ayahNumberInSurah,
                                  m.status === 'extra' ? undefined : wordId,
                                );
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold bg-[#111111] dark:bg-white text-white dark:text-[#111111] cursor-pointer"
                            >
                              <Mic className="w-3.5 h-3.5" />
                              {pick('Yeniden Çalış', 'قايتا مەشىق', 'أعد التمرين', 'Retry')}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}

          {tab === 'similar' && (
            <div className="space-y-3">
              <div className="rounded-xl bg-white dark:bg-[#222226] border border-black/8 dark:border-white/10 p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold">
                    {pick(
                      'Karıştırılan benzer ifadeleri vurgula',
                      'ئوخشاش ئىپادىلەرنى گەۋدىلەندۈرۈش',
                      'تمييز العبارات المتشابهة',
                      'Highlight similar phrases',
                    )}
                  </div>
                  <div className="text-[12px] text-[#6b7280] dark:text-[#a1a1aa]">
                    {pick(
                      'Benzer ayetleri (Müteşabihat) mushaf üzerinde mavi çizgiyle işaretler.',
                      'ئوخشاش ئايەتلەرنى مۇسھەپتە كۆك سىزىق بىلەن كۆرسىتىدۇ.',
                      'يُظهر الآيات المتشابهة بخط أزرق على المصحف.',
                      'Underlines similar phrases on the Mushaf in blue.',
                    )}
                  </div>
                </div>
                {renderToggle(
                  settings.highlightSimilarPhrases,
                  () => onUpdateSettings({ highlightSimilarPhrases: !settings.highlightSimilarPhrases }),
                  pick('Benzer ifadeler', 'ئوخشاش ئىپادىلەر', 'المتشابهات', 'Similar phrases'),
                )}
              </div>

              {pageSimilarItems.length === 0 ? (
                <div className="rounded-xl bg-white dark:bg-[#222226] border border-black/6 dark:border-white/8 p-5 text-center text-[13px] text-[#6b7280] dark:text-[#a1a1aa]">
                  {pick(
                    'Bu sayfada kayıtlı benzer ayet (Müteşabihat) notu bulunmuyor.',
                    'بۇ بەتتە خاتىرىلەنگەن ئوخشاش ئايەت ئىزاھى يوق.',
                    'لا توجد ملاحظات متشابهات مسجلة لهذه الصفحة.',
                    'No similar verse notes recorded for this page.',
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {pageSimilarItems.map((item) => (
                    <div
                      key={item.key}
                      className="rounded-xl bg-white dark:bg-[#222226] border border-[#3b82f6]/25 p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[12px] font-bold text-[#1d4ed8] dark:text-[#93c5fd]">
                          {getSurahLocalizedName(item.surahNumber, language)} · {item.ayahNumberInSurah}
                        </span>
                        <div className="flex items-center gap-1 flex-wrap">
                          {item.refs.map((r) => (
                            <span
                              key={r}
                              className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#3b82f6]/12 text-[#1d4ed8] dark:text-[#93c5fd]"
                            >
                              {r}
                            </span>
                          ))}
                        </div>
                      </div>
                      <p className="text-[12.5px] leading-relaxed text-[#374151] dark:text-[#d4d4d8]">
                        {item.note}
                      </p>
                      <p dir="rtl" className="font-quran text-[20px] leading-loose text-[#111111] dark:text-[#f5f5f5]">
                        {item.arabicPreview}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'controls' && (
            <div className="space-y-4">
              {/* Advanced Memorization Mode */}
              <section className="rounded-2xl bg-white dark:bg-[#222226] border border-black/8 dark:border-white/10 overflow-hidden divide-y divide-black/6 dark:divide-white/8">
                <div className="px-4 py-3 bg-[#10b981]/8 dark:bg-[#55e6a5]/10">
                  <h3 className="text-[13px] font-bold text-[#059669] dark:text-[#55e6a5]">
                    {pick('Gelişmiş Ezber Modu', 'يۇقىرى دەرىجىلىك يادلاش ھالىتى', 'وضع الحفظ المتقدم', 'Advanced Memorization Mode')}
                  </h3>
                  <p className="text-[11.5px] text-[#4b5563] dark:text-[#a1a1aa]">
                    {pick(
                      'Ayetleri gizleyerek çalışın; okudukça kelimeler otomatik açılır.',
                      'ئايەتلەرنى يوشۇرۇپ مەشىق قىلىڭ؛ ئوقۇغانسېرى ئاپتوماتىك كۆرىنىدۇ.',
                      'تدرّب بإخفاء الآيات وتظهر تلقائياً أثناء التلاوة.',
                      'Hide verses while practicing; words reveal as you recite.',
                    )}
                  </p>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-[14px] font-medium">
                    {pick('Ayetleri gizle', 'ئايەتلەرنى يوشۇرۇش', 'إخفاء الآيات', 'Hide verses')}
                  </span>
                  {renderToggle(
                    practiceMode === 'memorize' && hideMode !== 'none',
                    () => onToggleMemorizeMode(!(practiceMode === 'memorize' && hideMode !== 'none')),
                    pick('Ayetleri gizle', 'ئايەتلەرنى يوشۇرۇش', 'إخفاء الآيات', 'Hide verses'),
                  )}
                </div>

                {practiceMode === 'memorize' && (
                  <div className="px-4 py-2.5 flex items-center gap-1.5 flex-wrap">
                    {(
                      [
                        { id: 'blocks', label: pick('Blok', 'بۆلەك', 'مربعات', 'Blocks') },
                        { id: 'lines', label: pick('Satır', 'قۇر', 'أسطر', 'Lines') },
                        { id: 'blur', label: pick('Bulanık', 'تۇتۇق', 'ضبابي', 'Blur') },
                        { id: 'first-letter', label: pick('İlk Harf', 'باش ھەرپ', 'أول حرف', 'First Letter') },
                      ] as Array<{ id: HideMode; label: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onChangeHideMode(m.id)}
                        className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer ${
                          hideMode === m.id
                            ? 'bg-[#10b981] text-white dark:bg-[#55e6a5] dark:text-[#042417]'
                            : 'bg-black/6 dark:bg-white/10 text-[#374151] dark:text-[#d4d4d8]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="px-4 py-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (practiceMode !== 'memorize') onToggleMemorizeMode(true);
                      onHintNextWord();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#10b981]/12 text-[#059669] dark:text-[#55e6a5] text-[12.5px] font-semibold cursor-pointer hover:bg-[#10b981]/20"
                  >
                    <ChevronLeft className="w-4 h-4 shrink-0" />
                    <span className="truncate">{pick('Sonraki Kelime', 'كېيىنكى سۆز', 'الكلمة التالية', 'Peek Next Word')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (practiceMode !== 'memorize') onToggleMemorizeMode(true);
                      onHintNextAyah();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#10b981]/12 text-[#059669] dark:text-[#55e6a5] text-[12.5px] font-semibold cursor-pointer hover:bg-[#10b981]/20"
                  >
                    <ChevronsLeft className="w-4 h-4 shrink-0" />
                    <span className="truncate">{pick('Sonraki Ayet', 'كېيىنكى ئايەت', 'الآية التالية', 'Peek Next Ayah')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onRevealAll}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-black/5 dark:bg-white/8 text-[12px] font-semibold cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    {pick('Tümünü Göster', 'ھەممىنى كۆرسىتىش', 'إظهار الكل', 'Reveal All')}
                  </button>
                  <button
                    type="button"
                    onClick={onHideAll}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-black/5 dark:bg-white/8 text-[12px] font-semibold cursor-pointer"
                  >
                    <EyeOff className="w-3.5 h-3.5 shrink-0" />
                    {pick('Tümünü Gizle', 'ھەممىنى يوشۇرۇش', 'إخفاء الكل', 'Hide All')}
                  </button>
                </div>

                <div className="px-4 py-2.5 flex items-center gap-2 text-[12px] text-[#059669] dark:text-[#55e6a5]">
                  <Check className="w-4 h-4 shrink-0" />
                  {pick(
                    'Ayetler okudukça otomatik olarak görünür.',
                    'ئايەتلەر ئوقۇغانسېرى ئاپتوماتىك كۆرىنىدۇ.',
                    'تظهر الآيات تلقائياً كلما قرأتها.',
                    'Verses reveal automatically as you recite.',
                  )}
                </div>
              </section>

              {/* Mistake Detection Settings */}
              <section className="rounded-2xl bg-white dark:bg-[#222226] border border-black/8 dark:border-white/10 overflow-hidden divide-y divide-black/6 dark:divide-white/8">
                <div className="px-4 py-3 bg-[#111111]/[0.03] dark:bg-white/[0.04]">
                  <h3 className="text-[13px] font-bold">
                    {pick('Ezber Hata Tespiti', 'يادلاش خاتالىق تەكشۈرۈش', 'كشف أخطاء الحفظ', 'Mistake Detection')}
                  </h3>
                </div>

                <div className="px-4 py-2.5 flex items-center gap-2 text-[13px]">
                  <CheckCircle2 className="w-4 h-4 text-[#10b981] shrink-0" />
                  <span>
                    {pick(
                      'Yanlış, atlanan ve fazladan okunan kelimeler',
                      'خاتا، چۈشۈپ قالغان ۋە ئارتۇق ئوقۇلغان سۆزلەر',
                      'الكلمات الخاطئة والمحذوفة والزائدة',
                      'Wrong, skipped, and extra words',
                    )}
                  </span>
                </div>

                <div className="px-4 py-2.5 flex items-center gap-2 text-[13px]">
                  <CheckCircle2 className="w-4 h-4 text-[#ef4444] shrink-0" />
                  <span>
                    {pick(
                      'Hatalı kelimeyi kırmızıyla gör',
                      'خاتا سۆزنى قىزىل رەڭدە كۆرۈش',
                      'تمييز الكلمة الخاطئة بالأحمر',
                      'Highlight mistaken word in red',
                    )}
                  </span>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-[13.5px]">
                    {pick('Hareke hataları', 'ھەرىكە خاتالىقلىرى', 'أخطاء الحركات', 'Vowel (harakat) errors')}
                  </span>
                  {renderToggle(
                    Boolean(settings.detectHarakatErrors),
                    () => onUpdateSettings({ detectHarakatErrors: !settings.detectHarakatErrors }),
                    pick('Hareke hataları', 'ھەرىكە خاتالىقلىرى', 'أخطاء الحركات', 'Harakat errors'),
                  )}
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-[13.5px]">
                    {pick('Titreşimle uyarıl', 'تىترەش بىلەن ئاگاھلاندۇرۇش', 'تنبيه بالاهتزاز', 'Vibration alert')}
                  </span>
                  {renderToggle(
                    settings.hapticAlert,
                    () => onUpdateSettings({ hapticAlert: !settings.hapticAlert }),
                    pick('Titreşimle uyarıl', 'تىترەش بىلەن ئاگاھلاندۇرۇش', 'تنبيه بالاهتزاز', 'Vibration alert'),
                  )}
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-[13.5px]">
                    {pick('Sesli uyarı al', 'ئاۋازلىق ئاگاھلاندۇرۇش', 'تنبيه صوتي', 'Sound alert')}
                  </span>
                  {renderToggle(
                    settings.soundAlert,
                    () => onUpdateSettings({ soundAlert: !settings.soundAlert }),
                    pick('Sesli uyarı al', 'ئاۋازلىق ئاگاھلاندۇرۇش', 'تنبيه صوتي', 'Sound alert'),
                  )}
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-[13.5px]">
                    {pick('Tecvid hassasiyeti (%80)', 'تەجۋىد سەزگۈرلۈكى (%80)', 'دقة التجويد (80%)', 'Strict Tajweed (80%)')}
                  </span>
                  {renderToggle(
                    Boolean(settings.tajweedStrictPass),
                    () => onUpdateSettings({ tajweedStrictPass: !settings.tajweedStrictPass }),
                    pick('Tecvid hassasiyeti', 'تەجۋىد سەزگۈرلۈكى', 'دقة التجويد', 'Strict Tajweed'),
                  )}
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-[13.5px]">
                    {pick('Sıkı Hıfz (sıfır tolerans)', 'قاتتىق ھىفظ ھالىتى', 'حفظ صارم', 'Strict Hifz Mode')}
                  </span>
                  {renderToggle(
                    settings.examStrictMode,
                    () => onUpdateSettings({ examStrictMode: !settings.examStrictMode }),
                    pick('Sıkı Hıfz', 'قاتتىق ھىفظ', 'حفظ صارم', 'Strict Hifz'),
                  )}
                </div>
              </section>

              <p className="px-1 text-[11.5px] leading-relaxed text-[#6b7280] dark:text-[#9ca3af]">
                {pick(
                  'Tecvid hatası tespiti henüz tam otomatik desteklenmemektedir; %80 hassasiyet moduyla harf doğruluğunu artırabilirsiniz.',
                  'تەجۋىد خاتالىقىنى ئاپتوماتىك بايقاش تېخى تولۇق قوللانمايدۇ؛ %80 ھالىتى بىلەن ھەرپ توغرىلىقىنى ئاشۇرالايسىز.',
                  'كشف أخطاء التجويد تلقائياً قيد التطوير؛ يمكنك استخدام وضع الدقة 80% لتدقيق الحروف.',
                  'Automatic Tajweed rule error detection is still evolving; enable 80% strict mode for tighter letter checking.',
                )}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
