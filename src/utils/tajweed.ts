// Canonical 7-rule offline Tajweed classifier & Medina Mushaf (1405H / 1441H) color palette.
// Inspired by standard color-coded Mushaf editions (including Quran-Tajweed-Web 7-rule scheme):
// 1. qalqalah  (teal-blue)    : ق ط ب ج د with sukun
// 2. ghunnah   (emerald green): نّ / مّ mushaddad (nasal resonance, 2 counts)
// 3. idgham    (violet)       : noon sakinah/bare noon before ي ر م ل و ن (merging)
// 4. ikhfa     (magenta-rose) : noon sakinah/bare noon before the 15 ikhfa letters (hiding)
// 5. iqlab     (amber-gold)   : noon sakinah/bare noon before ب or small meem ۢ/ۭ (conversion)
// 6. madd      (burnt orange) : maddah sign (ٓ) or dagger alef (ٰ) (elongation)
// 7. silent    (soft slate)   : alef wasla (ٱ) inside connected text / silent letter markers

export type TajweedRule =
  | 'none'
  | 'qalqalah'
  | 'ghunnah'
  | 'idgham'
  | 'ikhfa'
  | 'iqlab'
  | 'madd'
  | 'silent';

export type ActiveTajweedRule = Exclude<TajweedRule, 'none'>;

export const TAJWEED_RULES_ORDER: ActiveTajweedRule[] = [
  'qalqalah',
  'ghunnah',
  'idgham',
  'ikhfa',
  'iqlab',
  'madd',
  'silent',
];

export interface TajweedSegment {
  text: string;
  rule: TajweedRule;
}

const QALQALAH_LETTERS = new Set(['ق', 'ط', 'ب', 'ج', 'د']);
const IDGHAM_LETTERS = new Set(['ي', 'ر', 'م', 'ل', 'و', 'ن', 'ى']);
const IKHFA_LETTERS = new Set([
  'ت', 'ث', 'ج', 'د', 'ذ', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ف', 'ق', 'ك',
]);
const SUKUN_MARKS = new Set(['\u0652', '\u06E1']); // sukun & small high dotless head of khah
const TANWEEN_MARKS = new Set(['\u064B', '\u064C', '\u064D', '\u08F0', '\u08F1', '\u08F2']);
const SMALL_MEEM_MARKS = new Set(['\u06E2', '\u06ED']); // iqlab marker
const SHADDA = '\u0651';
const MADDAH = '\u0653';
const DAGGER_ALEF = '\u0670';
const ALEF_WASLA = 'ٱ';
const DIACRITIC_REGEX = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF]/;

function hasMark(marks: string, set: Set<string>): boolean {
  for (const ch of marks) {
    if (set.has(ch)) return true;
  }
  return false;
}

export function segmentWordTajweed(word: string): TajweedSegment[] {
  const chars = Array.from(word);
  const clusters: { base: string; marks: string }[] = [];

  for (const ch of chars) {
    if (DIACRITIC_REGEX.test(ch) && clusters.length > 0) {
      clusters[clusters.length - 1].marks += ch;
    } else {
      clusters.push({ base: ch, marks: '' });
    }
  }

  const segments: TajweedSegment[] = [];

  for (let i = 0; i < clusters.length; i++) {
    const c = clusters[i];
    const next = clusters[i + 1]?.base;
    const text = c.base + c.marks;
    let rule: TajweedRule = 'none';

    if (c.marks.includes(MADDAH) || c.marks.includes(DAGGER_ALEF)) {
      rule = 'madd';
    } else if (c.base === ALEF_WASLA && i > 0) {
      rule = 'silent';
    } else if (hasMark(c.marks, SMALL_MEEM_MARKS)) {
      rule = 'iqlab';
    } else if ((c.base === 'ن' || c.base === 'م') && c.marks.includes(SHADDA)) {
      rule = 'ghunnah';
    } else if (QALQALAH_LETTERS.has(c.base) && hasMark(c.marks, SUKUN_MARKS)) {
      rule = 'qalqalah';
    } else if (
      (c.base === 'ن' && (hasMark(c.marks, SUKUN_MARKS) || c.marks === '')) ||
      hasMark(c.marks, TANWEEN_MARKS)
    ) {
      if (next === 'ب') {
        rule = 'iqlab';
      } else if (next && IDGHAM_LETTERS.has(next)) {
        rule = 'idgham';
      } else if (next && IKHFA_LETTERS.has(next)) {
        rule = 'ikhfa';
      }
    } else if (c.base === 'م' && (hasMark(c.marks, SUKUN_MARKS) || c.marks === '')) {
      if (next === 'ب') {
        rule = 'ikhfa'; // Ikhfa Shafawi
      } else if (next === 'م') {
        rule = 'idgham'; // Idgham Shafawi
      }
    }

    const prev = segments[segments.length - 1];
    if (prev && prev.rule === rule) {
      prev.text += text;
    } else {
      segments.push({ text, rule });
    }
  }

  return segments;
}

