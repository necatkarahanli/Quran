import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Mic,
  Pause,
  Play,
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
  QuranPageData,
  QuranWord,
  RecitationResult,
  WordAlignment,
} from '../types';
import type { Translations } from '../i18n/translations';

type RuleFilter = 'all' | Exclude<TajweedRule, 'none'>;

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
    pageRuleCounts.qalqalah + pageRuleCounts.ghunnah + pageRuleCounts.madd + pageRuleCounts.silent;

  const surahNames = pageData?.surahs
    .map((s) => getSurahLocalizedName(s.number, language, s.englishName))
    .join(' · ');

  const passTarget = tajweedStrictPass ? 80 : 50;

  return (
    <section className="flex flex-col h-[calc(100dvh-108px)] sm:h-[calc(100dvh-118px)] min-h-[500px] overflow-hidden gap-3">
      {/* FIXED TOP PANE: Header + rule filters + live correct/wrong/score panel never scroll away */}
      <div className="shrink-0 space-y-2.5 max-h-[48%] overflow-y-auto quiet-scroll pb-1">
      {/* Header */}
      <div className="rounded-2xl border border-[#e5e7eb] dark:border-[#2a2a2a] bg-white dark:bg-[#1f1f1f] p-3.5 sm:p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#149964] dark:text-[#55e6a5] shrink-0" />
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-[#141414] dark:text-[#f2f2f2]">
                {pick(
                  'Tecvit Düzeltme',
                  'تەجۋىد تۈزىتىش',
                  'تصحيح التجويد',
                  'Tajweed Correction',
                )}
              </h1>
            </div>
            <p className="mt-0.5 text-xs text-[#6b7280] dark:text-[#a1a1aa] line-clamp-1">
              {pick(
                'Kalkale, gunne, med ve vasıl kurallarını okuyarak test edin. Doğruluk paneli üstte sabit kalır.',
                'قەلقەلە، غۇننە، مەد ۋە ۋاسل قائىدىلىرىنى تەكشۈرۈڭ. توغرا/خاتا كۆرسەتكۈچ ئۈستىدە مۇقىم تۇرىدۇ.',
                'راجع أحكام التجويد مباشرة. لوحة الصواب والخطأ تبقى ثابتة في الأعلى.',
                'Check tajweed rules live. The accuracy panel stays pinned at the top.',
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {onToggleTajweedStrict && (
              <button
                type="button"
                onClick={onToggleTajweedStrict}
                className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  tajweedStrictPass
                    ? 'border-[#9e3f0f]/45 bg-[#9e3f0f]/12 text-[#9e3f0f] dark:border-[#fca86d]/45 dark:text-[#fca86d]'
                    : 'border-[#149964]/40 bg-[#55e6a5]/14 text-[#0b6842] dark:text-[#55e6a5]'
                }`}
              >
                <span>
                  {tajweedStrictPass
                    ? pick('Tecvitli (%80)', 'تەجۋىدلىك (%80)', 'مجود (80%)', 'Strict (80%)')
                    : pick('Standart (%50)', 'ئۆلچەملىك (%50)', 'قياسي (50%)', 'Standard (50%)')}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleTajweedOnMushaf}
              className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                tajweedColorsOnMushaf
                  ? 'border-[#149964]/40 bg-[#55e6a5]/16 text-[#0b6842] dark:text-[#55e6a5]'
                  : 'border-[#e5e7eb] dark:border-[#303030] text-[#52525b] dark:text-[#a1a1aa]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  tajweedColorsOnMushaf ? 'bg-[#149964] dark:bg-[#55e6a5]' : 'bg-[#9ca3af]'
                }`}
              />
              {pick(
                tajweedColorsOnMushaf ? 'Mushafta Renk: Açık' : 'Mushafta Renk: Kapalı',
                tajweedColorsOnMushaf ? 'مۇسھەفتا رەڭ: ئوچۇق' : 'مۇسھەفتا رەڭ: ئېتىك',
                tajweedColorsOnMushaf ? 'الألوان بالمصحف: مفعل' : 'الألوان بالمصحف: متوقف',
                tajweedColorsOnMushaf ? 'Mushaf Colors: On' : 'Mushaf Colors: Off',
              )}
            </button>

            <button
              type="button"
              onClick={() => onOpenMushaf(currentPage)}
              className="h-9 px-3 rounded-lg bg-[#55e6a5] text-[#092117] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#45d896] cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{t.nav.mushaf}</span>
            </button>
          </div>
        </div>

        {/* Page navigation + live full-page check */}
        <div className="mt-4 pt-3.5 border-t border-[#efefef] dark:border-[#2a2a2a] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => onGoToPage(currentPage - 1)}
              aria-label={t.actions.prevPage}
              className="w-8 h-8 rounded-lg border border-[#e5e7eb] dark:border-[#303030] inline-flex items-center justify-center text-[#374151] dark:text-[#d4d4d8] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <form onSubmit={handleJumpPage} className="inline-flex items-center gap-1.5">
              <span className="text-xs text-[#6b7280] dark:text-[#9ca3af]">{t.labels.page}</span>
              <input
                type="number"
                min={1}
                max={604}
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                aria-label={t.labels.page}
                className="w-14 h-8 rounded-lg border border-[#e5e7eb] dark:border-[#303030] bg-[#f8f9fa] dark:bg-[#161616] text-center text-xs font-semibold tabular-nums text-[#141414] dark:text-[#f2f2f2]"
              />
              <span className="text-xs text-[#6b7280] dark:text-[#9ca3af]">/ 604</span>
            </form>

            <button
              type="button"
              disabled={currentPage >= 604}
              onClick={() => onGoToPage(currentPage + 1)}
              aria-label={t.actions.nextPage}
              className="w-8 h-8 rounded-lg border border-[#e5e7eb] dark:border-[#303030] inline-flex items-center justify-center text-[#374151] dark:text-[#d4d4d8] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {surahNames && (
              <span className="ms-1.5 text-xs font-semibold text-[#141414] dark:text-[#f2f2f2] truncate max-w-[180px] sm:max-w-none">
                {surahNames}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!pageData}
            onClick={() => toggleListeningForAyah(null)}
            className={`h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 ${
              isListening && practiceAyahNum === null
                ? 'bg-[#ef4444] text-white'
                : 'bg-[#0d4e38] dark:bg-[#55e6a5] text-white dark:text-[#092117]'
            }`}
          >
            {isListening && practiceAyahNum === null ? (
              <>
                <Square className="w-3 h-3 fill-current" />
                <span>{t.actions.stopRecording}</span>
              </>
            ) : (
              <>
                <Mic className="w-3.5 h-3.5" />
                <span>
                  {pick(
                    'Sayfayı Tecvit Kontrolüyle Oku',
                    'بەتنى تەجۋىد بىلەن سىناش',
                    'اختبر تجويد الصفحة',
                    'Check Page Tajweed',
                  )}
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Rule Filter Bar with live counts */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setRuleFilter('all')}
          className={`h-9 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
            ruleFilter === 'all'
              ? 'bg-[#141414] dark:bg-[#f2f2f2] text-white dark:text-[#141414] border-transparent'
              : 'bg-white dark:bg-[#1f1f1f] text-[#374151] dark:text-[#d4d4d8] border-[#e5e7eb] dark:border-[#2a2a2a]'
          }`}
        >
          <span>{t.labels.allSurahs}</span>
          <span className="tabular-nums opacity-75">{totalTajweedWords}</span>
        </button>

        {(['qalqalah', 'ghunnah', 'madd', 'silent'] as const).map((r) => {
          const meta = RULE_META[r];
          const active = ruleFilter === r;
          return (
            <button
              key={r}
              type="button"
              onClick={() => setRuleFilter(active ? 'all' : r)}
              className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                active
                  ? `${meta.softBgClass} ${meta.textClass} ring-1 ring-current/30`
                  : 'bg-white dark:bg-[#1f1f1f] text-[#374151] dark:text-[#d4d4d8] border-[#e5e7eb] dark:border-[#2a2a2a] hover:border-[#d1d5db]'
              }`}
            >
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta.dotClass}`} />
              <span>{meta.label(language, t)}</span>
              <span className="tabular-nums opacity-70">{pageRuleCounts[r]}</span>
            </button>
          );
        })}
      </div>

      {/* Live Error / Listening feedback */}
      {checkError && (
        <div className="rounded-xl border border-[#ef4444]/30 bg-[#ef4444]/10 px-4 py-2.5 text-xs text-[#b91c1c] dark:text-[#fca5a5] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{checkError}</span>
        </div>
      )}

      {isListening && (
        <div className="rounded-xl border border-[#149964]/35 bg-[#55e6a5]/12 px-4 py-3 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-[#0b6842] dark:text-[#55e6a5]">
            <span className="inline-flex items-center gap-2">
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
            <p dir="rtl" className="font-quran text-lg text-[#141414] dark:text-[#f2f2f2] leading-relaxed">
              {liveText}
            </p>
          )}
        </div>
      )}

      {/* Recitation Tajweed Diagnosis Summary */}
      {checkResult && (
        <div className="rounded-2xl border border-[#e5e7eb] dark:border-[#2a2a2a] bg-white dark:bg-[#1f1f1f] p-3 space-y-2 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span
                className={`text-lg font-bold tabular-nums ${
                  checkResult.accuracy >= passTarget
                    ? 'text-[#149964] dark:text-[#55e6a5]'
                    : 'text-[#dc2626] dark:text-[#fca5a5]'
                }`}
              >
                %{checkResult.accuracy}
              </span>
              <span className="text-xs text-[#52525b] dark:text-[#a1a1aa] tabular-nums">
                {t.labels.correct}: {checkResult.correctCount} · {t.labels.wrong}: {checkResult.wrongCount}
              </span>
              <span className="text-[11px] font-medium text-[#6b7280] dark:text-[#9ca3af] tabular-nums">
                ({pick('Hedef', 'نىشان', 'الهدف', 'Pass')}: %{passTarget})
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setCheckResult(null);
                setLiveText('');
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#6b7280] hover:text-[#141414] dark:hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.actions.clearResults}</span>
            </button>
          </div>

          {checkResult.mistakes.length === 0 ? (
            <div className="flex items-center gap-2 text-xs font-medium text-[#065f46] dark:text-[#5eeaa8]">
              <Check className="w-4 h-4" />
              <span>{t.labels.noMistakes}</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {checkResult.mistakes.slice(0, 8).map((m) => {
                const hint = diagnoseWordMismatch(m.expectedText, m.spokenText);
                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#ef4444]/25 bg-[#ef4444]/6 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[#b91c1c] dark:text-[#fca5a5]">
                        {getMismatchLabel(hint, language)}
                      </div>
                      <div dir="rtl" className="font-quran text-xl text-[#141414] dark:text-[#f2f2f2]">
                        {m.expectedText}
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
                      className={`w-8 h-8 rounded-full border inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 transition-colors ${
                        playingHafizWordKey === `m-${m.id}`
                          ? 'bg-[#149964] border-[#149964] text-white'
                          : 'bg-white dark:bg-[#2a2a2a] border-[#e5e7eb] dark:border-[#363636] text-[#149964] dark:text-[#55e6a5]'
                      }`}
                      aria-label={t.actions.hearWord}
                    >
                      {playingHafizWordKey === `m-${m.id}` ? (
                        <Square className="w-3 h-3 fill-current" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      </div>

      {/* SCROLLABLE LOWER HALF: Verses scroll independently beneath the pinned feedback panel */}
      <div className="flex-1 min-h-0 overflow-y-auto quiet-scroll pe-0.5 pb-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8 space-y-3">
          {pageLoading || !pageData ? (
            <div className="rounded-2xl border border-[#e5e7eb] dark:border-[#2a2a2a] bg-white dark:bg-[#1f1f1f] p-10 flex items-center justify-center">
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
                  className={`rounded-2xl border bg-white dark:bg-[#1f1f1f] p-4 transition-colors ${
                    isPracticing
                      ? 'border-[#149964] ring-1 ring-[#149964]/30'
                      : 'border-[#e5e7eb] dark:border-[#2a2a2a]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[#f0f0f0] dark:border-[#2a2a2a]">
                    <span className="text-xs font-semibold tabular-nums text-[#6b7280] dark:text-[#a1a1aa]">
                      {getSurahLocalizedName(ayah.surahNumber, language, ayah.surahEnglishName)} ·{' '}
                      {t.labels.ayah} {ayah.numberInSurah}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleHafizAyah(ayah)}
                        className={`h-7 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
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
                        {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>
                          {isPlaying
                            ? t.actions.pauseAyah
                            : pick('El-Husarî', 'ئەلخۇسەرى', 'الحصري', 'Husary')}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleListeningForAyah(ayah.number)}
                        className={`h-7 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                          isPracticing
                            ? 'bg-[#ef4444] text-white'
                            : 'bg-[#55e6a5]/18 text-[#0b6842] dark:text-[#55e6a5] hover:bg-[#55e6a5]/28'
                        }`}
                      >
                        {isPracticing ? (
                          <Square className="w-3 h-3 fill-current" />
                        ) : (
                          <Mic className="w-3.5 h-3.5" />
                        )}
                        <span>{isPracticing ? t.actions.stopRecording : pick('Kontrol Et', 'تەكشۈرۈش', 'اختبر', 'Check')}</span>
                      </button>
                    </div>
                  </div>

                  <div
                    dir="rtl"
                    className="font-quran text-[26px] sm:text-[30px] leading-[2.25] text-right flex flex-wrap gap-x-2 gap-y-1"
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
                          className={`rounded-lg px-1.5 py-0.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#55e6a5] ${statusCls} ${ruleColorCls} ${dimCls} ${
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
                      className="inline-flex items-center justify-center self-center w-7 h-7 rounded-full border border-[#1c1c1c]/60 dark:border-[#e5e5e5]/50 text-[13px] text-[#111111] dark:text-[#f2f2f2]"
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
              {(['qalqalah', 'ghunnah', 'madd', 'silent'] as const).map((r) => {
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
    </section>
  );
}
