import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, CheckCircle2, Mic, Minus, Plus, Square, Trash2, Volume2, X } from 'lucide-react';
import { getSurahLocalizedName } from '../data/quranIndex';
import { normalizeArabicWord, wordSimilarity } from '../utils/arabicAlign';
import { isOfflineSpeechSupported, startOfflineArabicSpeech } from '../utils/speechOffline';
import type { Language, StoredMistakeRecord } from '../types';
import type { Translations } from '../i18n/translations';

interface MistakesViewProps {
  t: Translations;
  language: Language;
  mistakes: StoredMistakeRecord[];
  tajweedStrictPass?: boolean;
  onOpenPage: (page: number) => void;
  onHearWord: (text: string) => void;
  onToggleResolved: (id: string) => void;
  onClearResolved: () => void;
}

export function MistakesView({
  t,
  language,
  mistakes,
  tajweedStrictPass = false,
  onOpenPage,
  onHearWord,
  onToggleResolved,
  onClearResolved,
}: MistakesViewProps) {
  const [filter, setFilter] = useState<'open' | 'all' | 'resolved'>('open');
  const [practicingId, setPracticingId] = useState<string | null>(null);
  const [practiceSpoken, setPracticeSpoken] = useState('');
  const [practiceScore, setPracticeScore] = useState<number | null>(null);
  const [practicePassedId, setPracticePassedId] = useState<string | null>(null);
  const [practiceError, setPracticeError] = useState<string | null>(null);
  const speechRef = useRef<ReturnType<typeof startOfflineArabicSpeech>>(null);

  const pick = (tr: string, ug: string, ar: string, en: string) =>
    language === 'ug' ? ug : language === 'ar' ? ar : language === 'en' ? en : tr;

  const passThreshold = tajweedStrictPass ? 80 : 50;

  const stopPractice = useCallback(() => {
    if (speechRef.current) {
      speechRef.current.stop(true);
      speechRef.current = null;
    }
    setPracticingId(null);
  }, []);

  useEffect(() => {
    return () => {
      if (speechRef.current) {
        speechRef.current.stop(true);
        speechRef.current = null;
      }
    };
  }, []);

  const scoreSpokenForExpected = useCallback((expected: string, spoken: string): number => {
    const normExpected = normalizeArabicWord(expected);
    const tokens = spoken.trim().split(/\s+/).filter(Boolean);
    if (!normExpected || tokens.length === 0) return 0;
    let best = wordSimilarity(normExpected, normalizeArabicWord(spoken));
    for (const tok of tokens) {
      best = Math.max(best, wordSimilarity(normExpected, normalizeArabicWord(tok)));
    }
    return Math.round(best * 100);
  }, []);

  const handlePracticeMistake = useCallback(
    (m: StoredMistakeRecord) => {
      setPracticeError(null);
      if (practicingId === m.id) {
        stopPractice();
        return;
      }
      stopPractice();
      if (!m.expectedText) return;
      if (!isOfflineSpeechSupported()) {
        setPracticeError(t.errors.offlineSpeechUnsupported);
        return;
      }

      setPracticingId(m.id);
      setPracticeSpoken('');
      setPracticeScore(null);

      const handle = startOfflineArabicSpeech({
        keepAlive: true,
        onTranscript: (text) => {
          setPracticeSpoken(text);
          if (!text.trim()) return;
          const pct = scoreSpokenForExpected(m.expectedText, text);
          setPracticeScore(pct);
          if (pct >= passThreshold) {
            setPracticePassedId(m.id);
            if (speechRef.current) {
              speechRef.current.stop(true);
              speechRef.current = null;
            }
            setPracticingId(null);
          }
        },
        onError: (code) => {
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            setPracticeError(t.errors.micDenied);
            setPracticingId(null);
          }
        },
        onEnd: () => {
          speechRef.current = null;
          setPracticingId((cur) => (cur === m.id ? null : cur));
        },
      });

      if (!handle) {
        setPracticeError(t.errors.offlineSpeechUnsupported);
        setPracticingId(null);
        return;
      }
      speechRef.current = handle;
    },
    [
      passThreshold,
      practicingId,
      scoreSpokenForExpected,
      stopPractice,
      t.errors.micDenied,
      t.errors.offlineSpeechUnsupported,
    ],
  );

  const filtered = useMemo(() => {
    return mistakes.filter((m) => {
      if (filter === 'open') return !m.resolved;
      if (filter === 'resolved') return m.resolved;
      return true;
    });
  }, [mistakes, filter]);

  const resolvedCount = mistakes.filter((m) => m.resolved).length;

  return (
    <section className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#e5e7eb] dark:border-[#2a2a2a] pb-5">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#141414] dark:text-[#f2f2f2]">
            {t.mistakesView.title}
          </h1>
          <p className="mt-1 text-sm text-[#6b7280] dark:text-[#a1a1aa]">
            {t.mistakesView.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#eceef0] dark:bg-[#262626]">
            {(
              [
                { id: 'open', label: t.mistakesView.filterOpen },
                { id: 'all', label: t.mistakesView.filterAll },
                { id: 'resolved', label: t.mistakesView.filterResolved },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  filter === opt.id
                    ? 'bg-white dark:bg-[#303030] text-[#26c485] dark:text-[#f2f2f2] shadow-xs'
                    : 'text-[#52525b] dark:text-[#a1a1aa] hover:text-[#141414] dark:hover:text-[#f2f2f2]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {resolvedCount > 0 && (
            <button
              type="button"
              onClick={onClearResolved}
              className="inline-flex items-center gap-1.5 text-xs text-[#6b7280] hover:text-[#dc2626] dark:text-[#9ca3af] dark:hover:text-[#f87171] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t.actions.clearResolved}</span>
            </button>
          )}
        </div>
      </div>

      {practiceError && (
        <div className="rounded-xl border border-[#ef4444]/30 bg-[#ef4444]/10 px-4 py-2.5 text-xs text-[#b91c1c] dark:text-[#fca5a5]">
          {practiceError}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="p-10 rounded-2xl border border-[#e5e7eb] dark:border-[#2a2a2a] bg-[#ffffff] dark:bg-[#1f1f1f] flex flex-col items-center justify-center text-center gap-3">
          <CheckCircle2 className="w-8 h-8 text-[#059669] dark:text-[#34d399]" />
          <p className="text-sm text-[#4c5e58] dark:text-[#a8bcb5]">
            {t.mistakesView.emptyOpen}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((m) => {
            const isPracticing = practicingId === m.id;
            const isPassed = practicePassedId === m.id && !m.resolved;
            return (
              <div
                key={m.id}
                className={`p-4 rounded-xl border bg-[#ffffff] dark:bg-[#1f1f1f] flex flex-col justify-between gap-3 ${
                  isPassed
                    ? 'border-[#149964] ring-1 ring-[#149964]/30'
                    : isPracticing
                      ? 'border-[#55e6a5] ring-1 ring-[#55e6a5]/40'
                      : m.resolved
                        ? 'border-[#e5e7eb]/70 dark:border-[#2a2a2a] opacity-70'
                        : 'border-[#e5e7eb] dark:border-[#2e2e2e]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="text-xs text-[#6b7280] dark:text-[#9ca3af] tabular-nums">
                    {m.status === 'wrong' && (
                      <span className="font-semibold text-[#dc2626] dark:text-[#f87171] inline-flex items-center gap-1 me-1.5">
                        <X className="w-3.5 h-3.5" /> {t.labels.wrong}
                      </span>
                    )}
                    {m.status === 'skipped' && (
                      <span className="font-semibold text-[#d97706] dark:text-[#fbbf24] inline-flex items-center gap-1 me-1.5">
                        <Minus className="w-3.5 h-3.5" /> {t.labels.skipped}
                      </span>
                    )}
                    {m.status === 'extra' && (
                      <span className="font-semibold text-[#7c3aed] dark:text-[#a78bfa] inline-flex items-center gap-1 me-1.5">
                        <Plus className="w-3.5 h-3.5" /> {t.labels.extra}
                      </span>
                    )}
                    <span>· {getSurahLocalizedName(m.surahNumber, language)}</span>
                    <span className="mx-1">·</span>
                    <span>
                      {t.labels.page} {m.page} ({t.labels.ayah} {m.ayahNumberInSurah})
                    </span>
                  </div>

                  {m.resolved && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#059669] dark:text-[#34d399]">
                      <Check className="w-3 h-3" /> {t.mistakesView.resolvedLabel}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-baseline gap-3" dir="rtl">
                  {m.expectedText && (
                    <span className="font-quran text-2xl text-[#26c485] dark:text-[#6ee7b7]">
                      {m.expectedText}
                    </span>
                  )}
                  {m.spokenText && (
                    <span className="font-quran text-xl text-[#dc2626] dark:text-[#fca5a5] line-through">
                      {m.spokenText}
                    </span>
                  )}
                </div>

                {/* Live Mic Practice Feedback Strip */}
                {(isPracticing || isPassed || (practiceSpoken && practiceScore !== null && practicePassedId === m.id)) && (
                  <div
                    className={`rounded-xl px-3 py-2 text-xs flex flex-col gap-1.5 ${
                      isPassed
                        ? 'bg-[#10b981]/14 border border-[#10b981]/35 text-[#065f46] dark:text-[#5eeaa8]'
                        : 'bg-[#f4f7f5] dark:bg-[#171717] border border-[#e5e7eb] dark:border-[#2e2e2e]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold inline-flex items-center gap-1.5">
                        {isPracticing && (
                          <span className="w-2 h-2 rounded-full bg-[#10b981] animate-pulse" />
                        )}
                        {isPassed
                          ? pick(
                              `Doğru okundu! (%${practiceScore ?? 100})`,
                              `توغرا ئوقۇلدى! (%${practiceScore ?? 100})`,
                              `قراءة صحيحة! (%${practiceScore ?? 100})`,
                              `Read correctly! (${practiceScore ?? 100}%)`,
                            )
                          : pick(
                              `Dinleniyor... Hedef: %${passThreshold}`,
                              `تىڭشىلىۋاتىدۇ... نىشان: %${passThreshold}`,
                              `جارٍ الاستماع... الهدف: %${passThreshold}`,
                              `Listening... Pass: ${passThreshold}%`,
                            )}
                      </span>
                      {!isPassed && practiceScore !== null && (
                        <span className="tabular-nums font-bold text-[#dc2626] dark:text-[#fca5a5]">
                          %{practiceScore}
                        </span>
                      )}
                    </div>
                    {practiceSpoken && (
                      <div dir="rtl" className="font-quran text-lg text-[#141414] dark:text-[#f2f2f2]">
                        {practiceSpoken}
                      </div>
                    )}
                    {isPassed && (
                      <button
                        type="button"
                        onClick={() => {
                          setPracticePassedId(null);
                          setPracticeSpoken('');
                          setPracticeScore(null);
                          onToggleResolved(m.id);
                        }}
                        className="mt-1 h-9 w-full rounded-lg bg-[#149964] hover:bg-[#107f53] text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{pick('Öğrendim', 'ئۆگەندىم', 'تعلمتها', 'Learned It')}</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#eaeFEA] dark:border-[#2a2a2a]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {m.expectedText && (
                      <button
                        type="button"
                        onClick={() => onHearWord(m.expectedText)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#e0e2e5] dark:border-[#363636] text-xs font-medium text-[#735920] dark:text-[#e6cb86] hover:bg-[#9a7b3b]/12 cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{t.actions.hearWord}</span>
                      </button>
                    )}
                    {m.expectedText && !m.resolved && (
                      <button
                        type="button"
                        onClick={() => handlePracticeMistake(m)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                          isPracticing
                            ? 'bg-[#ef4444] text-white'
                            : 'bg-[#55e6a5]/20 text-[#0b6842] dark:text-[#55e6a5] hover:bg-[#55e6a5]/30'
                        }`}
                      >
                        {isPracticing ? (
                          <Square className="w-3 h-3 fill-current" />
                        ) : (
                          <Mic className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isPracticing
                            ? pick('Durdur', 'توختىتىش', 'إيقاف', 'Stop')
                            : pick('Alıştırma', 'مەشىق', 'تدريب', 'Practice')}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleResolved(m.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#e0e2e5] dark:border-[#363636] text-xs font-medium text-[#1f1f1f] dark:text-[#d5e3dc] hover:bg-[#f1f2f4] dark:hover:bg-[#2b2b2b] cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t.actions.markResolved}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenPage(m.page)}
                    className="text-xs font-semibold text-[#128c5c] dark:text-[#55e6a5] hover:underline cursor-pointer"
                  >
                    {t.actions.openPage}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