export function getWordTajweedRule(word: string): TajweedRule {
  const segments = segmentWordTajweed(word);
  // Single dominant rule per word so cursive Arabic ligatures stay 100% unbroken.
  if (segments.some((s) => s.rule === 'iqlab')) return 'iqlab';
  if (segments.some((s) => s.rule === 'idgham')) return 'idgham';
  if (segments.some((s) => s.rule === 'ikhfa')) return 'ikhfa';
  if (segments.some((s) => s.rule === 'qalqalah')) return 'qalqalah';
  if (segments.some((s) => s.rule === 'ghunnah')) return 'ghunnah';
  if (segments.some((s) => s.rule === 'madd')) return 'madd';
  if (segments.some((s) => s.rule === 'silent')) return 'silent';
  return 'none';
}

// Canonical Medina Mushaf (1405H & 1441H) 7-rule color palette
export const MEDINA_1405_INK = {
  light: '#111111',
  dark: '#f2f2f2',
} as const;

export const MEDINA_1405_TAJWEED_LIGHT: Record<ActiveTajweedRule, string> = {
  qalqalah: '#0b5a8a',
  ghunnah: '#0e623f',
  idgham: '#6d28d9',
  ikhfa: '#be185d',
  iqlab: '#b45309',
  madd: '#9e3f0f',
  silent: '#73807c',
};

export const MEDINA_1405_TAJWEED_DARK: Record<ActiveTajweedRule, string> = {
  qalqalah: '#6bc5f8',
  ghunnah: '#5ce0a8',
  idgham: '#c4b5fd',
  ikhfa: '#f9a8d4',
  iqlab: '#fcd34d',
  madd: '#fca86d',
  silent: '#8ea19a',
};

export function getTajweedHexColor(rule: TajweedRule, isDark: boolean): string | undefined {
  if (rule === 'none') return undefined;
  return isDark ? MEDINA_1405_TAJWEED_DARK[rule] : MEDINA_1405_TAJWEED_LIGHT[rule];
}

export function getTajweedClassName(rule: TajweedRule): string {
  switch (rule) {
    case 'qalqalah':
      return 'text-[#0b5a8a] dark:text-[#6bc5f8]';
    case 'ghunnah':
      return 'text-[#0e623f] dark:text-[#5ce0a8]';
    case 'idgham':
      return 'text-[#6d28d9] dark:text-[#c4b5fd]';
    case 'ikhfa':
      return 'text-[#be185d] dark:text-[#f9a8d4]';
    case 'iqlab':
      return 'text-[#b45309] dark:text-[#fcd34d]';
    case 'madd':
      return 'text-[#9e3f0f] dark:text-[#fca86d]';
    case 'silent':
      return 'text-[#73807c] dark:text-[#8ea19a]';
    default:
      return '';
  }
}

