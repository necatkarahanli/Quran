import { getGlobalAyahNumber } from './localQuranDb';
import {
  fetchAndCacheWordAudioUrl,
  getAnyCachedAudioBlob,
  saveAudioBlobOffline,
} from './offlineDb';

// Real human male Hafiz / Qari audio playback helper (word-by-word & ayah-by-ayah).
// Uses authentic Quranic MP3 recordings instead of synthetic TTS spelling voices,
// with automatic IndexedDB & Cache Storage offline persistence:
// - Word-by-word: audio.qurancdn.com/wbw/{SSS}_{AAA}_{WWW}.mp3
// - Ayah teaching (Muallim): Sheikh Mahmoud Khalil Al-Husary (Husary_Muallim_128kbps)

export interface HafizAudioCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

let activeAudio: HTMLAudioElement | null = null;
let activeBlobUrl: string | null = null;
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
  if (activeBlobUrl) {
    URL.revokeObjectURL(activeBlobUrl);
    activeBlobUrl = null;
  }
}

function playSingleAudioUrl(
  url: string,
  callbacks?: HafizAudioCallbacks,
  playbackRate = 1,
  isBlobUrl = false,
  onFail?: () => void,
): void {
  const token = activeToken;
  const audio = new Audio(url);
  audio.preload = 'auto';
  audio.playbackRate = playbackRate;
  activeAudio = audio;
  if (isBlobUrl) activeBlobUrl = url;

  let settled = false;
  const handleFail = () => {
    if (settled || token !== activeToken) return;
    settled = true;
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio.src = '';
    if (isBlobUrl && activeBlobUrl === url) {
      URL.revokeObjectURL(url);
      activeBlobUrl = null;
    }
    if (onFail) onFail();
    else {
      activeAudio = null;
      callbacks?.onError?.();
    }
  };

  audio.onended = () => {
    if (token !== activeToken) return;
    activeAudio = null;
    if (isBlobUrl && activeBlobUrl === url) {
      URL.revokeObjectURL(url);
      activeBlobUrl = null;
    }
    callbacks?.onEnd?.();
  };

  audio.onerror = handleFail;
  callbacks?.onStart?.();
  audio.play().catch(handleFail);
}

function playUrlSequence(
  urls: string[],
  callbacks?: HafizAudioCallbacks,
  playbackRate = 1,
  cacheAyahInfo?: { ayahNumber: number; reciterId: string },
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
    // If online & ayah info provided, opportunistically cache the MP3 into IndexedDB so next offline play works!
    if (cacheAyahInfo && typeof navigator !== 'undefined' && navigator.onLine) {
      fetch(url)
        .then(async (res) => {
          if (!res.ok) return;
          const blob = await res.blob();
          if (blob.size > 500) {
            await saveAudioBlobOffline(cacheAyahInfo.ayahNumber, blob, cacheAyahInfo.reciterId);
          }
        })
        .catch(() => {});
    }

    playSingleAudioUrl(url, callbacks, playbackRate, false, () => tryIndex(idx + 1));
  };

  tryIndex(0);
}

/**
 * Plays a real male Hafiz recording of the exact Quranic word.
 * Checks offline Cache Storage first so previously heard words play with zero internet.
 */
export function playHafizWordAudio(
  surahNumber: number,
  ayahNumberInSurah: number,
  wordIndex: number,
  callbacks?: HafizAudioCallbacks,
): void {
  stopHafizAudio();
  const token = activeToken;
  const wbwUrl = getWordByWordAudioUrl(surahNumber, ayahNumberInSurah, wordIndex);

  fetchAndCacheWordAudioUrl(wbwUrl)
    .then((resolvedUrl) => {
      if (token !== activeToken) {
        if (resolvedUrl?.startsWith('blob:')) URL.revokeObjectURL(resolvedUrl);
        return;
      }
      if (resolvedUrl) {
        playSingleAudioUrl(resolvedUrl, callbacks, 0.96, resolvedUrl.startsWith('blob:'));
      } else {
        callbacks?.onError?.();
      }
    })
    .catch(() => {
      if (token === activeToken) callbacks?.onError?.();
    });
}

/**
 * Plays a real male Hafiz teaching recitation (Sheikh Mahmoud Khalil Al-Husary — Muallim)
 * for an ayah. Checks IndexedDB offline cache FIRST (including any downloaded reciter),
 * and caches online streams automatically so they work offline afterwards.
 */
export function playHafizAyahAudio(
  surahNumber: number,
  ayahNumberInSurah: number,
  callbacks?: HafizAudioCallbacks,
  playbackRate = 1,
): void {
  stopHafizAudio();
  const token = activeToken;
  const globalAyahNumber = getGlobalAyahNumber(surahNumber, ayahNumberInSurah);

  getAnyCachedAudioBlob(globalAyahNumber, 'ar.husary')
    .then((hit) => {
      if (token !== activeToken) return;
      if (hit?.blob) {
        const blobUrl = URL.createObjectURL(hit.blob);
        playSingleAudioUrl(blobUrl, callbacks, playbackRate, true);
        return;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        callbacks?.onError?.();
        return;
      }
      const urls = [
        getHusaryMuallimAyahUrl(surahNumber, ayahNumberInSurah),
        getHusaryAyahUrl(surahNumber, ayahNumberInSurah),
        getAlafasyAyahUrl(surahNumber, ayahNumberInSurah),
      ];
      playUrlSequence(urls, callbacks, playbackRate, {
        ayahNumber: globalAyahNumber,
        reciterId: 'ar.husary',
      });
    })
    .catch(() => {
      if (token !== activeToken) return;
      const urls = [
        getHusaryMuallimAyahUrl(surahNumber, ayahNumberInSurah),
        getHusaryAyahUrl(surahNumber, ayahNumberInSurah),
        getAlafasyAyahUrl(surahNumber, ayahNumberInSurah),
      ];
      playUrlSequence(urls, callbacks, playbackRate);
    });
}
