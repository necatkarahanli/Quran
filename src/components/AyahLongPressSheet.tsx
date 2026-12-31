import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Languages,
  Loader2,
  PlayCircle,
  Share2,
  X,
} from 'lucide-react';
import { getSurahLocalizedName, getSurahMeta, toArabicDigits } from '../data/quranIndex';
import {
  TAFSIR_EDITIONS_BY_LANG,
  fetchAyahArabicText,
  fetchAyahTafsir,
  fetchAyahTranslation,
  formatAyahShareText,
} from '../services/ayahInsightsApi';
import { toMadina1405Text } from '../utils/madina1405Glyphs';
import type { Language } from '../types';

export interface AyahLongPressTarget {
  surahNumber: number;
  ayahNumberInSurah: number;
  wordId?: string;
  wordText?: string;
  arabicText?: string;
  cachedTranslation?: string;
}

type SheetView = 'menu' | 'translation' | 'tafsir';

interface AyahLongPressSheetProps {
  target: AyahLongPressTarget | null;
  language: Language;
  onClose: () => void;
  onStartFromAyah?: (surahNumber: number, ayahNumberInSurah: number, wordId?: string) => void;
}

interface CopyBundle {
  translation: string;
  translationDesc: string;
  tafsir: string;
  tafsirDesc: string;
  copyShare: string;
  copyShareDesc: string;
  copyBtn: string;
  copiedBtn: string;
  shareBtn: string;
  back: string;
  close: string;
  loading: string;
  loadError: string;
  retry: string;
  ayahWord: string;
  startFromHere: string;
  startFromHereDesc: string;
  startFromWordDesc: string;
}

const SHEET_COPY: Record<Language, CopyBundle> = {
  tr: {
    translation: 'Tercüme',
    translationDesc: 'Diyanet İşleri meali ile ayetin anlamı',
    tafsir: 'Tefsir',
    tafsirDesc: 'El-Muhtasar, Es-Sa‘dî ve İbn Kesîr tefsirleri',
    copyShare: 'Kopyala / Paylaş',
    copyShareDesc: 'Ayeti ve tercümesini kopyala veya paylaş',
    copyBtn: 'Kopyala',
    copiedBtn: 'Kopyalandı',
    shareBtn: 'Paylaş',
    back: 'Seçenekler',
    close: 'Kapat',
    loading: 'Yükleniyor…',
    loadError: 'İçerik yüklenemedi. İnternet bağlantınızı kontrol edin.',
    retry: 'Tekrar Dene',
    ayahWord: 'Ayet',
    startFromHere: 'Buradan Ezbere Başla',
    startFromHereDesc: 'Canlı mikrofon takibini bu ayetten başlat',
    startFromWordDesc: 'Canlı takibi seçilen kelimeden başlat',
  },
  ug: {
    translation: 'تەرجىمە',
    translationDesc: 'مۇھەممەد سالىھ تەرجىمىسى',
    tafsir: 'تەفسىر',
    tafsirDesc: 'ئۇيغۇرچە مۇختەسەر تەفسىرى',
    copyShare: 'كۆچۈرۈش / ھەمبەھىرلەش',
    copyShareDesc: 'ئايەت ۋە تەرجىمىسىنى كۆچۈرۈش ياكى ھەمبەھىرلەش',
    copyBtn: 'كۆچۈرۈش',
    copiedBtn: 'كۆچۈرۈلدى',
    shareBtn: 'ھەمبەھىرلەش',
    back: 'تاللاشلار',
    close: 'تاقاش',
    loading: 'يۈكلىنىۋاتىدۇ…',
    loadError: 'مەزمۇن يۈكلەنمىدى. تور ئۇلىنىشىنى تەكشۈرۈڭ.',
    retry: 'قايتا سىناش',
    ayahWord: 'ئايەت',
    startFromHere: 'مۇشۇ يەردىن يادلاشنى باشلاش',
    startFromHereDesc: 'جانلىق مىكروفون كۆزىتىشىنى بۇ ئايەتتىن باشلاش',
    startFromWordDesc: 'جانلىق كۆزىتىشنى تاللانغان كەلىمىدىن باشلاش',
  },
  ar: {
    translation: 'الترجمة / المعنى',
    translationDesc: 'معنى الآية الميسّر',
    tafsir: 'التفسير',
    tafsirDesc: 'الميسّر، المختصر، وتفسير السعدي',
    copyShare: 'نسخ / مشاركة',
    copyShareDesc: 'نسخ الآية أو مشاركتها',
    copyBtn: 'نسخ',
    copiedBtn: 'تم النسخ',
    shareBtn: 'مشاركة',
    back: 'الخيارات',
    close: 'إغلاق',
    loading: 'جارٍ التحميل…',
    loadError: 'تعذر تحميل المحتوى. تحقق من الاتصال بالإنترنت.',
    retry: 'إعادة المحاولة',
    ayahWord: 'آية',
    startFromHere: 'ابدأ الحفظ من هنا',
    startFromHereDesc: 'بدء التتبع المباشر بالميكروفون من هذه الآية',
    startFromWordDesc: 'بدء التتبع المباشر من الكلمة المحددة',
  },
  en: {
    translation: 'Translation',
    translationDesc: 'Verse meaning (Sahih International)',
    tafsir: 'Tafsir',
    tafsirDesc: 'Al-Mukhtasar, Ibn Kathir & Al-Jalalayn',
    copyShare: 'Copy / Share',
    copyShareDesc: 'Copy or share the verse and its meaning',
    copyBtn: 'Copy',
    copiedBtn: 'Copied',
    shareBtn: 'Share',
    back: 'Options',
    close: 'Close',
    loading: 'Loading…',
    loadError: 'Could not load content. Please check your connection.',
    retry: 'Retry',
    ayahWord: 'Ayah',
    startFromHere: 'Start Memorizing From Here',
    startFromHereDesc: 'Begin live mic tracking from this ayah',
    startFromWordDesc: 'Begin live mic tracking from this word',
  },
};

