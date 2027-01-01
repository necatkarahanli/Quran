import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Mic,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { getSurahLocalizedName, toArabicDigits } from '../data/quranIndex';
import {
  alignRecitation,
  diagnoseWordMismatch,
  type MismatchHintType,
} from '../utils/arabicAlign';
import { isOfflineSpeechSupported, startOfflineArabicSpeech } from '../utils/speechOffline';
import {
  playHafizAyahAudio,
  playHafizWordAudio,
  stopHafizAudio,
} from '../utils/hafizAudio';
import {
  getTajweedClassName,
  getWordTajweedRule,
  segmentWordTajweed,
  type TajweedRule,
} from '../utils/tajweed';
import type {
  Language,
  QuranAyah,
  QuranFontId,
  QuranPageData,
  QuranWord,
  RecitationResult,
  WordAlignment,
} from '../types';
import type { Translations } from '../i18n/translations';

const TAJWEED_FONT_OPTIONS: { id: QuranFontId; label: string; shortLabel: string; family: string }[] = [
  { id: 'scheherazade', label: 'Scheherazade', shortLabel: 'Scheh', family: '"Scheherazade New", "Amiri Quran", serif' },
  { id: 'amiri-quran', label: 'Amiri Quran', shortLabel: 'Amiri Q', family: '"Amiri Quran", "Scheherazade New", serif' },
  { id: 'amiri', label: 'Amiri', shortLabel: 'Amiri', family: '"Amiri", "Scheherazade New", serif' },
  { id: 'noto-naskh', label: 'Noto Naskh', shortLabel: 'Naskh', family: '"Noto Naskh Arabic", "Scheherazade New", serif' },
];

type RuleFilter = 'all' | Exclude<TajweedRule, 'none'>;
type SplitMode = 'top' | 'even' | 'bottom';
type EvalFilter = 'all' | 'mistakes';

interface TajweedCorrectionViewProps {
  t: Translations;
  language: Language;
  pageData: QuranPageData | null;
  pageLoading: boolean;
  currentPage: number;
  tajweedColorsOnMushaf: boolean;
  onToggleTajweedOnMushaf: () => void;
  onGoToPage: (page: number) => void;
  onOpenMushaf: (page: number) => void;
  onHearWord: (text: string) => void;
  playingAyahNumber: number | null;
  onTogglePlayAyah: (ayah: QuranAyah) => void;
  isSpeakingTts: boolean;
  tajweedStrictPass?: boolean;
  onToggleTajweedStrict?: () => void;
}

interface RuleMeta {
  id: Exclude<TajweedRule, 'none'>;
  dotClass: string;
  softBgClass: string;
  textClass: string;
  lettersSample: string;
  label: (lang: Language, t: Translations) => string;
  desc: (lang: Language) => string;
  practiceHint: (lang: Language) => string;
}

