// Real human male Hafiz / Qari audio playback helper (word-by-word & ayah-by-ayah).
// Uses authentic Quranic MP3 recordings instead of synthetic TTS spelling voices:
// - Word-by-word: audio.qurancdn.com/wbw/{SSS}_{AAA}_{WWW}.mp3
// - Ayah teaching (Muallim): Sheikh Mahmoud Khalil Al-Husary (Husary_Muallim_128kbps)

export interface HafizAudioCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

let activeAudio: HTMLAudioElement | null = null;
let activeToken = 0;

function pad3(n: number): string {
  return String(Math.max(1, Math.floor(n))).padStart(3, '0');
}

export function getWordByWordAudioUrl(
  surahNumber: number,
  ayahNumberInSurah: number,
  wordIndex: number,
): string {
  return `https://audio.qurancdn.com/wbw/${pad3(surahNumber)}_${pad3(ayahNumberInSurah)}_${pad3(
    wordIndex + 1,
  )}.mp3`;
}

export function getHusaryMuallimAyahUrl(
  surahNumber: number,
  ayahNumberInSurah: number,
): string {
  return `https://everyayah.com/data/Husary_Muallim_128kbps/${pad3(surahNumber)}${pad3(
    ayahNumberInSurah,
  )}.mp3`;
}

export function getHusaryAyahUrl(
  surahNumber: number,
  ayahNumberInSurah: number,
): string {
  return `https://everyayah.com/data/Husary_128kbps/${pad3(surahNumber)}${pad3(
    ayahNumberInSurah,
  )}.mp3`;
}

export function getAlafasyAyahUrl(
  surahNumber: number,
  ayahNumberInSurah: number,
): string {
  return `https://everyayah.com/data/Alafasy_128kbps/${pad3(surahNumber)}${pad3(
    ayahNumberInSurah,
  )}.mp3`;
}

export function stopHafizAudio(): void {
  activeToken += 1;
  if (activeAudio) {
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio.oncanplay = null;
    activeAudio.pause();
    activeAudio.src = '';
    activeAudio = null;
  }
}

function playUrlSequence(
  urls: string[],
  callbacks?: HafizAudioCallbacks,
  playbackRate = 1,
): void {
  stopHafizAudio();
  const token = activeToken;

  const tryIndex = (idx: number) => {
    if (token !== activeToken) return;
    if (idx >= urls.length) {
      activeAudio = null;
      callbacks?.onError?.();
      return;
    }

    const url = urls[idx];
    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.playbackRate = playbackRate;
    activeAudio = audio;

    let settled = false;

    const handleFail = () => {
      if (settled || token !== activeToken) return;
      settled = true;
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.src = '';
      tryIndex(idx + 1);
    };

    audio.onended = () => {
      if (token !== activeToken) return;
      activeAudio = null;
      callbacks?.onEnd?.();
    };

    audio.onerror = handleFail;

    callbacks?.onStart?.();
    audio.play().catch(handleFail);
  };

  tryIndex(0);
}

/**
 * Plays a real male Hafiz recording of the exact Quranic word.
 * Falls back cleanly to callbacks.onError if the word MP3 is unavailable (e.g., offline).
 */
export function playHafizWordAudio(
  surahNumber: number,
  ayahNumberInSurah: number,
  wordIndex: number,
  callbacks?: HafizAudioCallbacks,
): void {
  const wbwUrl = getWordByWordAudioUrl(surahNumber, ayahNumberInSurah, wordIndex);
  playUrlSequence([wbwUrl], callbacks, 0.96);
}

/**
 * Plays a real male Hafiz teaching recitation (Sheikh Mahmoud Khalil Al-Husary — Muallim)
 * for an ayah, falling back to standard Husary and then Alafasy MP3 if needed.
 */
export function playHafizAyahAudio(
  surahNumber: number,
  ayahNumberInSurah: number,
  callbacks?: HafizAudioCallbacks,
  playbackRate = 1,
): void {
  const urls = [
    getHusaryMuallimAyahUrl(surahNumber, ayahNumberInSurah),
    getHusaryAyahUrl(surahNumber, ayahNumberInSurah),
    getAlafasyAyahUrl(surahNumber, ayahNumberInSurah),
  ];
  playUrlSequence(urls, callbacks, playbackRate);
}