export function AyahLongPressSheet({
  target,
  language,
  onClose,
  onStartFromAyah,
}: AyahLongPressSheetProps) {
  const c = SHEET_COPY[language];
  const isRtl = language === 'ar' || language === 'ug';
  const tafsirEditions = TAFSIR_EDITIONS_BY_LANG[language];

  const [view, setView] = useState<SheetView>('menu');
  const [arabicText, setArabicText] = useState<string>('');
  const [translationText, setTranslationText] = useState<string>('');
  const [translationSource, setTranslationSource] = useState<string>('');
  const [loadingTranslation, setLoadingTranslation] = useState<boolean>(false);
  const [translationError, setTranslationError] = useState<boolean>(false);

  const [selectedTafsirSlug, setSelectedTafsirSlug] = useState<string>(
    tafsirEditions[0]?.slug || 'turkish-mokhtasar',
  );
  const [tafsirText, setTafsirText] = useState<string>('');
  const [tafsirSource, setTafsirSource] = useState<string>('');
  const [loadingTafsir, setLoadingTafsir] = useState<boolean>(false);
  const [tafsirError, setTafsirError] = useState<boolean>(false);

  const [copiedState, setCopiedState] = useState<'idle' | 'copied'>('idle');
  const [translationReload, setTranslationReload] = useState<number>(0);
  const [tafsirReload, setTafsirReload] = useState<number>(0);

  // Reset state whenever a new ayah target opens
  useEffect(() => {
    if (!target) return;
    setView('menu');
    setCopiedState('idle');
    setArabicText(target.arabicText || '');
    setTranslationText(target.cachedTranslation || '');
    setTranslationSource('');
    setTranslationError(false);
    setTafsirText('');
    setTafsirSource('');
    setTafsirError(false);
    setSelectedTafsirSlug(TAFSIR_EDITIONS_BY_LANG[language][0]?.slug || 'turkish-mokhtasar');
  }, [target, language]);

  // Ensure Arabic verse text is available even on Pakistani pages 605-610 or Madina DOM
  useEffect(() => {
    if (!target || arabicText) return;
    let cancelled = false;
    fetchAyahArabicText(target.surahNumber, target.ayahNumberInSurah)
      .then((txt) => {
        if (!cancelled) setArabicText(txt);
      })
      .catch(() => {
        // Keep graceful fallback
      });
    return () => {
      cancelled = true;
    };
  }, [target, arabicText]);

  // Fetch translation lazily when user selects Translation (or copies/shares)
  useEffect(() => {
    if (!target || view !== 'translation') return;
    let cancelled = false;
    setLoadingTranslation(true);
    setTranslationError(false);
    fetchAyahTranslation(target.surahNumber, target.ayahNumberInSurah, language)
      .then((res) => {
        if (cancelled) return;
        setTranslationText(res.text);
        setTranslationSource(res.sourceLabel);
        setLoadingTranslation(false);
      })
      .catch(() => {
        if (cancelled) return;
        if (target.cachedTranslation) {
          setTranslationText(target.cachedTranslation);
          setLoadingTranslation(false);
        } else {
          setTranslationError(true);
          setLoadingTranslation(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [target, view, language, translationReload]);

  // Fetch authentic Tafsir lazily when user selects Tafsir or switches edition
  useEffect(() => {
    if (!target || view !== 'tafsir') return;
    const edition =
      tafsirEditions.find((e) => e.slug === selectedTafsirSlug) ?? tafsirEditions[0];
    if (!edition) return;

    let cancelled = false;
    setLoadingTafsir(true);
    setTafsirError(false);
    fetchAyahTafsir(target.surahNumber, target.ayahNumberInSurah, edition.slug, edition.label)
      .then((res) => {
        if (cancelled) return;
        setTafsirText(res.text);
        setTafsirSource(res.sourceLabel);
        setLoadingTafsir(false);
      })
      .catch(() => {
        if (cancelled) return;
        setTafsirError(true);
        setLoadingTafsir(false);
      });
    return () => {
      cancelled = true;
    };
  }, [target, view, selectedTafsirSlug, tafsirEditions, tafsirReload]);

  // Keyboard Escape close
  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, onClose]);

  if (!target) return null;

  const surahMeta = getSurahMeta(target.surahNumber);
  const surahName = getSurahLocalizedName(
    target.surahNumber,
    language,
    surahMeta?.englishName || `Surah ${target.surahNumber}`,
  );
  const displayArabic = arabicText ? toMadina1405Text(arabicText) : '';

  const buildCurrentSharePayload = async (): Promise<string> => {
    let ar = arabicText;
    if (!ar) {
      try {
        ar = await fetchAyahArabicText(target.surahNumber, target.ayahNumberInSurah);
        setArabicText(ar);
      } catch {
        ar = '';
      }
    }

    if (view === 'tafsir' && tafsirText) {
      return formatAyahShareText({
        surahNumber: target.surahNumber,
        ayahNumberInSurah: target.ayahNumberInSurah,
        arabicText: ar,
        lang: language,
        extraText: tafsirText,
        extraLabel: tafsirSource || c.tafsir,
      });
    }

    let tr = translationText || target.cachedTranslation || '';
    if (!tr) {
      try {
        const res = await fetchAyahTranslation(
          target.surahNumber,
          target.ayahNumberInSurah,
          language,
        );
        tr = res.text;
        setTranslationText(res.text);
        setTranslationSource(res.sourceLabel);
      } catch {
        tr = '';
      }
    }

    return formatAyahShareText({
      surahNumber: target.surahNumber,
      ayahNumberInSurah: target.ayahNumberInSurah,
      arabicText: ar,
      lang: language,
      extraText: tr,
      extraLabel: tr ? translationSource || c.translation : undefined,
    });
  };

  const handleCopy = async () => {
    const payload = await buildCurrentSharePayload();
    try {
      await navigator.clipboard.writeText(payload);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = payload;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
      } catch {
        // Ignore
      }
      document.body.removeChild(textarea);
    }
    setCopiedState('copied');
    window.setTimeout(() => setCopiedState('idle'), 1800);
  };

  const handleShare = async () => {
    const payload = await buildCurrentSharePayload();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${surahName} ${target.surahNumber}:${target.ayahNumberInSurah}`,
          text: payload,
        });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }
    await handleCopy();
  };

  const BackIcon = isRtl ? ArrowRight : ArrowLeft;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${surahName} ${target.ayahNumberInSurah}`}
    >
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[86vh] flex flex-col bg-white dark:bg-[#1f1f1f] text-[#111111] dark:text-[#f2f2f2] rounded-t-3xl sm:rounded-3xl border border-[#e5e7eb] dark:border-[#2e2e2e] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-5 pt-4 pb-3 border-b border-[#f0f0f0] dark:border-[#2b2b2b] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {view !== 'menu' && (
              <button
                type="button"
                onClick={() => {
                  setView('menu');
                  setCopiedState('idle');
                }}
                aria-label={c.back}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#52525b] dark:text-[#a1a1aa] hover:bg-[#f3f4f6] dark:hover:bg-[#2a2a2a] cursor-pointer shrink-0"
              >
                <BackIcon className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">
                {surahName} · {target.ayahNumberInSurah}. {c.ayahWord}
              </div>
              <div className="text-[11px] text-[#6b7280] dark:text-[#9ca3af] tabular-nums">
                {view === 'menu'
                  ? `${target.surahNumber}:${target.ayahNumberInSurah}`
                  : view === 'translation'
                    ? c.translation
                    : c.tafsir}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={c.close}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#6b7280] dark:text-[#9ca3af] hover:bg-[#f3f4f6] dark:hover:bg-[#2a2a2a] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto quiet-scroll px-5 py-4 space-y-4">
          {/* Arabic Ayah Preview */}
          {displayArabic && (
            <div
              dir="rtl"
              className="rounded-2xl bg-[#f7f8f8] dark:bg-[#171717] border border-[#eceeee] dark:border-[#2c2c2c] px-4 py-3 text-right max-h-[148px] overflow-y-auto quiet-scroll"
            >
              <p className="font-madina-1405 text-[22px] leading-[1.95] text-[#111111] dark:text-[#f2f2f2]">
                {displayArabic}{' '}
                <span className="inline-block px-0.5 text-[0.95em]">
                  {`\u06DD${toArabicDigits(target.ayahNumberInSurah)}`}
                </span>
              </p>
            </div>
          )}

          {/* 1. Action Menu */}
          {view === 'menu' && (
            <div className="space-y-2.5">
              {/* Start memorizing / live tracking from this word or ayah */}
              {onStartFromAyah && (
                <button
                  type="button"
                  onClick={() => {
                    onStartFromAyah(target.surahNumber, target.ayahNumberInSurah, target.wordId);
                    onClose();
                  }}
                  className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl border border-[#149964]/45 dark:border-[#55e6a5]/45 bg-[#55e6a5]/12 dark:bg-[#55e6a5]/14 hover:bg-[#55e6a5]/22 transition-colors text-start cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#149964] dark:bg-[#55e6a5] text-white dark:text-[#092117] flex items-center justify-center shrink-0">
                    <PlayCircle className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[#0b4b31] dark:text-[#55e6a5]">
                      {c.startFromHere}
                    </div>
                    <div className="text-xs text-[#2d624c] dark:text-[#a8e9cc] truncate">
                      {target.wordId ? c.startFromWordDesc : c.startFromHereDesc}
                    </div>
                  </div>
                </button>
              )}

              {/* Option 1: Tercüme */}
              <button
                type="button"
                onClick={() => setView('translation')}
                className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl border border-[#e5e7eb] dark:border-[#2e2e2e] bg-white dark:bg-[#242424] hover:border-[#26c485] dark:hover:border-[#55e6a5] hover:bg-[#f4fbf8] dark:hover:bg-[#1d2c26] transition-colors text-start cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-[#0e623f]/10 dark:bg-[#5ce0a8]/15 text-[#0e623f] dark:text-[#5ce0a8] flex items-center justify-center shrink-0">
                  <Languages className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold">{c.translation}</div>
                  <div className="text-xs text-[#6b7280] dark:text-[#9ca3af] truncate">
                    {c.translationDesc}
                  </div>
                </div>
              </button>

              {/* Option 2: Tefsir */}
              <button
                type="button"
                onClick={() => setView('tafsir')}
                className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl border border-[#e5e7eb] dark:border-[#2e2e2e] bg-white dark:bg-[#242424] hover:border-[#26c485] dark:hover:border-[#55e6a5] hover:bg-[#f4fbf8] dark:hover:bg-[#1d2c26] transition-colors text-start cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-[#0b5a8a]/10 dark:bg-[#6bc5f8]/15 text-[#0b5a8a] dark:text-[#6bc5f8] flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold">{c.tafsir}</div>
                  <div className="text-xs text-[#6b7280] dark:text-[#9ca3af] truncate">
                    {c.tafsirDesc}
                  </div>
                </div>
              </button>

              {/* Option 3: Kopyala / Paylaş */}
              <div className="rounded-2xl border border-[#e5e7eb] dark:border-[#2e2e2e] bg-white dark:bg-[#242424] p-3.5 space-y-3">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#9e3f0f]/10 dark:bg-[#fca86d]/15 text-[#9e3f0f] dark:text-[#fca86d] flex items-center justify-center shrink-0">
                    <Share2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold">{c.copyShare}</div>
                    <div className="text-xs text-[#6b7280] dark:text-[#9ca3af] truncate">
                      {c.copyShareDesc}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="h-10 rounded-xl border border-[#e5e7eb] dark:border-[#363636] bg-[#f7f7f8] dark:bg-[#1a1a1a] hover:bg-[#ededef] dark:hover:bg-[#2c2c2c] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {copiedState === 'copied' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#0e623f] dark:text-[#55e6a5]" />
                        <span className="text-[#0e623f] dark:text-[#55e6a5]">{c.copiedBtn}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{c.copyBtn}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleShare}
                    className="h-10 rounded-xl bg-[#55e6a5] hover:bg-[#45d896] text-[#092117] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{c.shareBtn}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 2. Translation View */}
          {view === 'translation' && (
            <div className="space-y-3">
              {loadingTranslation ? (
                <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-[#6b7280] dark:text-[#9ca3af]">
                  <Loader2 className="w-5 h-5 animate-spin text-[#149964] dark:text-[#55e6a5]" />
                  <span>{c.loading}</span>
                </div>
              ) : translationError ? (
                <div className="py-6 text-center space-y-3">
                  <p className="text-xs text-[#6b7280] dark:text-[#9ca3af]">{c.loadError}</p>
                  <button
                    type="button"
                    onClick={() => setTranslationReload((n) => n + 1)}
                    className="px-4 py-2 rounded-full bg-[#55e6a5] text-[#092117] text-xs font-semibold cursor-pointer"
                  >
                    {c.retry}
                  </button>
                </div>
              ) : (
                <>
                  {translationSource && (
                    <div className="text-[11px] font-medium text-[#0e623f] dark:text-[#5ce0a8]">
                      {translationSource}
                    </div>
                  )}
                  <p className="text-[15px] leading-[1.8] text-[#1f2937] dark:text-[#e5e7eb] whitespace-pre-wrap select-text">
                    {translationText}
                  </p>
                </>
              )}
            </div>
          )}

          {/* 3. Tafsir View */}
          {view === 'tafsir' && (
            <div className="space-y-3">
              {/* Source Switcher */}
              {tafsirEditions.length > 1 && (
                <div className="flex flex-wrap gap-1.5 pb-1 border-b border-[#f0f0f0] dark:border-[#2c2c2c]">
                  {tafsirEditions.map((ed) => {
                    const active = ed.slug === selectedTafsirSlug;
                    return (
                      <button
                        key={ed.slug}
                        type="button"
                        onClick={() => setSelectedTafsirSlug(ed.slug)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0b5a8a] dark:bg-[#6bc5f8] text-white dark:text-[#082030]'
                            : 'bg-[#f3f4f6] dark:bg-[#2a2a2a] text-[#4b5563] dark:text-[#d1d5db] hover:bg-[#e5e7eb] dark:hover:bg-[#353535]'
                        }`}
                      >
                        {ed.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {loadingTafsir ? (
                <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-[#6b7280] dark:text-[#9ca3af]">
                  <Loader2 className="w-5 h-5 animate-spin text-[#0b5a8a] dark:text-[#6bc5f8]" />
                  <span>{c.loading}</span>
                </div>
              ) : tafsirError ? (
                <div className="py-6 text-center space-y-3">
                  <p className="text-xs text-[#6b7280] dark:text-[#9ca3af]">{c.loadError}</p>
                  <button
                    type="button"
                    onClick={() => setTafsirReload((n) => n + 1)}
                    className="px-4 py-2 rounded-full bg-[#55e6a5] text-[#092117] text-xs font-semibold cursor-pointer"
                  >
                    {c.retry}
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {tafsirSource && (
                    <div className="text-[11px] font-medium text-[#0b5a8a] dark:text-[#6bc5f8]">
                      {tafsirSource}
                    </div>
                  )}
                  <p
                    dir={selectedTafsirSlug.startsWith('ar-') || selectedTafsirSlug.startsWith('uyghur-') ? 'rtl' : isRtl ? 'rtl' : 'ltr'}
                    className="text-[14.5px] leading-[1.85] text-[#1f2937] dark:text-[#e5e7eb] whitespace-pre-wrap select-text"
                  >
                    {tafsirText}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Copy / Share Footer when viewing Translation or Tafsir */}
        {view !== 'menu' && (
          <div className="px-5 py-3 border-t border-[#f0f0f0] dark:border-[#2b2b2b] bg-[#fafafa] dark:bg-[#191919] flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="flex-1 h-10 rounded-xl border border-[#e5e7eb] dark:border-[#363636] bg-white dark:bg-[#242424] hover:bg-[#f3f4f6] dark:hover:bg-[#2d2d2d] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copiedState === 'copied' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#0e623f] dark:text-[#55e6a5]" />
                  <span className="text-[#0e623f] dark:text-[#55e6a5]">{c.copiedBtn}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>{c.copyBtn}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="flex-1 h-10 rounded-xl bg-[#55e6a5] hover:bg-[#45d896] text-[#092117] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{c.shareBtn}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