export function getTajweedRuleMeta(rule: ActiveTajweedRule): {
  letters: string;
  tr: { name: string; desc: string };
  ug: { name: string; desc: string };
  ar: { name: string; desc: string };
  en: { name: string; desc: string };
} {
  switch (rule) {
    case 'qalqalah':
      return {
        letters: 'ق ط ب ج د',
        tr: { name: 'Kalkale', desc: 'Cezimli ق ط ب ج د harfleri hafif yankı ile okunur.' },
        ug: { name: 'قەلقەلە', desc: 'سۈكۈنلۈك ق ط ب ج د ھەرپلىرى يېنىك تەۋرىتىپ ئوقۇلىدۇ.' },
        ar: { name: 'قلقلة', desc: 'حروف قطب جد الساكنة تُنطق بنبرة ارتداد خفيفة.' },
        en: { name: 'Qalqalah', desc: 'Echoing bounce on ق ط ب ج د with sukun.' },
      };
    case 'ghunnah':
      return {
        letters: 'نّ · مّ',
        tr: { name: 'Gunne', desc: 'Şeddeli nun ve mim genizden 2 hareke tutulur.' },
        ug: { name: 'غۇننە', desc: 'شەددەلىك نۇن ۋە مىم بۇرۇن ئاۋازى بىلەن 2 ھەرىكە تۇتۇلىدۇ.' },
        ar: { name: 'غنة', desc: 'النون والميم المشددتان تُمدان بغنة من الخيشوم حركتين.' },
        en: { name: 'Ghunnah', desc: 'Hold nasal resonance on نّ / مّ for 2 counts.' },
      };
    case 'idgham':
      return {
        letters: 'ي ر م ل و ن',
        tr: { name: 'İdgam', desc: 'Sakin nun/tenvin sonraki harfe birleştirilerek okunur.' },
        ug: { name: 'ئىدغام', desc: 'سۈكۈنلۈك نۇن ياكى تەنۋىن كېيىنكى ھەرپكە قوشۇپ ئوقۇلىدۇ.' },
        ar: { name: 'إدغام', desc: 'إدخال النون الساكنة أو التنوين في حروف يرملون.' },
        en: { name: 'Idgham', desc: 'Merge noon sakinah/tanween into ي ر م ل و ن.' },
      };
    case 'ikhfa':
      return {
        letters: 'ت ث ج د ذ ز س ش ص ض ط ظ ف ق ك',
        tr: { name: 'İhfa', desc: 'Sakin nun/tenvin gizlenip genizden hafifçe okunur.' },
        ug: { name: 'ئىخفا', desc: 'سۈكۈنلۈك نۇن ياكى تەنۋىن يوشۇرۇلۇپ غۇننە بىلەن ئوقۇلىدۇ.' },
        ar: { name: 'إخفاء', desc: 'إخفاء النون الساكنة أو التنوين مع غنة عند حروف الإخفاء.' },
        en: { name: 'Ikhfa', desc: 'Conceal noon sakinah/tanween with nasal sound.' },
      };
    case 'iqlab':
      return {
        letters: 'ب · ۢ',
        tr: { name: 'İklab', desc: 'ب öncesi sakin nun/tenvin mim sesine çevrilir.' },
        ug: { name: 'ئىقلاب', desc: 'ب ھەرپىدىن بۇرۇنقى نۇن/تەنۋىن مىم ئاۋازىغا ئۆزگەرتىلىدۇ.' },
        ar: { name: 'إقلاب', desc: 'قلب النون الساكنة أو التنوين ميماً مخفاة قبل الباء.' },
        en: { name: 'Iqlab', desc: 'Convert noon sakinah/tanween to a light meem before ب.' },
      };
    case 'madd':
      return {
        letters: 'ٓ · ٰ',
        tr: { name: 'Med', desc: 'Uzatma işareti veya hançer elifte ses uzatılır.' },
        ug: { name: 'مەد', desc: 'مەد بەلگىسى ياكى خەنجەر ئەلىفتە ئاۋاز ئۇزارتىلىدۇ.' },
        ar: { name: 'مد', desc: 'إطالة الصوت بمقدار حركتين إلى ست حركات.' },
        en: { name: 'Madd', desc: 'Elongate vowel sound per maddah / dagger alef.' },
      };
    case 'silent':
      return {
        letters: 'ٱ',
        tr: { name: 'Vasıl / Sakin', desc: 'Geçişte okunmayan hemze-i vasıl ve sessiz harfler.' },
        ug: { name: 'ۋەسىل / سۇكۇن', desc: 'ئۇلاپ ئوقۇغاندا چۈشۈپ قالىدىغان ۋەسىل ھەمزىسى.' },
        ar: { name: 'همزة وصل', desc: 'تسقط لفظاً عند وصل الكلام وتنطق عند الابتداء.' },
        en: { name: 'Wasl / Silent', desc: 'Dropped silently when connecting across words.' },
      };
  }
}
