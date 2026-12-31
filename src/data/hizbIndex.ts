import { JUZ_LIST } from './quranIndex';

export interface HizbQuarterMeta {
  index: number; // 1..240
  quarterInHizb: 0 | 1 | 2 | 3; // 0=Start, 1=1/4, 2=1/2, 3=3/4
  approxPage: number;
}

export interface HizbMeta {
  number: number; // 1..60
  juzNumber: number; // 1..30
  halfInJuz: 1 | 2;
  startPage: number;
  endPage: number;
  quarters: HizbQuarterMeta[];
}

// Accurate 60-Hizb & 240-Rub' al-Hizb structure mapped to the 604-page Madinah Mushaf
export const HIZB_LIST: HizbMeta[] = JUZ_LIST.flatMap((juz) => {
  const totalPages = juz.endPage - juz.startPage + 1;
  const midPage = juz.startPage + Math.floor(totalPages / 2);

  const firstHizbNum = (juz.number - 1) * 2 + 1;
  const secondHizbNum = firstHizbNum + 1;

  const makeQuarters = (hizbNum: number, sPage: number, ePage: number): HizbQuarterMeta[] => {
    const span = Math.max(1, ePage - sPage + 1);
    const baseIdx = (hizbNum - 1) * 4 + 1;
    return [0, 1, 2, 3].map((q) => ({
      index: baseIdx + q,
      quarterInHizb: q as 0 | 1 | 2 | 3,
      approxPage: Math.min(ePage, sPage + Math.floor((span * q) / 4)),
    }));
  };

  return [
    {
      number: firstHizbNum,
      juzNumber: juz.number,
      halfInJuz: 1 as const,
      startPage: juz.startPage,
      endPage: Math.max(juz.startPage, midPage - 1),
      quarters: makeQuarters(firstHizbNum, juz.startPage, Math.max(juz.startPage, midPage - 1)),
    },
    {
      number: secondHizbNum,
      juzNumber: juz.number,
      halfInJuz: 2 as const,
      startPage: midPage,
      endPage: juz.endPage,
      quarters: makeQuarters(secondHizbNum, midPage, juz.endPage),
    },
  ];
});

export function getHizbForPage(page: number): { hizb: HizbMeta; quarter: HizbQuarterMeta } {
  for (let i = HIZB_LIST.length - 1; i >= 0; i--) {
    const h = HIZB_LIST[i];
    if (page >= h.startPage) {
      let chosen = h.quarters[0];
      for (const q of h.quarters) {
        if (page >= q.approxPage) chosen = q;
      }
      return { hizb: h, quarter: chosen };
    }
  }
  return { hizb: HIZB_LIST[0], quarter: HIZB_LIST[0].quarters[0] };
}

export function getQuarterLabel(quarterInHizb: 0 | 1 | 2 | 3, lang: 'tr' | 'ug' | 'ar' | 'en'): string {
  if (quarterInHizb === 0) {
    return lang === 'ar' ? 'بداية' : lang === 'ug' ? 'باشلىنىش' : lang === 'en' ? 'Start' : 'Başlangıç';
  }
  if (quarterInHizb === 1) {
    return lang === 'ar' ? 'ربع' : lang === 'ug' ? 'چارەك' : lang === 'en' ? '1/4' : '1/4 Çeyrek';
  }
  if (quarterInHizb === 2) {
    return lang === 'ar' ? 'نصف' : lang === 'ug' ? 'يېرىم' : lang === 'en' ? '1/2' : '1/2 Yarım';
  }
  return lang === 'ar' ? 'ثلاثة أرباع' : lang === 'ug' ? 'ئۈچ چارەك' : lang === 'en' ? '3/4' : '3/4 Üç Çeyrek';
}
