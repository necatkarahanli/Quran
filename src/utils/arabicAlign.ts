import type { MistakeItem, QuranAyah, QuranWord, RecitationResult, WordAlignment } from '../types';

// Normalize Uthmani / Pakistani (IndoPak) / Standard Arabic for resilient word-by-word comparison
export function normalizeArabicWord(raw: string): string {
  let s = raw
    // Remove BOM and zero-width marks (including ZWNJ used around Pakistani ramooz)
    .replace(/[\u200B-\u200F\uFEFF]/g, '')
    // Remove standard Arabic & Pakistani (U+08D3..U+08FF) diacritics, tanwin, shadda, sukun, and stop marks
    .replace(/[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u06DE\u06E9\u06DD\u0600-\u0605\u0660-\u0669\u06F0-\u06F9\u08D3-\u08FF]/g, '')
    // Drop dagger alif sitting over alif maqsura / yeh (e.g. عَلىٰ -> على, مُوسىٰ -> موسى)
    .replace(/([\u0649\u06CC\u064A])\u0670/g, '$1')
    // Replace remaining medial dagger alif (superscript alef) with plain alef (e.g. تَبٰرَكَ -> تبارك)
    .replace(/\u0670/g, 'ا')
    // Remove tatweel
    .replace(/\u0640/g, '')
    // Map Pakistani / Urdu / Farsi letter variants BEFORE filtering so letters never drop!
    .replace(/[\u06CC\u06CE\u06D0\u06D2\u06D3]/g, 'ي') // Farsi/Urdu Yeh (ی), Yeh Barree (ے), etc. -> ي
    .replace(/[\u06A9\u06AA]/g, 'ك') // Urdu Keheh (ک), Swash Kaf (ڪ) -> ك
    .replace(/[\u06BE\u06C0\u06C1\u06C2\u06D5]/g, 'ه') // Heh Doachashmee/Goal (ھ/ہ/ۀ) -> ه
    .replace(/[\u06C3]/g, 'ة') // Teh Marbuta Goal (ۃ) -> ة
    // Remove punctuation and verse ornaments
    .replace(/[^\u0621-\u063A\u0641-\u064A\u066E-\u0671\u0672-\u06D3]/g, '')
    // Normalize alef variants (including alef wasla ٱ)
    .replace(/[أإآٱٲٳ]/g, 'ا')
    // Normalize yaa / alef maqsura
    .replace(/[ىيئ]/g, 'ي')
    // Normalize waw hamza
    .replace(/ؤ/g, 'و')
    // Normalize ta marbuta -> ha for forgiving ending comparison
    .replace(/ة/g, 'ه');

  // Common Uthmani <-> Imla'i canonicalizations
  const uthmaniAliases: Record<string, string> = {
    الرحمن: 'الرحمن',
    الرحمان: 'الرحمن',
    الصلوه: 'الصلاه',
    الزكوه: 'الزكاه',
    الحيوه: 'الحياة',
    الحياه: 'الحياة',
    الغدوه: 'الغداه',
    مشكوه: 'مشكاه',
    نجوه: 'نجاه',
    منوه: 'مناه',
    سموت: 'سماوات',
    السموت: 'السماوات',
    اولئك: 'اولائك',
    اوليك: 'اولائك',
    هولاء: 'هاولاء',
    هاولاء: 'هاولاء',
    يايها: 'ياايها',
    ياايها: 'ياايها',
    ذالك: 'ذلك',
    ذلك: 'ذلك',
    كذالك: 'كذلك',
    كذلك: 'كذلك',
    هاذا: 'هذا',
    هذا: 'هذا',
    هاذه: 'هذه',
    هذه: 'هذه',
    هاذين: 'هذين',
    هذين: 'هذين',
    هاذان: 'هذان',
    هذان: 'هذان',
    هكذا: 'هكذا',
    لكن: 'لاكن',
    لاكن: 'لاكن',
    اله: 'الاه',
    الاه: 'الاه',
    ابرهيم: 'ابراهيم',
    اسمعيل: 'اسماعيل',
    اسحق: 'اسحاق',
    سليمن: 'سليمان',
    هرون: 'هارون',
    ملئكه: 'ملائكه',
    ملايكه: 'ملائكه',
    العلـمين: 'العالمين',
    العلمين: 'العالمين',
    ملـك: 'مالك',
    ملك: 'ملك',
    انساان: 'انسان',
    شيء: 'شي',
    شي: 'شي',
  };

  if (uthmaniAliases[s]) {
    return uthmaniAliases[s];
  }

  return s.trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

export function wordSimilarity(normA: string, normB: string): number {
  if (!normA && !normB) return 1;
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  // Handle common Uthmani dropped dagger-alef (e.g., العالمين vs العلمين, مالك vs ملك, قالوا vs قلوا)
  const strippedA = normA.replace(/ا/g, '');
  const strippedB = normB.replace(/ا/g, '');
  if (strippedA.length >= 2 && strippedA === strippedB) {
    return 0.92;
  }

  const dist = levenshtein(normA, normB);
  const maxLen = Math.max(normA.length, normB.length);
  return 1 - dist / maxLen;
}

export interface AlignOptions {
  strictHifz?: boolean;
  waqfTolerance?: boolean;
  tajweedStrict?: boolean; // true = 80% strict letter matching, false = 50% forgiving phonetic matching
  startFromWordId?: string | null;
}

// Phonetic skeleton maps acoustically close Arabic letters (e.g. from ASR drift) for standard 50% mode
function toPhoneticSkeleton(norm: string): string {
  return norm
    .replace(/[تط]/g, 'ت')
    .replace(/[دض]/g, 'د')
    .replace(/[ذزظ]/g, 'ز')
    .replace(/[سصث]/g, 'س')
    .replace(/[هح]/g, 'ه')
    .replace(/[قك]/g, 'ك')
    .replace(/[غخ]/g, 'خ')
    .replace(/[عاء]/g, 'ا');
}

export type MismatchHintType = 'madd' | 'qalqalah' | 'ghunnah' | 'letter-swap' | 'omission';

// Deterministic offline hint classifying why a recited word diverged from Uthmani text
export function diagnoseWordMismatch(expectedRaw: string, spokenRaw: string): MismatchHintType {
  if (!spokenRaw.trim()) return 'omission';
  const e = expectedRaw;
  if (e.includes('\u0653') || e.includes('\u0670')) return 'madd';
  if (/[ن|م]\u0651/.test(e)) return 'ghunnah';
  if (/[قطبجد][\u0652\u06E1]/.test(e)) return 'qalqalah';
  return 'letter-swap';
}

// Normalize stopped Waqf ending (e.g., tanwin alif dropped at pause, ta marbuta -> ha)
function applyWaqfNormalization(norm: string): string {
  if (norm.length <= 2) return norm;
  // Strip trailing standalone alef common in spoken accusative tanwin pauses ("عليماً" -> "عليما" vs "عليم")
  return norm.replace(/ًا$/, '').replace(/ة$/, 'ه');
}

function isExactOrAcceptedMatch(
  expectedNorm: string,
  spokenNorm: string,
  options?: AlignOptions,
): boolean {
  if (!expectedNorm || !spokenNorm) return false;
  if (expectedNorm === spokenNorm) return true;

  const waqf = options?.waqfTolerance !== false;
  if (waqf) {
    const ew = applyWaqfNormalization(expectedNorm);
    const sw = applyWaqfNormalization(spokenNorm);
    if (ew === sw) return true;
  }

  // Strict zero-tolerance Hifz mode rejects fuzzy similarity matches
  if (options?.strictHifz) {
    return false;
  }

  // Tajweed strict mode (>=80% similarity required, zero phonetic group collapse)
  if (options?.tajweedStrict) {
    return wordSimilarity(expectedNorm, spokenNorm) >= 0.8;
  }

  // Accept dagger-alef / orthographic long-vowel difference if consonant skeleton matches cleanly
  const eNoA = expectedNorm.replace(/ا/g, '');
  const sNoA = spokenNorm.replace(/ا/g, '');
  if (eNoA.length >= 2 && eNoA === sNoA && Math.abs(expectedNorm.length - spokenNorm.length) <= 1) {
    return true;
  }
  // Standard forgiving mode (>=50% letter similarity + phonetic skeleton match for real-world mic ASR)
  const directSim = wordSimilarity(expectedNorm, spokenNorm);
  if (directSim >= 0.55 && (expectedNorm.length <= 3 ? directSim >= 0.65 : true)) {
    return true;
  }
  const phonSim = wordSimilarity(toPhoneticSkeleton(expectedNorm), toPhoneticSkeleton(spokenNorm));
  if (phonSim >= 0.66 && (expectedNorm.length >= 3 || toPhoneticSkeleton(expectedNorm)[0] === toPhoneticSkeleton(spokenNorm)[0])) {
    return true;
  }
  return false;
}

// Strip optional Isti'adha ("أعوذ بالله من الشيطان الرجيم") safely word-by-word
function stripLeadingTaawudh(tokens: string[]): string[] {
  const norms = tokens.map(normalizeArabicWord);
  if (norms.length < 2) return tokens;
  if (!norms[0].startsWith('اعوذ')) return tokens;
  let idx = 1;
  if (idx < norms.length && (norms[idx].includes('بالله') || norms[idx].includes('الله'))) {
    idx++;
  }
  if (idx < norms.length && norms[idx] === 'من') idx++;
  if (idx < norms.length && norms[idx].includes('شيطان')) idx++;
  if (idx < norms.length && norms[idx].includes('رجيم')) idx++;
  return idx >= 2 ? tokens.slice(idx) : tokens;
}

// Strip optional leading Bismillah from spoken recitation ONLY if the expected text doesn't start with Bismillah
function stripOptionalBismillah(spokenTokens: string[], expectedWords: QuranWord[]): string[] {
  if (spokenTokens.length < 4 || expectedWords.length === 0) return spokenTokens;
  const firstExpectedNorm = normalizeArabicWord(expectedWords[0].text);
  if (firstExpectedNorm === 'بسم') return spokenTokens;

  const firstFour = spokenTokens.slice(0, 4).map(normalizeArabicWord);
  if (
    firstFour[0] === 'بسم' &&
    firstFour[1].includes('الله') &&
    firstFour[2].startsWith('الرحم') &&
    firstFour[3].startsWith('الرحيم')
  ) {
    return spokenTokens.slice(4);
  }
  return spokenTokens;
}

export function getFirstLetterHint(arabicWord: string): string {
  const stripped = arabicWord
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .trim();
  if (!stripped) return '';
  return `${stripped[0]}…`;
}

export function alignRecitation(
  page: number,
  expectedAyahs: QuranAyah[],
  rawTranscript: string,
  ayahFilter: number | null = null,
  options?: AlignOptions,
): RecitationResult {
  const targetAyahs =
    ayahFilter !== null
      ? expectedAyahs.filter((a) => a.number === ayahFilter)
      : expectedAyahs;

  const expectedWords: QuranWord[] = [];
  const ayahTextMap = new Map<string, string>();
  for (const ayah of targetAyahs) {
    ayahTextMap.set(`${ayah.surahNumber}:${ayah.numberInSurah}`, ayah.text);
    for (const w of ayah.words) {
      expectedWords.push(w);
    }
  }

  // Split transcript into clean Arabic tokens
  let spokenTokens = rawTranscript
    .replace(/[\u060C\u061B\u061F.,!?;:()\[\]{}"'«»“”]/g, ' ')
    .split(/\s+/)
    .filter((t) => normalizeArabicWord(t).length > 0);

  spokenTokens = stripLeadingTaawudh(spokenTokens);
  spokenTokens = stripOptionalBismillah(spokenTokens, expectedWords);

  const m = expectedWords.length;
  const n = spokenTokens.length;

  const expNorms = expectedWords.map((w) => normalizeArabicWord(w.text));
  const spkNorms = spokenTokens.map((t) => normalizeArabicWord(t));

  // Needleman-Wunsch DP alignment
  const GAP_SKIP = -2;
  const GAP_EXTRA = -2;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  const trace: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  // 1 = diag (match/sub), 2 = up (skip expected), 3 = left (extra spoken)

  for (let i = 1; i <= m; i++) {
    dp[i][0] = i * GAP_SKIP;
    trace[i][0] = 2;
  }
  for (let j = 1; j <= n; j++) {
    dp[0][j] = j * GAP_EXTRA;
    trace[0][j] = 3;
  }

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const matched = isExactOrAcceptedMatch(expNorms[i - 1], spkNorms[j - 1], options);
      const sim = matched ? 1 : wordSimilarity(expNorms[i - 1], spkNorms[j - 1]);
      const diagScore = dp[i - 1][j - 1] + (matched ? 4 : sim >= 0.45 ? 0.5 : -1.8);
      const upScore = dp[i - 1][j] + GAP_SKIP;
      const leftScore = dp[i][j - 1] + GAP_EXTRA;

      if (diagScore >= upScore && diagScore >= leftScore) {
        dp[i][j] = diagScore;
        trace[i][j] = 1;
      } else if (upScore >= leftScore) {
        dp[i][j] = upScore;
        trace[i][j] = 2;
      } else {
        dp[i][j] = leftScore;
        trace[i][j] = 3;
      }
    }
  }

  // Backtrack alignment
  const alignmentsRev: WordAlignment[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    const dir = i === 0 ? 3 : j === 0 ? 2 : trace[i][j];
    if (dir === 1) {
      const ew = expectedWords[i - 1];
      const st = spokenTokens[j - 1];
      const isCorrect = isExactOrAcceptedMatch(expNorms[i - 1], spkNorms[j - 1], options);
      alignmentsRev.push({
        expectedWordId: ew.id,
        expectedText: ew.text,
        spokenText: st,
        status: isCorrect ? 'correct' : 'wrong',
        surahNumber: ew.surahNumber,
        ayahNumberInSurah: ew.ayahNumberInSurah,
        wordIndex: ew.wordIndex,
        globalIndex: ew.globalIndex,
      });
      i--;
      j--;
    } else if (dir === 2) {
      const ew = expectedWords[i - 1];
      alignmentsRev.push({
        expectedWordId: ew.id,
        expectedText: ew.text,
        spokenText: '',
        status: 'skipped',
        surahNumber: ew.surahNumber,
        ayahNumberInSurah: ew.ayahNumberInSurah,
        wordIndex: ew.wordIndex,
        globalIndex: ew.globalIndex,
      });
      i--;
    } else {
      const st = spokenTokens[j - 1];
      const refWord = expectedWords[Math.min(i, Math.max(0, m - 1))];
      alignmentsRev.push({
        expectedWordId: null,
        expectedText: '',
        spokenText: st,
        status: 'extra',
        surahNumber: refWord?.surahNumber ?? 1,
        ayahNumberInSurah: refWord?.ayahNumberInSurah ?? 1,
        wordIndex: refWord?.wordIndex ?? 0,
        globalIndex: refWord?.globalIndex ?? 0,
      });
      j--;
    }
  }

  const alignments = alignmentsRev.reverse();

  let correctCount = 0;
  let wrongCount = 0;
  let skippedCount = 0;
  let extraCount = 0;
  const mistakes: MistakeItem[] = [];

  alignments.forEach((al, idx) => {
    if (al.status === 'correct') {
      correctCount++;
    } else if (al.status === 'wrong') {
      wrongCount++;
      mistakes.push({
        id: `m-${idx}-${al.expectedWordId ?? 'w'}`,
        status: 'wrong',
        expectedText: al.expectedText,
        spokenText: al.spokenText,
        surahNumber: al.surahNumber,
        ayahNumberInSurah: al.ayahNumberInSurah,
        wordIndex: al.wordIndex,
        globalIndex: al.globalIndex,
        ayahContext: ayahTextMap.get(`${al.surahNumber}:${al.ayahNumberInSurah}`) ?? al.expectedText,
      });
    } else if (al.status === 'skipped') {
      skippedCount++;
      mistakes.push({
        id: `m-${idx}-${al.expectedWordId ?? 's'}`,
        status: 'skipped',
        expectedText: al.expectedText,
        spokenText: '',
        surahNumber: al.surahNumber,
        ayahNumberInSurah: al.ayahNumberInSurah,
        wordIndex: al.wordIndex,
        globalIndex: al.globalIndex,
        ayahContext: ayahTextMap.get(`${al.surahNumber}:${al.ayahNumberInSurah}`) ?? al.expectedText,
      });
    } else if (al.status === 'extra') {
      extraCount++;
      mistakes.push({
        id: `m-${idx}-extra`,
        status: 'extra',
        expectedText: '',
        spokenText: al.spokenText,
        surahNumber: al.surahNumber,
        ayahNumberInSurah: al.ayahNumberInSurah,
        wordIndex: al.wordIndex,
        globalIndex: al.globalIndex,
        ayahContext: ayahTextMap.get(`${al.surahNumber}:${al.ayahNumberInSurah}`) ?? '',
      });
    }
  });

  const totalExpected = m;
  const accuracy =
    totalExpected > 0
      ? Math.max(0, Math.round((correctCount / totalExpected) * 100))
      : 0;

  return {
    page,
    ayahFilter,
    timestamp: Date.now(),
    transcript: rawTranscript.trim(),
    accuracy,
    totalExpected,
    correctCount,
    wrongCount,
    skippedCount,
    extraCount,
    alignments,
    mistakes,
  };
}

export interface LivePrefixState {
  result: RecitationResult;
  /** Number of consecutive words verified green from the start of the page/ayah. */
  lockedCursor: number;
  /** Word ID where tracking stopped because of a mismatch (null if no current error). */
  stoppedAtWordId: string | null;
  /** Whether the user has correctly recited every single word in the target scope. */
  allCompleted: boolean;
}

/**
 * Tarteel-style sequential real-time tracker:
 * - Colors each expected word GREEN one-by-one as soon as the user reads it accurately.
 * - The instant a spoken word does not match the current expected word, marks THAT word RED
 *   and STOPS right there — leaving all following unread words untouched (never yellow/skipped!).
 * - When the user repeats/corrects the red word, it flips GREEN and tracking smoothly resumes!
 */
export function alignLivePrefix(
  page: number,
  expectedAyahs: QuranAyah[],
  rawTranscript: string,
  ayahFilter: number | null = null,
  prevLockedCursor = 0,
  isFinalChunk = false,
  options?: AlignOptions,
): LivePrefixState {
  const targetAyahs =
    ayahFilter !== null
      ? expectedAyahs.filter((a) => a.number === ayahFilter)
      : expectedAyahs;

  const expectedWords: QuranWord[] = [];
  const ayahTextMap = new Map<string, string>();
  for (const ayah of targetAyahs) {
    ayahTextMap.set(`${ayah.surahNumber}:${ayah.numberInSurah}`, ayah.text);
    for (const w of ayah.words) {
      expectedWords.push(w);
    }
  }

  let spokenTokens = rawTranscript
    .replace(/[\u060C\u061B\u061F.,!?;:()\[\]{}"'«»“”]/g, ' ')
    .split(/\s+/)
    .filter((t) => normalizeArabicWord(t).length > 0);

  spokenTokens = stripLeadingTaawudh(spokenTokens);
  spokenTokens = stripOptionalBismillah(spokenTokens, expectedWords);

  const expNorms = expectedWords.map((w) => normalizeArabicWord(w.text));
  const spkNorms = spokenTokens.map((t) => normalizeArabicWord(t));

  // Anchor live tracking cleanly at the user-selected starting word/ayah when provided!
  let startOffset = 0;
  if (options?.startFromWordId) {
    const forcedIdx = expectedWords.findIndex((w) => w.id === options.startFromWordId);
    if (forcedIdx >= 0) {
      startOffset = forcedIdx;
    }
  } else if (
    ayahFilter === null &&
    prevLockedCursor === 0 &&
    spkNorms.length >= 2 &&
    !isExactOrAcceptedMatch(expNorms[0] ?? '', spkNorms[0] ?? '', options)
  ) {
    for (let wi = 1; wi < expectedWords.length - 1; wi++) {
      if (expectedWords[wi].wordIndex !== 0) continue;
      if (
        isExactOrAcceptedMatch(expNorms[wi], spkNorms[0], options) &&
        isExactOrAcceptedMatch(expNorms[wi + 1], spkNorms[1], options)
      ) {
        startOffset = wi;
        break;
      }
    }
  }

  let cursor = Math.max(startOffset, Math.min(expectedWords.length, prevLockedCursor));
  let stoppedAtIdx: number | null = null;
  let wrongSpoken = '';

  // Walk sequentially from startOffset: every match locks forward.
  // Once we pass prevLockedCursor, a mismatch stops tracking RIGHT THERE.
  // If user made an error earlier and then repeats the right word later in the transcript,
  // allow recovery by scanning remaining spoken tokens for an exact match to expectedWords[cursor].
  let si = 0;
  let matchCursor = startOffset;

  while (matchCursor < expectedWords.length && si < spkNorms.length) {
    const expNorm = expNorms[matchCursor];
    const spkNorm = spkNorms[si];

    if (isExactOrAcceptedMatch(expNorm, spkNorm, options)) {
      matchCursor++;
      si++;
      if (matchCursor > cursor) cursor = matchCursor;
      stoppedAtIdx = null;
      wrongSpoken = '';
      continue;
    }

    // If this word was ALREADY locked green earlier (user is repeating/stuttering or ASR shifted slightly),
    // consume the spoken token without revoking already-green progress.
    if (matchCursor < cursor) {
      si++;
      continue;
    }

    // We are AT the frontier (`matchCursor === cursor`) and got a mismatch!
    const isLastToken = si === spkNorms.length - 1;
    const isPartialPrefix =
      !isFinalChunk &&
      isLastToken &&
      spkNorm.length < expNorm.length &&
      expNorm.startsWith(spkNorm);

    if (isPartialPrefix) {
      // User is still mid-syllable on the very last interim word — hold silently without flashing red
      break;
    }

    // Stop tracking RIGHT AT this word and mark it RED.
    // Check if the user already corrected this exact word in a subsequent spoken token.
    let recoveredAt = -1;
    for (let look = si + 1; look < spkNorms.length; look++) {
      if (isExactOrAcceptedMatch(expNorm, spkNorms[look], options)) {
        recoveredAt = look;
        break;
      }
    }

    if (recoveredAt >= 0) {
      // User repeated/corrected the mistaken word — flip it green and keep going!
      matchCursor++;
      cursor = Math.max(cursor, matchCursor);
      si = recoveredAt + 1;
      stoppedAtIdx = null;
      wrongSpoken = '';
      continue;
    }

    stoppedAtIdx = matchCursor;
    wrongSpoken = spokenTokens[si];
    break;
  }

  const alignments: WordAlignment[] = [];
  const mistakes: MistakeItem[] = [];

  for (let i = startOffset; i < cursor && i < expectedWords.length; i++) {
    const ew = expectedWords[i];
    alignments.push({
      expectedWordId: ew.id,
      expectedText: ew.text,
      spokenText: ew.text,
      status: 'correct',
      surahNumber: ew.surahNumber,
      ayahNumberInSurah: ew.ayahNumberInSurah,
      wordIndex: ew.wordIndex,
      globalIndex: ew.globalIndex,
    });
  }

  let stoppedAtWordId: string | null = null;
  if (stoppedAtIdx !== null && expectedWords[stoppedAtIdx]) {
    const ew = expectedWords[stoppedAtIdx];
    stoppedAtWordId = ew.id;
    alignments.push({
      expectedWordId: ew.id,
      expectedText: ew.text,
      spokenText: wrongSpoken,
      status: 'wrong',
      surahNumber: ew.surahNumber,
      ayahNumberInSurah: ew.ayahNumberInSurah,
      wordIndex: ew.wordIndex,
      globalIndex: ew.globalIndex,
    });
    mistakes.push({
      id: `live-${ew.id}`,
      status: 'wrong',
      expectedText: ew.text,
      spokenText: wrongSpoken,
      surahNumber: ew.surahNumber,
      ayahNumberInSurah: ew.ayahNumberInSurah,
      wordIndex: ew.wordIndex,
      globalIndex: ew.globalIndex,
      ayahContext: ayahTextMap.get(`${ew.surahNumber}:${ew.ayahNumberInSurah}`) ?? ew.text,
    });
  }

  const totalExpected = Math.max(0, expectedWords.length - startOffset);
  const correctCount = Math.max(0, Math.min(cursor, expectedWords.length) - startOffset);
  const accuracy =
    totalExpected > 0 ? Math.max(0, Math.round((correctCount / totalExpected) * 100)) : 0;

  return {
    lockedCursor: Math.min(cursor, expectedWords.length),
    stoppedAtWordId,
    allCompleted: totalExpected > 0 && correctCount >= totalExpected,
    result: {
      page,
      ayahFilter,
      timestamp: Date.now(),
      transcript: rawTranscript.trim(),
      accuracy,
      totalExpected,
      correctCount,
      wrongCount: stoppedAtWordId ? 1 : 0,
      skippedCount: 0,
      extraCount: 0,
      alignments,
      mistakes,
      engineUsed: 'offline-speech',
    },
  };
}

// Pick the highest-matching alternative transcript from Web Speech Recognition against the expected Quran words
export function pickBestTranscriptCandidate(
  page: number,
  expectedAyahs: QuranAyah[],
  candidates: string[],
  ayahFilter: number | null = null,
  prevLockedCursor = 0,
  isFinalChunk = false,
  options?: AlignOptions,
): LivePrefixState {
  const unique = Array.from(new Set(candidates.map((c) => c.trim()).filter(Boolean)));
  if (unique.length === 0) {
    return alignLivePrefix(page, expectedAyahs, '', ayahFilter, prevLockedCursor, isFinalChunk, options);
  }
  let best = alignLivePrefix(page, expectedAyahs, unique[0], ayahFilter, prevLockedCursor, isFinalChunk, options);
  for (let i = 1; i < unique.length; i++) {
    const attempt = alignLivePrefix(page, expectedAyahs, unique[i], ayahFilter, prevLockedCursor, isFinalChunk, options);
    const betterCursor = attempt.lockedCursor > best.lockedCursor;
    const sameCursorNoStop =
      attempt.lockedCursor === best.lockedCursor && !attempt.stoppedAtWordId && Boolean(best.stoppedAtWordId);
    if (betterCursor || sameCursorNoStop) {
      best = attempt;
    }
  }
  return best;
}