const RULE_META: Record<Exclude<TajweedRule, 'none'>, RuleMeta> = {
  qalqalah: {
    id: 'qalqalah',
    dotClass: 'bg-[#0b5a8a] dark:bg-[#6bc5f8]',
    softBgClass: 'bg-[#0b5a8a]/10 dark:bg-[#6bc5f8]/15 border-[#0b5a8a]/25 dark:border-[#6bc5f8]/30',
    textClass: 'text-[#0b5a8a] dark:text-[#6bc5f8]',
    lettersSample: 'ق ط ب ج د',
    label: (_lang, t) => t.labels.qalqalah,
    desc: (lang) =>
      lang === 'ug'
        ? 'سۈكۈنلۈك ق، ط، ب، ج، د ھەرپلىرىدە يېنىك تەۋرىتىپ ئوقۇلىدۇ.'
        : lang === 'ar'
          ? 'حروف قطب جد الساكنة تُنطق بنبرة ارتداد خفيفة واضحة.'
          : lang === 'en'
            ? 'Letters ق ط ب ج د with sukun carry a subtle echoing bounce.'
            : 'Cezimli ق، ط، ب، ج، د harfleri hafif bir yankı (titreşim) ile okunur.',
    practiceHint: (lang) =>
      lang === 'ug'
        ? 'قەلقەلە ھەرپىدە قىسقا تەۋرىتىشنى ساقلاڭ.'
        : lang === 'ar'
          ? 'أظهر القلقلة دون مبالغة أو زيادة حركة.'
          : lang === 'en'
            ? 'Keep a crisp, balanced bounce without adding a vowel.'
            : 'Kalkale harfinde hareke vermeden dengeli bir yankı yapın.',
  },
  ghunnah: {
    id: 'ghunnah',
    dotClass: 'bg-[#0e623f] dark:bg-[#5ce0a8]',
    softBgClass: 'bg-[#0e623f]/10 dark:bg-[#5ce0a8]/15 border-[#0e623f]/25 dark:border-[#5ce0a8]/30',
    textClass: 'text-[#0e623f] dark:text-[#5ce0a8]',
    lettersSample: 'نّ · مّ · نْ',
    label: (_lang, t) => t.labels.ghunnah,
    desc: (lang) =>
      lang === 'ug'
        ? 'شەددەلىك نۇن/مىم ۋە ئىخفا/ئىدغام ئورنىدا بۇرۇن ئاۋازى بىلەن 2 ھەرىكە تۇتۇلىدۇ.'
        : lang === 'ar'
          ? 'النون والميم المشددتان ومواضع الإخفاء والإدغام تُمد بغنة من الخيشوم بمقدار حركتين.'
          : lang === 'en'
            ? 'Shaddah noon/meem and ikhfa/idgham spots are held with nasal resonance for 2 counts.'
            : 'Şeddeli nun/mim ile ihfa ve idgam yerleri genizden yaklaşık 2 hareke tutulur.',
    practiceHint: (lang) =>
      lang === 'ug'
        ? 'غۇننە ئاۋازىنى بۇرۇندىن تەخمىنەن 2 ھەرىكە چىقىرىڭ.'
        : lang === 'ar'
          ? 'أبقِ الغنة متزنة من الخيشوم بمقدار حركتين.'
          : lang === 'en'
            ? 'Hold the nasal sound evenly for two counts.'
            : 'Gunne sesini genizden 2 hareke ölçüsünde dengeli tutun.',
  },
  idgham: {
    id: 'idgham',
    dotClass: 'bg-[#6d28d9] dark:bg-[#c4b5fd]',
    softBgClass: 'bg-[#6d28d9]/10 dark:bg-[#c4b5fd]/15 border-[#6d28d9]/25 dark:border-[#c4b5fd]/30',
    textClass: 'text-[#6d28d9] dark:text-[#c4b5fd]',
    lettersSample: 'ي ر م ل و ن',
    label: (lang) =>
      lang === 'ug' ? 'ئىدغام' : lang === 'ar' ? 'إدغام' : lang === 'en' ? 'Idgham' : 'İdgam',
    desc: (lang) =>
      lang === 'ug'
        ? 'سۈكۈنلۈك نۇن ياكى تەنۋىن كېيىنكى ي، ر، م، ل، و، ن ھەرپلىرىگە قوشۇپ ئوقۇلىدۇ.'
        : lang === 'ar'
          ? 'إدخال النون الساكنة أو التنوين في أحد حروف يرملون.'
          : lang === 'en'
            ? 'Merge noon sakinah or tanween smoothly into the following ي ر م ل و ن letter.'
            : 'Cezimli nun veya tenvin kendisinden sonra gelen ي ر م ل و ن harflerine katılarak okunur.',
    practiceHint: (lang) =>
      lang === 'ug'
        ? 'ئىككى ھەرپنى راۋان بىرلەشتۈرۈپ ئوقۇڭ.'
        : lang === 'ar'
          ? 'ادمج الحرفين بنعومة وراعِ الغنة في حروف ينمو.'
          : lang === 'en'
            ? 'Blend both letters smoothly and keep nasal resonance for ي ن م و.'
            : 'İki harfi yumuşakça birleştirin; ي ن م و harflerinde gunneyi koruyun.',
  },
  ikhfa: {
    id: 'ikhfa',
    dotClass: 'bg-[#be185d] dark:bg-[#f9a8d4]',
    softBgClass: 'bg-[#be185d]/10 dark:bg-[#f9a8d4]/15 border-[#be185d]/25 dark:border-[#f9a8d4]/30',
    textClass: 'text-[#be185d] dark:text-[#f9a8d4]',
    lettersSample: 'ت ث ج د ذ ز س ش ص ض ط ظ ف ق ك',
    label: (lang) =>
      lang === 'ug' ? 'ئىخفا' : lang === 'ar' ? 'إخفاء' : lang === 'en' ? 'Ikhfa' : 'İhfa',
    desc: (lang) =>
      lang === 'ug'
        ? 'سۈكۈنلۈك نۇن ياكى تەنۋىن 15 ئىخفا ھەرپىدىن بۇرۇن يوشۇرۇلۇپ غۇننە بىلەن ئوقۇلىدۇ.'
        : lang === 'ar'
          ? 'إخفاء النون الساكنة أو التنوين مع غنة بمقدار حركتين قبل حروف الإخفاء.'
          : lang === 'en'
            ? 'Conceal noon sakinah or tanween with a 2-count nasal tone before the 15 ikhfa letters.'
            : 'Cezimli nun veya tenvin 15 ihfa harfinden önce gizlenerek genizden okunur.',
    practiceHint: (lang) =>
      lang === 'ug'
        ? 'نۇن ئاۋازىنى تولۇق باستۇرماي كېيىنكى ھەرپكە تەييارلىنىڭ.'
        : lang === 'ar'
          ? 'اجعل الغنة خفيفة مهيأة لمخرج الحرف التالي.'
          : lang === 'en'
            ? 'Prepare the tongue for the next letter while holding a light nasal tone.'
            : 'Dil ucunu sonraki harfin mahrecine yaklaştırarak hafif gunne ile okuyun.',
  },
  iqlab: {
    id: 'iqlab',
    dotClass: 'bg-[#b45309] dark:bg-[#fcd34d]',
    softBgClass: 'bg-[#b45309]/10 dark:bg-[#fcd34d]/15 border-[#b45309]/25 dark:border-[#fcd34d]/30',
    textClass: 'text-[#b45309] dark:text-[#fcd34d]',
    lettersSample: 'ب · ۢ',
    label: (lang) =>
      lang === 'ug' ? 'ئىقلاب' : lang === 'ar' ? 'إقلاب' : lang === 'en' ? 'Iqlab' : 'İklab',
    desc: (lang) =>
      lang === 'ug'
        ? 'سۈكۈنلۈك نۇن ياكى تەنۋىن ب ھەرپىدىن بۇرۇن مىم ئاۋازىغا ئۆزگەرتىلىپ ئوقۇلىدۇ.'
        : lang === 'ar'
          ? 'قلب النون الساكنة أو التنوين ميماً مخفاة مع غنة قبل حرف الباء.'
          : lang === 'en'
            ? 'Convert noon sakinah or tanween into a softly held meem sound before ب.'
            : 'ب harfinden önce gelen sakin nun veya tenvin hafif mim sesine çevrilir.',
    practiceHint: (lang) =>
      lang === 'ug'
        ? 'لەۋلىرىڭىزنى يېنىك يېپىپ غۇننە بىلەن ئوقۇڭ.'
        : lang === 'ar'
          ? 'أطبق الشفتين برفق مع غنة بمقدار حركتين.'
          : lang === 'en'
            ? 'Bring the lips gently together while holding the nasal resonance.'
            : 'Dudakları sıkmadan hafifçe yaklaştırarak 2 hareke gunne yapın.',
  },
  madd: {
    id: 'madd',
    dotClass: 'bg-[#9e3f0f] dark:bg-[#fca86d]',
    softBgClass: 'bg-[#9e3f0f]/10 dark:bg-[#fca86d]/15 border-[#9e3f0f]/25 dark:border-[#fca86d]/30',
    textClass: 'text-[#9e3f0f] dark:text-[#fca86d]',
    lettersSample: 'ٓ · ٰ',
    label: (_lang, t) => t.labels.madd,
    desc: (lang) =>
      lang === 'ug'
        ? 'مەد بەلگىسى (ٓ) ۋە خەنجەر ئەلىف (ٰ) ئورنىدا ئاۋاز ئۇزارتىپ ئوقۇلىدۇ.'
        : lang === 'ar'
          ? 'علامة المد والألف الخنجرية تُشير إلى إطالة الصوت حسب نوع المد.'
          : lang === 'en'
            ? 'Maddah sign (ٓ) and dagger alef (ٰ) mark sustained vowel elongation.'
            : 'Med işareti (ٓ) ve hançer elif (ٰ) bulunan harfler uygun ölçüde uzatılarak okunur.',
    practiceHint: (lang) =>
      lang === 'ug'
        ? 'مەد سۇزۇشىنى قىسقارتماي تولۇق ئوقۇڭ.'
        : lang === 'ar'
          ? 'أتمّ مقدار المد دون اختصار.'
          : lang === 'en'
            ? 'Complete the full elongation without cutting it short.'
            : 'Med uzatmasını kısaltmadan tam ölçüsünde okuyun.',
  },
  silent: {
    id: 'silent',
    dotClass: 'bg-[#73807c] dark:bg-[#8ea19a]',
    softBgClass: 'bg-[#73807c]/12 dark:bg-[#8ea19a]/18 border-[#73807c]/30 dark:border-[#8ea19a]/35',
    textClass: 'text-[#525e5b] dark:text-[#a8b8b2]',
    lettersSample: 'ٱ',
    label: (_lang, t) => t.labels.silent,
    desc: (lang) =>
      lang === 'ug'
        ? 'ئۇلاپ ئوقۇغاندا ۋاسل ھەمزىسى ۋە تەلەپپۇز قىلىنمايدىغان ھەرپلەر چۈشۈپ قالىدۇ.'
        : lang === 'ar'
          ? 'همزة الوصل في وسط الكلام تسقط لفظاً عند الوصل.'
          : lang === 'en'
            ? 'Alef wasla drops smoothly when connecting words without pausing.'
            : 'Geçişli okumada hemze-i vasıl ve okunmayan harfler telaffuz edilmez.',
    practiceHint: (lang) =>
      lang === 'ug'
        ? 'سۆزلەرنى ئۇلىغاندا ۋاسل ھەمزىسىنى ئاتلاپ راۋان ئۆتۈڭ.'
        : lang === 'ar'
          ? 'صل الكلمة بما قبلها دون نطق همزة الوصل.'
          : lang === 'en'
            ? 'Connect seamlessly to the previous word without pronouncing wasla.'
            : 'Önceki kelimeden vasıl harfini okumadan akıcı geçiş yapın.',
  },
};

function getMismatchLabel(type: MismatchHintType, lang: Language): string {
  if (type === 'madd') {
    return lang === 'ug'
      ? 'مەد سۇزۇشىغا دىققەت'
      : lang === 'ar'
        ? 'انتبه لمقدار المد'
        : lang === 'en'
          ? 'Check madd elongation'
          : 'Med uzatmasına dikkat';
  }
  if (type === 'qalqalah') {
    return lang === 'ug'
      ? 'قەلقەلە ئوقۇشىغا دىققەت'
      : lang === 'ar'
        ? 'انتبه للقلقلة'
        : lang === 'en'
          ? 'Check qalqalah bounce'
          : 'Kalkale yankısına dikkat';
  }
  if (type === 'ghunnah') {
    return lang === 'ug'
      ? 'غۇننە ئاۋازىغا دىققەت'
      : lang === 'ar'
        ? 'انتبه للغنة'
        : lang === 'en'
          ? 'Check ghunnah nasal tone'
          : 'Gunne geniz sesine dikkat';
  }
  if (type === 'omission') {
    return lang === 'ug'
      ? 'كەلىمە چۈشۈپ قالدى'
      : lang === 'ar'
        ? 'كلمة محذوفة'
        : lang === 'en'
          ? 'Skipped word'
          : 'Kelime atlandı';
  }
  return lang === 'ug'
    ? 'ھەرپ مەخرەجىگە دىققەت'
    : lang === 'ar'
      ? 'انتبه لمخرج الحرف'
      : lang === 'en'
        ? 'Check letter articulation'
        : 'Harf mahrecine dikkat';
}

