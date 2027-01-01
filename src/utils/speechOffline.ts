// Wrapper around the browser Web Speech API (SpeechRecognition / webkitSpeechRecognition)
// Enables live Arabic word-by-word listening directly on device when offline or when selected.

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      length: number;
      [index: number]: { transcript: string; confidence?: number };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export function isOfflineSpeechSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function startOfflineArabicSpeech(handlers: {
  onTranscript: (fullTranscript: string, isFinalChunk: boolean, alternatives?: string[]) => void;
  onError: (code: string) => void;
  onEnd: () => void;
  keepAlive?: boolean;
}): { stop: (silent?: boolean) => void } | null {
  if (!isOfflineSpeechSupported()) return null;

  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) return null;

  let finalizedText = '';
  let hasEnded = false;
  let suppressEnd = false;
  let userStopped = false;
  let activeRec: SpeechRecognitionLike | null = null;
  let restartTimer: number | null = null;

  const finishOnce = () => {
    if (hasEnded) return;
    hasEnded = true;
    if (restartTimer !== null) {
      window.clearTimeout(restartTimer);
      restartTimer = null;
    }
    if (!suppressEnd) {
      handlers.onEnd();
    }
  };

  const launch = () => {
    const rec = new Ctor();
    activeRec = rec;
    rec.lang = 'ar-SA';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 5;

    let sessionFinal = '';

    rec.onresult = (event) => {
      let interim = '';
      let gotFinal = false;
      let builtFinal = '';
      const altFinalSet = new Set<string>();
      const altInterimVariants: string[] = [];

      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res[0]?.transcript ?? '';
        if (res.isFinal) {
          builtFinal = `${builtFinal} ${text}`.trim();
          if (i >= event.resultIndex) gotFinal = true;
        } else {
          interim = `${interim} ${text}`.trim();
          if (i === event.results.length - 1 && res.length > 1) {
            for (let a = 1; a < Math.min(5, res.length); a++) {
              const altText = res[a]?.transcript?.trim();
              if (altText) altInterimVariants.push(altText);
            }
          }
        }
      }

      sessionFinal = builtFinal;
      const basePrefix = `${finalizedText} ${sessionFinal}`.replace(/\s+/g, ' ').trim();
      const combined = `${basePrefix} ${interim}`.replace(/\s+/g, ' ').trim();
      if (combined) altFinalSet.add(combined);

      for (const altInterim of altInterimVariants) {
        const candidate = `${basePrefix} ${altInterim}`.replace(/\s+/g, ' ').trim();
        if (candidate) altFinalSet.add(candidate);
      }

      // Also include top alternative for the latest finalized phrase when available
      if (event.results.length > 0) {
        const lastIdx = event.results.length - 1;
        const lastRes = event.results[lastIdx];
        if (lastRes.isFinal && lastRes.length > 1) {
          const priorParts: string[] = [];
          for (let i = 0; i < lastIdx; i++) {
            const t = event.results[i][0]?.transcript?.trim();
            if (t) priorParts.push(t);
          }
          const priorCombined = `${finalizedText} ${priorParts.join(' ')}`.replace(/\s+/g, ' ').trim();
          for (let a = 1; a < Math.min(5, lastRes.length); a++) {
            const altText = lastRes[a]?.transcript?.trim();
            if (altText) {
              altFinalSet.add(`${priorCombined} ${altText}`.replace(/\s+/g, ' ').trim());
            }
          }
        }
      }

      handlers.onTranscript(combined, gotFinal, Array.from(altFinalSet));
    };

    rec.onerror = (ev) => {
      const code = ev?.error ?? 'unknown';
      if (code === 'no-speech' || code === 'aborted') return; // Wait silently for speaker
      if (
        code === 'not-allowed' ||
        code === 'service-not-allowed' ||
        code === 'audio-capture' ||
        code === 'network'
      ) {
        userStopped = true;
      }
      handlers.onError(code);
    };

    rec.onend = () => {
      if (sessionFinal) {
        finalizedText = `${finalizedText} ${sessionFinal}`.replace(/\s+/g, ' ').trim();
        sessionFinal = '';
      }
      if (!userStopped && handlers.keepAlive !== false && !hasEnded) {
        // Seamlessly keep microphone listening across browser silence timeouts
        restartTimer = window.setTimeout(() => {
          if (!userStopped && !hasEnded) {
            try {
              launch();
            } catch {
              finishOnce();
            }
          }
        }, 140);
        return;
      }
      finishOnce();
    };

    rec.start();
  };

  launch();

  return {
    stop: (silent = false) => {
      userStopped = true;
      if (silent) suppressEnd = true;
      if (restartTimer !== null) {
        window.clearTimeout(restartTimer);
        restartTimer = null;
      }
      try {
        activeRec?.stop();
      } catch {
        // Ignore stop race
      }
      // Guarantee onEnd fires promptly even if browser delays or drops SpeechRecognition.onend
      window.setTimeout(finishOnce, 180);
    },
  };
}