export function TajweedCorrectionView({
  t,
  language,
  pageData,
  pageLoading,
  currentPage,
  tajweedColorsOnMushaf,
  onToggleTajweedOnMushaf,
  onGoToPage,
  onOpenMushaf,
  onHearWord,
  playingAyahNumber,
  onTogglePlayAyah,
  isSpeakingTts,
  tajweedStrictPass = false,
  onToggleTajweedStrict,
}: TajweedCorrectionViewProps) {
  const [ruleFilter, setRuleFilter] = useState<RuleFilter>('all');
  const [selectedWord, setSelectedWord] = useState<{ word: QuranWord; ayah: QuranAyah } | null>(null);
  const [practiceAyahNum, setPracticeAyahNum] = useState<number | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [liveText, setLiveText] = useState('');
  const [checkResult, setCheckResult] = useState<RecitationResult | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [pageInput, setPageInput] = useState(String(currentPage));
  const [playingHafizWordKey, setPlayingHafizWordKey] = useState<string | null>(null);
  const [playingHafizAyahNum, setPlayingHafizAyahNum] = useState<number | null>(null);
  const [ayahFontFamily, setAyahFontFamily] = useState<QuranFontId>(() => {
    try {
      const saved = window.localStorage.getItem('quranim_tajweed_font_family');
      if (
        saved === 'scheherazade' ||
        saved === 'amiri-quran' ||
        saved === 'amiri' ||
        saved === 'noto-naskh'
      ) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'scheherazade';
  });

  const changeAyahFontFamily = useCallback((fontId: QuranFontId) => {
    setAyahFontFamily(fontId);
    try {
      window.localStorage.setItem('quranim_tajweed_font_family', fontId);
    } catch {
      // ignore storage errors
    }
  }, []);

  const activeFontCss =
    TAJWEED_FONT_OPTIONS.find((f) => f.id === ayahFontFamily)?.family ||
    TAJWEED_FONT_OPTIONS[0].family;

  const [splitMode, setSplitMode] = useState<SplitMode>('even');
  const [userPinnedSplit, setUserPinnedSplit] = useState<boolean>(false);
  const [evalFilter, setEvalFilter] = useState<EvalFilter>('all');
  const evalScrollRef = useRef<HTMLDivElement | null>(null);

  const effectiveSplit: SplitMode =
    userPinnedSplit ? splitMode : isListening || Boolean(checkResult) ? 'top' : splitMode;

  const chooseSplitMode = useCallback((mode: SplitMode) => {
    setUserPinnedSplit(true);
    setSplitMode(mode);
  }, []);

  const [ayahFontSize, setAyahFontSize] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem('quranim_tajweed_font_size'));
      if (Number.isFinite(saved) && saved >= 14 && saved <= 44) return Math.round(saved);
    } catch {
      // ignore storage errors
    }
    return 22;
  });

  const changeAyahFontSize = useCallback((delta: number) => {
    setAyahFontSize((prev) => {
      const next = Math.max(14, Math.min(44, prev + delta));
      try {
        window.localStorage.setItem('quranim_tajweed_font_size', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  // Keep latest spoken words visible in the live evaluation panel
  useEffect(() => {
    if ((isListening || checkResult) && evalScrollRef.current) {
      evalScrollRef.current.scrollTop = evalScrollRef.current.scrollHeight;
    }
  }, [isListening, liveText, checkResult]);

  const speechHandleRef = useRef<ReturnType<typeof startOfflineArabicSpeech>>(null);
  const transcriptRef = useRef('');

  const stopAllHafizPlayback = useCallback(() => {
    stopHafizAudio();
    setPlayingHafizWordKey(null);
    setPlayingHafizAyahNum(null);
  }, []);

  const handleHearRealWord = useCallback(
    (
      text: string,
      surahNumber: number,
      ayahNumberInSurah: number,
      wordIndex: number,
      key: string,
    ) => {
      if (playingHafizWordKey === key) {
        stopAllHafizPlayback();
        return;
      }
      setPlayingHafizAyahNum(null);
      playHafizWordAudio(surahNumber, ayahNumberInSurah, wordIndex, {
        onStart: () => setPlayingHafizWordKey(key),
        onEnd: () => setPlayingHafizWordKey((cur) => (cur === key ? null : cur)),
        onError: () => {
          setPlayingHafizWordKey((cur) => (cur === key ? null : cur));
          if (text) onHearWord(text);
        },
      });
    },
    [onHearWord, playingHafizWordKey, stopAllHafizPlayback],
  );

  const handleToggleHafizAyah = useCallback(
    (ayah: QuranAyah) => {
      if (playingHafizAyahNum === ayah.number) {
        stopAllHafizPlayback();
        return;
      }
      if (playingAyahNumber !== null) {
        onTogglePlayAyah(ayah);
      }
      setPlayingHafizWordKey(null);
      playHafizAyahAudio(ayah.surahNumber, ayah.numberInSurah, {
        onStart: () => setPlayingHafizAyahNum(ayah.number),
        onEnd: () => setPlayingHafizAyahNum((cur) => (cur === ayah.number ? null : cur)),
        onError: () => {
          setPlayingHafizAyahNum((cur) => (cur === ayah.number ? null : cur));
          onTogglePlayAyah(ayah);
        },
      });
    },
    [onTogglePlayAyah, playingAyahNumber, playingHafizAyahNum, stopAllHafizPlayback],
  );

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  useEffect(() => {
    setSelectedWord(null);
    setPracticeAyahNum(null);
    setCheckResult(null);
    setLiveText('');
    setCheckError(null);
    stopAllHafizPlayback();
    if (speechHandleRef.current) {
      speechHandleRef.current.stop(true);
      speechHandleRef.current = null;
      setIsListening(false);
    }
  }, [currentPage, stopAllHafizPlayback]);

  useEffect(() => {
    return () => {
      stopHafizAudio();
      if (speechHandleRef.current) {
        speechHandleRef.current.stop(true);
        speechHandleRef.current = null;
      }
    };
  }, []);

  const pick = (tr: string, ug: string, ar: string, en: string) =>
    language === 'ug' ? ug : language === 'ar' ? ar : language === 'en' ? en : tr;

  // Analyze all words on the page for tajweed rule counts
  const pageRuleCounts = useMemo(() => {
    const counts: Record<Exclude<TajweedRule, 'none'>, number> = {
      qalqalah: 0,
      ghunnah: 0,
      idgham: 0,
      ikhfa: 0,
      iqlab: 0,
      madd: 0,
      silent: 0,
    };
    if (!pageData) return counts;
    for (const ayah of pageData.ayahs) {
      for (const w of ayah.words) {
        const segs = segmentWordTajweed(w.text);
        const seen = new Set<Exclude<TajweedRule, 'none'>>();
        for (const s of segs) {
          if (s.rule !== 'none') seen.add(s.rule);
        }
        seen.forEach((r) => {
          counts[r] += 1;
        });
      }
    }
    return counts;
  }, [pageData]);

  const alignmentByWordId = useMemo(() => {
    const map = new Map<string, WordAlignment>();
    if (!checkResult) return map;
    for (const al of checkResult.alignments) {
      if (al.expectedWordId) map.set(al.expectedWordId, al);
    }
    return map;
  }, [checkResult]);

  const selectedWordRules = useMemo(() => {
    if (!selectedWord) return [];
    const segs = segmentWordTajweed(selectedWord.word.text);
    const map = new Map<Exclude<TajweedRule, 'none'>, string[]>();
    for (const s of segs) {
      if (s.rule === 'none') continue;
      const list = map.get(s.rule) ?? [];
      list.push(s.text);
      map.set(s.rule, list);
    }
    return Array.from(map.entries()).map(([rule, samples]) => ({
      rule,
      samples,
      meta: RULE_META[rule],
    }));
  }, [selectedWord]);

  const stopListening = useCallback(
    (runAlignment = true) => {
      if (speechHandleRef.current) {
        speechHandleRef.current.stop(true);
        speechHandleRef.current = null;
      }
      setIsListening(false);
      if (runAlignment && pageData && transcriptRef.current.trim()) {
        const res = alignRecitation(
          pageData.page,
          pageData.ayahs,
          transcriptRef.current.trim(),
          practiceAyahNum,
          { waqfTolerance: true, tajweedStrict: tajweedStrictPass },
        );
        setCheckResult(res);
      }
    },
    [pageData, practiceAyahNum, tajweedStrictPass],
  );

  const toggleListeningForAyah = useCallback(
    (ayahNumber: number | null) => {
      setCheckError(null);
      if (isListening) {
        stopListening(true);
        return;
      }
      if (!pageData) return;
      if (!isOfflineSpeechSupported()) {
        setCheckError(t.errors.offlineSpeechUnsupported);
        return;
      }

      setPracticeAyahNum(ayahNumber);
      setCheckResult(null);
      setLiveText('');
      transcriptRef.current = '';

      const handle = startOfflineArabicSpeech({
        keepAlive: true,
        onTranscript: (text) => {
          transcriptRef.current = text;
          setLiveText(text);
          if (!text.trim()) return;
          const res = alignRecitation(pageData.page, pageData.ayahs, text, ayahNumber, {
            waqfTolerance: true,
            tajweedStrict: tajweedStrictPass,
          });
          setCheckResult(res);
        },
        onError: (code) => {
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            setCheckError(t.errors.micDenied);
            setIsListening(false);
          } else if (code === 'network') {
            setCheckError(
              language === 'ug'
                ? 'ئۈستەل يۈزى/توردا ئاۋاز تونۇش مۇلازىمىتى ئىشلىمىدى. ئىنتېرنېتنى تەكشۈرۈڭ ياكى Chrome توركۆرگۈچتە ئېچىڭ.'
                : language === 'ar'
                  ? 'تعذر الاتصال بخدمة التعرف الصوتي على هذا الجهاز. تحقق من الإنترنت أو استخدم متصفح Chrome.'
                  : language === 'en'
                    ? 'Live speech service unavailable (network error). On desktop Electron, please use Chrome/Edge or check your connection.'
                    : 'Canlı ses tanıma servisine ulaşılamadı (ağ hatası). Masaüstü sürümünde internet bağlantısını kontrol edin veya tarayıcı (Chrome/Edge) üzerinden açın.',
            );
            setIsListening(false);
          } else if (code === 'audio-capture') {
            setCheckError(t.errors.micDenied);
            setIsListening(false);
          }
        },
        onEnd: () => {
          speechHandleRef.current = null;
          setIsListening(false);
        },
      });

      if (!handle) {
        setCheckError(t.errors.offlineSpeechUnsupported);
        return;
      }
      speechHandleRef.current = handle;
      setIsListening(true);
    },
    [
      isListening,
      language,
      pageData,
      stopListening,
      t.errors.micDenied,
      t.errors.offlineSpeechUnsupported,
      tajweedStrictPass,
    ],
  );

  const handleJumpPage = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(pageInput, 10);
    if (!Number.isNaN(num)) {
      onGoToPage(Math.max(1, Math.min(604, num)));
    }
  };

  const totalTajweedWords =
    pageRuleCounts.qalqalah +
    pageRuleCounts.ghunnah +
    pageRuleCounts.idgham +
    pageRuleCounts.ikhfa +
    pageRuleCounts.iqlab +
    pageRuleCounts.madd +
    pageRuleCounts.silent;

  const surahNames = pageData?.surahs
    .map((s) => getSurahLocalizedName(s.number, language, s.englishName))
    .join(' · ');

  const passTarget = tajweedStrictPass ? 80 : 50;

  const topFlexClass =
    effectiveSplit === 'top'
      ? 'flex-[62]'
      : effectiveSplit === 'bottom'
        ? 'flex-[30]'
        : 'flex-[48]';
  const bottomFlexClass =
    effectiveSplit === 'top'
      ? 'flex-[38]'
      : effectiveSplit === 'bottom'
        ? 'flex-[70]'
        : 'flex-[52]';

  const alignedWords = checkResult
    ? checkResult.alignments.filter((a) =>
        evalFilter === 'mistakes'
          ? a.status === 'wrong' || a.status === 'skipped'
          : a.status === 'correct' || a.status === 'wrong' || a.status === 'skipped',
      )
    : [];

  return (
    <section className="flex flex-col h-[calc(100dvh-108px)] sm:h-[calc(100dvh-116px)] min-h-[500px] overflow-hidden gap-1.5">
      {/* SLIM PINNED CONTROL BAR (zero horizontal overflow even on 360px phones) */}
      <div className="shrink-0 space-y-1">
        <div className="rounded-xl border border-[#e5e7eb] dark:border-[#2a2a2a] reading-surface-card bg-white dark:bg-[#1f1f1f] px-2 py-1 space-y-1">
          {/* ROW 1: Compact title icon + % + Color dot + Font + Size stepper + Mushaf icon */}
          <div className="flex items-center justify-between gap-1 flex-nowrap">
            <div className="flex items-center gap-1 shrink-0 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-[#149964] dark:text-[#55e6a5] shrink-0" />
              <h1 className="hidden sm:inline text-xs font-bold text-[#141414] dark:text-[#f2f2f2] whitespace-nowrap">
                {pick('Tecvit', 'تەجۋىد', 'التجويد', 'Tajweed')}
              </h1>
              {onToggleTajweedStrict && (
                <button
                  type="button"
                  onClick={onToggleTajweedStrict}
                  className={`h-6.5 px-1.5 rounded-lg border text-[10px] font-bold inline-flex items-center whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                    tajweedStrictPass
                      ? 'border-[#9e3f0f]/45 bg-[#9e3f0f]/12 text-[#9e3f0f] dark:border-[#fca86d]/45 dark:text-[#fca86d]'
                      : 'border-[#149964]/40 bg-[#55e6a5]/14 text-[#0b6842] dark:text-[#55e6a5]'
                  }`}
                >
                  {tajweedStrictPass ? '%80' : '%50'}
                </button>
              )}

              <button
                type="button"
                onClick={onToggleTajweedOnMushaf}
                title={pick(
                  tajweedColorsOnMushaf ? 'Mushafta Renk: Açık' : 'Mushafta Renk: Kapalı',
                  tajweedColorsOnMushaf ? 'مۇسھەفتا رەڭ: ئوچۇق' : 'مۇسھەفتا رەڭ: ئېتىك',
                  tajweedColorsOnMushaf ? 'الألوان بالمصحف: مفعل' : 'الألوان بالمصحف: متوقف',
                  tajweedColorsOnMushaf ? 'Mushaf Colors: On' : 'Mushaf Colors: Off',
                )}
                className={`h-6.5 px-1.5 rounded-lg border text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  tajweedColorsOnMushaf
                    ? 'border-[#149964]/40 bg-[#55e6a5]/16 text-[#0b6842] dark:text-[#55e6a5]'
                    : 'border-[#e5e7eb] dark:border-[#303030] text-[#52525b] dark:text-[#a1a1aa]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    tajweedColorsOnMushaf ? 'bg-[#149964] dark:bg-[#55e6a5]' : 'bg-[#9ca3af]'
                  }`}
                />
                <span>{pick('Renk', 'رەڭ', 'لون', 'Color')}</span>
              </button>
            </div>

            <div className="flex items-center gap-1 shrink-0 flex-nowrap">
              {/* Compact Arabic Font Family Selector */}
              <select
                value={ayahFontFamily}
                onChange={(e) => changeAyahFontFamily(e.target.value as QuranFontId)}
                aria-label={pick('Yazı tipi', 'خەت نۇسخىسى', 'نوع الخط', 'Font family')}
                className="h-6.5 px-1 rounded-lg border border-[#e5e7eb] dark:border-[#303030] bg-[#f8f9fa] dark:bg-[#161616] text-[10px] font-semibold text-[#141414] dark:text-[#f2f2f2] cursor-pointer shrink-0 outline-none max-w-[78px] sm:max-w-none"
              >
                {TAJWEED_FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.shortLabel}
                  </option>
                ))}
              </select>

              {/* Ayah Arabic font size stepper (14–44px) */}
              <div
                className="h-6.5 inline-flex items-center rounded-lg border border-[#e5e7eb] dark:border-[#303030] bg-[#f8f9fa] dark:bg-[#161616] shrink-0"
                title={pick('Ayet yazı boyutu', 'ئايەت خەت چوڭلۇقى', 'حجم خط الآيات', 'Ayah font size')}
              >
                <button
                  type="button"
                  disabled={ayahFontSize <= 14}
                  onClick={() => changeAyahFontSize(-2)}
                  aria-label={pick('Yazıyı küçült', 'خەتنى كىچىكلىتىش', 'تصغير الخط', 'Decrease font size')}
                  className="w-6 h-full inline-flex items-center justify-center text-[#374151] dark:text-[#d4d4d8] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer rounded-s-lg"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="min-w-[18px] text-center text-[10px] font-bold tabular-nums text-[#141414] dark:text-[#f2f2f2] select-none">
                  {ayahFontSize}
                </span>
                <button
                  type="button"
                  disabled={ayahFontSize >= 44}
                  onClick={() => changeAyahFontSize(2)}
                  aria-label={pick('Yazıyı büyüt', 'خەتنى چوڭايتىش', 'تكبير الخط', 'Increase font size')}
                  className="w-6 h-full inline-flex items-center justify-center text-[#374151] dark:text-[#d4d4d8] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer rounded-e-lg"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => onOpenMushaf(currentPage)}
                aria-label={t.nav.mushaf}
                title={t.nav.mushaf}
                className="h-6.5 w-7 sm:w-auto sm:px-2 rounded-lg bg-[#55e6a5] text-[#092117] text-[10px] font-semibold inline-flex items-center justify-center gap-1 hover:bg-[#45d896] cursor-pointer whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{t.nav.mushaf}</span>
              </button>
            </div>
          </div>

          {/* ROW 2: Single-line page nav + surah name + check page mic button */}
          <div className="pt-1 border-t border-[#f0f0f0] dark:border-[#2a2a2a] flex items-center justify-between gap-1.5 flex-nowrap">
            <div className="flex items-center gap-1 min-w-0">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => onGoToPage(currentPage - 1)}
                aria-label={t.actions.prevPage}
                className="w-6.5 h-6.5 rounded-lg border border-[#e5e7eb] dark:border-[#303030] inline-flex items-center justify-center text-[#374151] dark:text-[#d4d4d8] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer shrink-0"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <form onSubmit={handleJumpPage} className="inline-flex items-center gap-0.5 shrink-0">
                <input
                  type="number"
                  min={1}
                  max={604}
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  aria-label={t.labels.page}
                  className="w-10 h-6.5 rounded-lg border border-[#e5e7eb] dark:border-[#303030] bg-[#f8f9fa] dark:bg-[#161616] text-center text-[10.5px] font-bold tabular-nums text-[#141414] dark:text-[#f2f2f2]"
                />
                <span className="text-[10px] text-[#6b7280] dark:text-[#9ca3af] tabular-nums">/604</span>
              </form>

              <button
                type="button"
                disabled={currentPage >= 604}
                onClick={() => onGoToPage(currentPage + 1)}
                aria-label={t.actions.nextPage}
                className="w-6.5 h-6.5 rounded-lg border border-[#e5e7eb] dark:border-[#303030] inline-flex items-center justify-center text-[#374151] dark:text-[#d4d4d8] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {surahNames && (
                <span className="ms-1 text-[10.5px] font-semibold text-[#141414] dark:text-[#f2f2f2] truncate min-w-0">
                  {surahNames}
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={!pageData}
              onClick={() => toggleListeningForAyah(null)}
              className={`h-6.5 px-2.5 rounded-lg text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 ${
                isListening && practiceAyahNum === null
                  ? 'bg-[#ef4444] text-white'
                  : 'bg-[#0d4e38] dark:bg-[#55e6a5] text-white dark:text-[#092117]'
              }`}
            >
              {isListening && practiceAyahNum === null ? (
                <>
                  <Square className="w-2.5 h-2.5 fill-current shrink-0" />
                  <span>{t.actions.stopRecording}</span>
                </>
              ) : (
                <>
                  <Mic className="w-3 h-3 shrink-0" />
                  <span>
                    {pick('Sayfayı Oku', 'بەتنى سىناش', 'اختبر الصفحة', 'Check Page')}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* ROW 3: Slim 7-Rule Tajweed Color Filter Strip */}
        <div className="flex items-center gap-1 flex-nowrap overflow-x-auto quiet-scroll">
          <button
            type="button"
            onClick={() => setRuleFilter('all')}
            className={`h-6 px-2 rounded-full border text-[10.5px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              ruleFilter === 'all'
                ? 'bg-[#141414] dark:bg-[#f2f2f2] text-white dark:text-[#141414] border-transparent'
                : 'bg-white dark:bg-[#1f1f1f] text-[#374151] dark:text-[#d4d4d8] border-[#e5e7eb] dark:border-[#2a2a2a]'
            }`}
          >
            <span>{t.labels.allSurahs}</span>
            <span className="tabular-nums opacity-75">{totalTajweedWords}</span>
          </button>

          {(['qalqalah', 'ghunnah', 'idgham', 'ikhfa', 'iqlab', 'madd', 'silent'] as const).map((r) => {
            const meta = RULE_META[r];
            const active = ruleFilter === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => setRuleFilter(active ? 'all' : r)}
                className={`h-6 px-2 rounded-full border text-[10.5px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? `${meta.softBgClass} ${meta.textClass} ring-1 ring-current/30`
                    : 'bg-white dark:bg-[#1f1f1f] text-[#374151] dark:text-[#d4d4d8] border-[#e5e7eb] dark:border-[#2a2a2a]'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotClass}`} />
                <span>{meta.label(language, t)}</span>
                <span className="tabular-nums opacity-70">{pageRuleCounts[r]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* RESIZABLE TWO-PANE WORKSPACE: Generous Live Reading Feedback (Top) + Compact Scrollable Ayahs (Bottom) */}
      <div className="flex-1 min-h-0 flex flex-col gap-1">
        {/* TOP PANE: DEDICATED LIVE EVALUATION PANEL */}
        <div
          ref={evalScrollRef}
          className={`${topFlexClass} min-h-[120px] overflow-y-auto quiet-scroll rounded-xl border border-[#e5e7eb] dark:border-[#2a2a2a] reading-surface-card bg-white dark:bg-[#1f1f1f] p-2.5 space-y-2 transition-[flex] duration-200`}
        >
          {checkError && (
            <div className="rounded-lg border border-[#ef4444]/30 bg-[#ef4444]/10 px-3 py-2 text-[11.5px] text-[#b91c1c] dark:text-[#fca5a5] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{checkError}</span>
            </div>
          )}

          {isListening && (
            <div className="rounded-lg border border-[#149964]/35 bg-[#55e6a5]/10 px-2.5 py-1.5 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#0b6842] dark:text-[#55e6a5]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#10b981] animate-pulse" />
                  {t.labels.listeningMic}
                </span>
                <button
                  type="button"
                  onClick={() => stopListening(true)}
                  className="underline cursor-pointer"
                >
                  {t.actions.stopRecording}
                </button>
              </div>
              {liveText && (
                <p
                  dir="rtl"
                  style={{ fontFamily: activeFontCss, fontSize: `${Math.max(18, Math.min(26, ayahFontSize))}px`, lineHeight: 1.6 }}
                  className="text-[#141414] dark:text-[#f2f2f2]"
                >
                  {liveText}
                </p>
              )}
            </div>
          )}

          {checkResult ? (
            <div className="space-y-2">
              {/* Summary + Filter bar */}
              <div className="sticky top-0 z-10 -mx-2.5 -mt-2.5 px-2.5 py-1.5 border-b border-[#f0f0f0] dark:border-[#2a2a2a] bg-white/95 dark:bg-[#1f1f1f]/95 backdrop-blur-sm flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-xs">
                  <span
                    className={`text-sm font-bold tabular-nums ${
                      checkResult.accuracy >= passTarget
                        ? 'text-[#149964] dark:text-[#55e6a5]'
                        : 'text-[#dc2626] dark:text-[#fca5a5]'
                    }`}
                  >
                    %{checkResult.accuracy}
                  </span>
                  <span className="font-semibold text-[#065f46] dark:text-[#5eeaa8] tabular-nums">
                    ✓ {checkResult.correctCount}
                  </span>
                  <span className="font-semibold text-[#dc2626] dark:text-[#fca5a5] tabular-nums">
                    ✗ {checkResult.wrongCount}
                  </span>
                  {checkResult.skippedCount > 0 && (
                    <span className="font-semibold text-[#b45309] dark:text-[#fde047] tabular-nums">
                      • {checkResult.skippedCount}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <div className="inline-flex rounded-lg border border-[#e5e7eb] dark:border-[#333] p-0.5 text-[10px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setEvalFilter('all')}
                      className={`px-1.5 py-0.5 rounded-md cursor-pointer ${
                        evalFilter === 'all'
                          ? 'bg-[#141414] dark:bg-[#f2f2f2] text-white dark:text-[#141414]'
                          : 'text-[#6b7280]'
                      }`}
                    >
                      {pick('Tümü', 'ھەممىسى', 'الكل', 'All')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEvalFilter('mistakes')}
                      className={`px-1.5 py-0.5 rounded-md cursor-pointer ${
                        evalFilter === 'mistakes'
                          ? 'bg-[#ef4444] text-white'
                          : 'text-[#6b7280]'
                      }`}
                    >
                      {pick('Hatalar', 'خاتالار', 'الأخطاء', 'Errors')}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCheckResult(null);
                      setLiveText('');
                      setEvalFilter('all');
                    }}
                    aria-label={t.actions.clearResults}
                    className="w-6.5 h-6.5 rounded-lg inline-flex items-center justify-center text-[#6b7280] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Full readable word-by-word right/wrong flow (no truncation!) */}
              {alignedWords.length > 0 && (
                <div dir="rtl" className="flex flex-wrap gap-1.5 pt-0.5">
                  {alignedWords.map((al, idx) => (
                    <span
                      key={`${al.expectedWordId ?? 'w'}-${idx}`}
                      className={`inline-flex flex-col items-center px-2 py-1 rounded-xl border ${
                        al.status === 'correct'
                          ? 'bg-[#10b981]/14 border-[#10b981]/30 text-[#065f46] dark:text-[#5eeaa8]'
                          : al.status === 'wrong'
                            ? 'bg-[#ef4444]/14 border-[#ef4444]/40 text-[#991b1b] dark:text-[#fca5a5]'
                            : 'bg-[#eab308]/14 border-[#eab308]/40 text-[#92400e] dark:text-[#fde047]'
                      }`}
                    >
                      <span
                        className="leading-snug flex items-center gap-1"
                        style={{
                          fontFamily: activeFontCss,
                          fontSize: `${Math.max(18, Math.min(26, ayahFontSize + 2))}px`,
                        }}
                      >
                        <span className="text-[10px] font-sans font-bold">
                          {al.status === 'correct' ? '✓' : al.status === 'wrong' ? '✗' : '•'}
                        </span>
                        <span>{al.expectedText}</span>
                      </span>
                      {al.status === 'wrong' && al.spokenText && (
                        <span
                          className="text-[12px] leading-tight line-through opacity-80"
                          style={{ fontFamily: activeFontCss }}
                        >
                          {al.spokenText}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              )}

              {/* Detailed mistake cards with mismatch hint + audio */}
              {checkResult.mistakes.length === 0 ? (
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#065f46] dark:text-[#5eeaa8] pt-1">
                  <Check className="w-4 h-4" />
                  <span>{t.labels.noMistakes}</span>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                  {checkResult.mistakes.map((m) => {
                    const hint = diagnoseWordMismatch(m.expectedText, m.spokenText);
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#ef4444]/25 bg-[#ef4444]/6 px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <div className="text-[10.5px] font-semibold text-[#b91c1c] dark:text-[#fca5a5] truncate">
                            {getMismatchLabel(hint, language)}
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              dir="rtl"
                              style={{ fontFamily: activeFontCss, fontSize: '20px' }}
                              className="text-[#141414] dark:text-[#f2f2f2] leading-snug"
                            >
                              {m.expectedText}
                            </span>
                            {m.spokenText && (
                              <span
                                dir="rtl"
                                style={{ fontFamily: activeFontCss, fontSize: '15px' }}
                                className="text-[#dc2626] dark:text-[#fca5a5] line-through opacity-85"
                              >
                                {m.spokenText}
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isSpeakingTts || !m.expectedText}
                          onClick={() =>
                            handleHearRealWord(
                              m.expectedText,
                              m.surahNumber,
                              m.ayahNumberInSurah,
                              m.wordIndex,
                              `m-${m.id}`,
                            )
                          }
                          className={`w-7.5 h-7.5 rounded-full border inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 transition-colors ${
                            playingHafizWordKey === `m-${m.id}`
                              ? 'bg-[#149964] border-[#149964] text-white'
                              : 'bg-white dark:bg-[#2a2a2a] border-[#e5e7eb] dark:border-[#363636] text-[#149964] dark:text-[#55e6a5]'
                          }`}
                          aria-label={t.actions.hearWord}
                        >
                          {playingHafizWordKey === `m-${m.id}` ? (
                            <Square className="w-2.5 h-2.5 fill-current" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : !isListening && selectedWord ? (
            <div className="flex items-center justify-between gap-3 h-full px-1">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    dir="rtl"
                    style={{ fontFamily: activeFontCss, fontSize: '34px' }}
                    className={`leading-none ${
                      getTajweedClassName(getWordTajweedRule(selectedWord.word.text)) ||
                      'text-[#141414] dark:text-[#f2f2f2]'
                    }`}
                  >
                    {selectedWord.word.text}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {selectedWordRules.map(({ rule, meta }) => (
                      <span
                        key={rule}
                        className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full border inline-flex items-center gap-1 ${meta.softBgClass} ${meta.textClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                        {meta.label(language, t)}
                      </span>
                    ))}
                  </div>
                </div>
                <p className="text-[11.5px] text-[#6b7280] dark:text-[#a1a1aa] leading-snug">
                  {selectedWordRules.length > 0
                    ? selectedWordRules[0].meta.practiceHint(language)
                    : pick(
                        'Özel tecvit işareti yok; harfleri dengeli okuyun.',
                        'ئالاھىدە تەجۋىد بەلگىسى يوق.',
                        'لا توجد علامة تجويد خاصة؛ اقرأها باتزان.',
                        'No special colored marker; recite clearly.',
                      )}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleHearRealWord(
                    selectedWord.word.text,
                    selectedWord.word.surahNumber,
                    selectedWord.ayah.numberInSurah,
                    selectedWord.word.wordIndex,
                    `top-${selectedWord.word.id}`,
                  )
                }
                className="w-9 h-9 rounded-full bg-[#55e6a5] text-[#092117] inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-[#45d896]"
                aria-label={t.actions.hearWord}
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
          ) : !isListening ? (
            <div className="h-full flex items-center justify-center text-center px-3">
              <div className="space-y-1 max-w-md">
                <div className="text-xs font-semibold text-[#141414] dark:text-[#f2f2f2]">
                  {pick(
                    'Canlı Okuma Değerlendirme Alanı',
                    'جانلىق ئوقۇش باھالاش رايونى',
                    'منطقة تقييم القراءة المباشرة',
                    'Live Reading Feedback Panel',
                  )}
                </div>
                <p className="text-[11px] text-[#6b7280] dark:text-[#9ca3af] leading-snug">
                  {pick(
                    'Mikrofonu başlatınca okuduğunuz tüm kelimeler burada büyük ve net olarak görünür (doğru: yeşil, yanlış: kırmızı). Aşağıdaki çubuktan alan yüksekliğini ayarlayabilirsiniz.',
                    'مىكروفوننى باسسىڭىز ئوقۇغان سۆزلەر بۇ يەردە چوڭ ۋە ئېنىق كۆرۈنىدۇ. ئاستىدىكى بەلگىدىن رايون چوڭلۇقىنى تەڭشەڭ.',
                    'عند بدء الميكروفون تظهر جميع الكلمات المقروءة بوضوح هنا. يمكنك تعديل حجم القسم من الشريط أدناه.',
                    'Start the mic to see every word live here in clear green/red badges. Resize the panel using the divider below.',
                  )}
                </p>
              </div>
            </div>
          ) : null}
        </div>

        {/* INTERACTIVE SPLIT RATIO DIVIDER BAR */}
        <div className="shrink-0 h-6 flex items-center justify-center gap-1.5 px-2">
          <span className="flex-1 h-[1.5px] bg-[#149964]/25 dark:bg-[#55e6a5]/25 rounded-full" />
          <div className="inline-flex items-center rounded-full border border-[#149964]/30 dark:border-[#55e6a5]/30 bg-white dark:bg-[#1f1f1f] p-0.5 text-[9.5px] font-semibold shrink-0 shadow-xs">
            {(
              [
                { id: 'top' as SplitMode, label: pick('Üst +', 'ئۈستى +', 'علوي +', 'Top +') },
                { id: 'even' as SplitMode, label: '50 / 50' },
                { id: 'bottom' as SplitMode, label: pick('Alt +', 'ئاستى +', 'سفلي +', 'Bottom +') },
              ]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => chooseSplitMode(opt.id)}
                className={`px-2 py-0.5 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  effectiveSplit === opt.id
                    ? 'bg-[#149964] dark:bg-[#55e6a5] text-white dark:text-[#082217]'
                    : 'text-[#6b7280] dark:text-[#9ca3af] hover:text-[#141414] dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <span className="flex-1 h-[1.5px] bg-[#149964]/25 dark:bg-[#55e6a5]/25 rounded-full" />
        </div>

        {/* BOTTOM PANE: COMPACT SCROLLABLE AYAHS WITH TRUE PER-WORD FONT SCALING */}
        <div className={`${bottomFlexClass} min-h-[120px] overflow-y-auto quiet-scroll pe-0.5 pb-4 transition-[flex] duration-200`}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
            <div className="lg:col-span-8 space-y-2">
              {pageLoading || !pageData ? (
                <div className="rounded-xl border border-[#e5e7eb] dark:border-[#2a2a2a] bg-white dark:bg-[#1f1f1f] p-8 flex items-center justify-center">
                  <div className="w-7 h-7 rounded-full border-2 border-[#55e6a5]/30 border-t-[#26c485] animate-spin" />
                </div>
              ) : (
                pageData.ayahs.map((ayah) => {
                  const isPlaying =
                    playingHafizAyahNum === ayah.number || playingAyahNumber === ayah.number;
                  const isPracticing = isListening && practiceAyahNum === ayah.number;

                  return (
                    <article
                      key={ayah.number}
                      className={`rounded-xl border reading-surface-card bg-white dark:bg-[#1f1f1f] p-2.5 transition-colors ${
                        isPracticing
                          ? 'border-[#149964] ring-1 ring-[#149964]/30'
                          : 'border-[#e5e7eb] dark:border-[#2a2a2a]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 pb-1.5 mb-1.5 border-b border-[#f0f0f0] dark:border-[#2a2a2a] flex-nowrap">
                        <span className="text-[11px] font-semibold tabular-nums text-[#6b7280] dark:text-[#a1a1aa] truncate">
                          {getSurahLocalizedName(ayah.surahNumber, language, ayah.surahEnglishName)} ·{' '}
                          {t.labels.ayah} {ayah.numberInSurah}
                        </span>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleHafizAyah(ayah)}
                            className={`h-6 px-2 rounded-lg text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                              isPlaying
                                ? 'bg-[#9a7b3b] text-white'
                                : 'text-[#374151] dark:text-[#d4d4d8] hover:bg-black/5 dark:hover:bg-white/10'
                            }`}
                            title={pick(
                              'Şeyh El-Husarî (Muallim) tecvitli tilavet',
                              'شەيخ ئەلخۇسەرى (مۇئەللىم) تەجۋىدلىك قىرائەت',
                              'الشيخ الحصري (المعلم) تلاوة مجودة',
                              'Sheikh Al-Husary (Muallim) tajweed recitation',
                            )}
                          >
                            {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                            <span>
                              {isPlaying
                                ? t.actions.pauseAyah
                                : pick('El-Husarî', 'ئەلخۇسەرى', 'الحصري', 'Husary')}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleListeningForAyah(ayah.number)}
                            className={`h-6 px-2 rounded-lg text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                              isPracticing
                                ? 'bg-[#ef4444] text-white'
                                : 'bg-[#55e6a5]/18 text-[#0b6842] dark:text-[#55e6a5] hover:bg-[#55e6a5]/28'
                            }`}
                          >
                            {isPracticing ? (
                              <Square className="w-2.5 h-2.5 fill-current" />
                            ) : (
                              <Mic className="w-3 h-3" />
                            )}
                            <span>{isPracticing ? t.actions.stopRecording : pick('Kontrol Et', 'تەكشۈرۈش', 'اختبر', 'Check')}</span>
                          </button>
                        </div>
                      </div>

                      <div
                        dir="rtl"
                        className="text-right flex flex-wrap gap-x-1 gap-y-0.5"
                      >
                        {ayah.words.map((word) => {
                          const dominantRule = getWordTajweedRule(word.text);
                          const segs = segmentWordTajweed(word.text);
                          const hasFilterRule =
                            ruleFilter === 'all' || segs.some((s) => s.rule === ruleFilter);
                          const al = alignmentByWordId.get(word.id);
                          const isSelected = selectedWord?.word.id === word.id;

                          const statusCls =
                            al?.status === 'correct'
                              ? 'bg-[#10b981]/16 text-[#065f46] dark:text-[#5eeaa8]'
                              : al?.status === 'wrong'
                                ? 'bg-[#ef4444]/18 text-[#991b1b] dark:text-[#fca5a5] underline decoration-[#ef4444] decoration-2 underline-offset-4'
                                : al?.status === 'skipped'
                                  ? 'bg-[#eab308]/18 text-[#92400e] dark:text-[#fde047]'
                                  : '';

                          const ruleColorCls = !al
                            ? ruleFilter !== 'all' && hasFilterRule
                              ? getTajweedClassName(ruleFilter)
                              : getTajweedClassName(dominantRule)
                            : '';

                          const dimCls =
                            ruleFilter !== 'all' && !hasFilterRule && !al ? 'opacity-28' : '';

                          return (
                            <button
                              key={word.id}
                              type="button"
                              onClick={() => setSelectedWord({ word, ayah })}
                              style={{
                                fontFamily: activeFontCss,
                                fontSize: `${ayahFontSize}px`,
                                lineHeight: 1.65,
                              }}
                              className={`rounded-md px-1 py-0 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#55e6a5] ${statusCls} ${ruleColorCls} ${dimCls} ${
                                isSelected
                                  ? 'ring-2 ring-[#55e6a5] bg-[#55e6a5]/10'
                                  : 'hover:bg-black/5 dark:hover:bg-white/8'
                              }`}
                            >
                              {word.text}
                            </button>
                          );
                        })}
                        <span
                          dir="ltr"
                          style={{
                            width: `${Math.max(20, Math.min(28, ayahFontSize + 2))}px`,
                            height: `${Math.max(20, Math.min(28, ayahFontSize + 2))}px`,
                            fontSize: `${Math.max(10, Math.min(13, Math.round(ayahFontSize * 0.45)))}px`,
                          }}
                          className="inline-flex items-center justify-center self-center rounded-full border border-[#1c1c1c]/60 dark:border-[#e5e5e5]/50 text-[#111111] dark:text-[#f2f2f2]"
                        >
                          {toArabicDigits(ayah.numberInSurah)}
                        </span>
                      </div>
                    </article>
                  );
                })
              )}
        </div>

        {/* Side Rule Inspector & Reference Guide */}
        <aside className="lg:col-span-4 lg:sticky lg:top-[64px] space-y-3">
          {selectedWord ? (
            <div className="rounded-2xl border border-[#55e6a5]/50 bg-white dark:bg-[#1f1f1f] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-medium text-[#6b7280] dark:text-[#9ca3af] tabular-nums">
                    {getSurahLocalizedName(
                      selectedWord.ayah.surahNumber,
                      language,
                      selectedWord.ayah.surahEnglishName,
                    )}{' '}
                    · {t.labels.ayah} {selectedWord.ayah.numberInSurah}
                  </div>
                  <div
                    dir="rtl"
                    className={`font-quran text-4xl leading-relaxed mt-1 ${
                      getTajweedClassName(getWordTajweedRule(selectedWord.word.text)) ||
                      'text-[#141414] dark:text-[#f2f2f2]'
                    }`}
                  >
                    {selectedWord.word.text}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedWord(null)}
                  aria-label={t.actions.close}
                  className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#6b7280] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={isSpeakingTts}
                onClick={() =>
                  handleHearRealWord(
                    selectedWord.word.text,
                    selectedWord.word.surahNumber,
                    selectedWord.ayah.numberInSurah,
                    selectedWord.word.wordIndex,
                    `w-${selectedWord.word.id}`,
                  )
                }
                className={`w-full h-9 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors ${
                  playingHafizWordKey === `w-${selectedWord.word.id}`
                    ? 'bg-[#9a7b3b] text-white hover:bg-[#876b32]'
                    : 'bg-[#55e6a5] text-[#092117] hover:bg-[#45d896]'
                }`}
              >
                {playingHafizWordKey === `w-${selectedWord.word.id}` ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
                <span>
                  {playingHafizWordKey === `w-${selectedWord.word.id}`
                    ? t.actions.stopVoice
                    : pick(
                        'Hafızdan Dinle',
                        'قارىيدىن تىڭشاڭ',
                        'استمع من القارئ',
                        'Listen (Qari)',
                      )}
                </span>
              </button>

              {selectedWordRules.length === 0 ? (
                <p className="text-xs text-[#6b7280] dark:text-[#a1a1aa] leading-relaxed">
                  {pick(
                    'Bu kelimede özel renkli tecvit işareti tespit edilmedi; harfleri tabiî ölçüsünde okuyun.',
                    'بۇ كەلىمىدە ئالاھىدە رەڭلىك تەجۋىد بەلگىسى يوق؛ ھەرپلەرنى نورمال ئوقۇڭ.',
                    'لا توجد علامة تجويد ملونة في هذه الكلمة؛ اقرأها بصورة طبيعية متزنة.',
                    'No highlighted tajweed marker in this word; recite naturally with clear articulation.',
                  )}
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedWordRules.map(({ rule, samples, meta }) => (
                    <div
                      key={rule}
                      className={`rounded-xl border p-3 space-y-1 ${meta.softBgClass}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-semibold inline-flex items-center gap-1.5 ${meta.textClass}`}>
                          <span className={`w-2.5 h-2.5 rounded-full ${meta.dotClass}`} />
                          {meta.label(language, t)}
                        </span>
                        <span dir="rtl" className={`font-quran text-xl ${meta.textClass}`}>
                          {samples.join(' · ')}
                        </span>
                      </div>
                      <p className="text-xs text-[#374151] dark:text-[#d4d4d8] leading-relaxed">
                        {meta.practiceHint(language)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-[#e5e7eb] dark:border-[#2a2a2a] bg-white dark:bg-[#1f1f1f] p-4 space-y-1.5">
              <div className="text-xs font-semibold text-[#141414] dark:text-[#f2f2f2]">
                {pick('Kelime İnceleme', 'كەلىمە تەكشۈرۈش', 'فحص الكلمة', 'Word Inspection')}
              </div>
              <p className="text-xs text-[#6b7280] dark:text-[#a1a1aa] leading-relaxed">
                {pick(
                  'Ayetlerdeki herhangi bir kelimeye dokunarak hangi tecvit kuralının bulunduğunu görün ve sesli dinleyin.',
                  'ئايەتلەردىكى خالىغان كەلىمىگە بېسىپ تەجۋىد قائىدىسىنى كۆرۈڭ ۋە تىڭشاڭ.',
                  'اضغط على أي كلمة في الآيات لمعرفة حكم التجويد فيها والاستماع إلى نطقها.',
                  'Tap any word in an ayah to see its tajweed rule and hear its pronunciation.',
                )}
              </p>
            </div>
          )}

          {/* Compact Rule Reference Legend */}
          <div className="rounded-2xl border border-[#e5e7eb] dark:border-[#2a2a2a] bg-white dark:bg-[#1f1f1f] p-4 space-y-3">
            <div className="text-xs font-semibold text-[#141414] dark:text-[#f2f2f2]">
              {t.labels.tajweedLegendTitle}
            </div>
            <div className="space-y-2.5">
              {(['qalqalah', 'ghunnah', 'idgham', 'ikhfa', 'iqlab', 'madd', 'silent'] as const).map((r) => {
                const meta = RULE_META[r];
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRuleFilter(ruleFilter === r ? 'all' : r)}
                    className="w-full text-start flex items-start gap-2.5 group cursor-pointer"
                  >
                    <span className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${meta.dotClass}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-semibold ${meta.textClass} group-hover:underline`}>
                          {meta.label(language, t)}
                        </span>
                        <span dir="rtl" className="font-quran text-sm text-[#6b7280] dark:text-[#a1a1aa]">
                          {meta.lettersSample}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6b7280] dark:text-[#9ca3af] leading-snug mt-0.5">
                        {meta.desc(language)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
        </div>
        </div>
      </div>
    </section>
  );
}
