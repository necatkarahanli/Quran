/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronsLeft,
  CornerDownLeft,
  EyeOff,
  Hash,
  Layers,
  Loader2,
  Mic,
  Pause,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { TopBar } from './components/TopBar';
import { MushafStage } from './components/MushafStage';
import { JuzBrowser } from './components/JuzBrowser';
import { SurahBrowser } from './components/SurahBrowser';
import { HizbBrowser } from './components/HizbBrowser';
import { BookmarksBrowser } from './components/BookmarksBrowser';
import { MushafAnalyzerSheet, type MadinaLineMetric } from './components/MushafAnalyzerSheet';
import { DesktopMushafCompanion } from './components/DesktopMushafCompanion';
import type { ActiveTajweedRule } from './utils/tajweed';
import type { MadinaLayoutId } from './types';
import { ProgressView } from './components/ProgressView';
import { TodayView } from './components/TodayView';
import { MistakesView } from './components/MistakesView';
import { SettingsModal } from './components/SettingsModal';
import { MushafLayoutSheet } from './components/MushafLayoutSheet';
import { ReciterManagerModal } from './components/ReciterManagerModal';
import { LearningCourseView } from './components/LearningCourseView';
import { TajweedCorrectionView } from './components/TajweedCorrectionView';
import { VoiceSearchModal } from './components/VoiceSearchModal';
import { AyahLongPressSheet, type AyahLongPressTarget } from './components/AyahLongPressSheet';
import { PageMemorizeSheet } from './components/PageMemorizeSheet';
import { GoToPageModal } from './components/GoToPageModal';
import { OpeningBookSplash } from './components/OpeningBookSplash';
import { useIdleWakeLock } from './utils/wakeLock';
import { TRANSLATIONS } from './i18n/translations';
import { JUZ_LIST, getJuzForPage, getSurahLocalizedName } from './data/quranIndex';
import { getBundledPage } from './data/bundledPages';
import { getAyahAudioUrlCandidates } from './data/reciters';
import {
  attachTranslationsToPage,
  fetchTranslationOnline,
  loadLocalQuranPage,
} from './utils/localQuranDb';
import {
  fetchIndoPak15Page,
  getCachedIndoPak15Page,
  prefetchIndoPak15Neighbors,
  type IndoPak15PageData,
} from './services/indopakLayoutApi';
import { alignRecitation, normalizeArabicWord, pickBestTranscriptCandidate } from './utils/arabicAlign';
import {
  clearOfflineVault,
  downloadReciterAyahsOffline,
  downloadWordAudioPackOffline,
  fetchAndCacheAudioUrl,
  getAnyCachedAudioBlob,
  getCachedAyahSetForReciter,
  getCachedPageOffline,
  getOfflineStats,
  savePageOffline,
} from './utils/offlineDb';
import { getWordByWordAudioUrl } from './utils/hafizAudio';
import {
  playMistakeChime,
  playStartEndCue,
  speakArabicOffline,
  stopOfflineSpeech,
  triggerHapticAlert,
} from './utils/audioFeedback';
import { isOfflineSpeechSupported, startOfflineArabicSpeech } from './utils/speechOffline';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  getTodayKey,
  loadUserState,
  recordRecitationInState,
  saveUserState,
} from './utils/storage';
import type {
  AppSection,
  CustomReciter,
  FeedbackSettings,
  HideMode,
  HifzPlanState,
  Language,
  MistakeItem,
  PracticeMode,
  QuranAyah,
  QuranPageData,
  QuranWord,
  ReadingThemeId,
  RecitationResult,
  ThemePreference,
  UserState,
  ViewMode,
} from './types';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.onerror = () => reject(new Error('Failed to read audio blob.'));
    reader.readAsDataURL(blob);
  });
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

const DEFAULT_MIC_BARS = [0.18, 0.25, 0.22, 0.3, 0.2, 0.28, 0.24, 0.19, 0.26, 0.2, 0.23, 0.17];

export default function App() {
  useIdleWakeLock(10 * 60 * 1000);
  const isOnline = useOnlineStatus();
  const [showSplash, setShowSplash] = useState<boolean>(true);
  const [splashPreview, setSplashPreview] = useState<boolean>(false);
  const [userState, setUserState] = useState<UserState>(() => loadUserState());
  const [activeSection, setActiveSection] = useState<AppSection>('today');
  const [returnSection, setReturnSection] = useState<AppSection>('today');
  const [indexSubTab, setIndexSubTab] = useState<'juz' | 'surahs' | 'hizb' | 'bookmarks'>('juz');
  const [pageJumpInput, setPageJumpInput] = useState<string>('');
  const [focusedTajweedRule, setFocusedTajweedRule] = useState<ActiveTajweedRule | null>(null);
  const [analyzerOpen, setAnalyzerOpen] = useState<boolean>(false);
  const [madinaLineMetrics, setMadinaLineMetrics] = useState<MadinaLineMetric[]>([]);
  const [currentPage, setCurrentPage] = useState<number>(() => loadUserState().lastPage);
  const [indopakPage, setIndopakPage] = useState<number>(() =>
    Math.max(1, Math.min(610, loadUserState().lastPage)),
  );
  // Restore user's chosen default Mushaf layout until they change it
  const [viewMode, setViewModeState] = useState<ViewMode>(
    () => loadUserState().defaultViewMode || 'medina',
  );
  const handleChangeViewMode = useCallback((next: ViewMode) => {
    setViewModeState(next);
    if (next !== 'mahfuz') {
      mahfuzContinuousRef.current = false;
      setMahfuzActivePageData(null);
    }
    setUserState((prev) => ({ ...prev, defaultViewMode: next }));
  }, []);
  const [practiceMode, setPracticeMode] = useState<PracticeMode>('read');
  const [hideMode, setHideMode] = useState<HideMode>('lines');
  const [revealedWordIds, setRevealedWordIds] = useState<Set<string>>(() => new Set());
  const [showTranslation, setShowTranslation] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [layoutSheetOpen, setLayoutSheetOpen] = useState<boolean>(false);
  const [pageMistakesOpen, setPageMistakesOpen] = useState<boolean>(false);
  const [reciterManagerOpen, setReciterManagerOpen] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [goToPageOpen, setGoToPageOpen] = useState<boolean>(false);
  const [pageAudioCachedCount, setPageAudioCachedCount] = useState<number>(0);

  // Offline storage stats & batch downloader
  const [offlineStats, setOfflineStats] = useState<{
    cachedUniquePages: number;
    cachedAudioCount: number;
    reciterAudioCounts: Record<string, number>;
  }>({ cachedUniquePages: 0, cachedAudioCount: 0, reciterAudioCounts: {} });
  const [downloadProgress, setDownloadProgress] = useState({
    active: false,
    label: '',
    current: 0,
    total: 0,
  });
  const cancelDownloadRef = useRef<boolean>(false);

  // Quran page fetch state
  const [pageData, setPageData] = useState<QuranPageData | null>(null);
  const [pageLoading, setPageLoading] = useState<boolean>(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  // Authentic 15-line Pakistani Mushaf (610 pages, word-level lines 1..15)
  const [indopak15Page, setIndopak15Page] = useState<IndoPak15PageData | null>(null);
  // Active 2-page sliding window emitted by Mahfuz continuous reading so live mic matches scrolled Surah/Juz
  const [mahfuzActivePageData, setMahfuzActivePageData] = useState<QuranPageData | null>(null);
  const mahfuzContinuousRef = useRef<boolean>(false);
  const isPakistaniHtmlView = viewMode === 'pakistani-html';
  const recitationPageData =
    isPakistaniHtmlView && indopak15Page?.page === indopakPage
      ? indopak15Page.pageData
      : viewMode === 'mahfuz' && mahfuzActivePageData
        ? mahfuzActivePageData
        : pageData;

  const handleMahfuzActiveDataChange = useCallback(
    (next: QuranPageData | null, isContinuous: boolean) => {
      mahfuzContinuousRef.current = isContinuous;
      setMahfuzActivePageData(next);
    },
    [],
  );

  // Recitation / alignment state
  const [focusedAyahNumber, setFocusedAyahNumber] = useState<number | null>(null);
  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);
  const [ayahMenuTarget, setAyahMenuTarget] = useState<AyahLongPressTarget | null>(null);
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [result, setResult] = useState<RecitationResult | null>(null);
  const [coachTip, setCoachTip] = useState<string>('');
  const [isLoadingTip, setIsLoadingTip] = useState<boolean>(false);

  // Recording state
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [micLevels, setMicLevels] = useState<number[]>(DEFAULT_MIC_BARS);

  // TTS correction audio state
  const [isGeneratingTts, setIsGeneratingTts] = useState<boolean>(false);
  const [isPlayingTts, setIsPlayingTts] = useState<boolean>(false);
  const [ttsSpokenText, setTtsSpokenText] = useState<string>('');

  // Reference ayah audio (Alafasy / cached MP3 / offline speech fallback)
  const [playingAyahNumber, setPlayingAyahNumber] = useState<number | null>(null);
  const [isPlayingPageAudio, setIsPlayingPageAudio] = useState<boolean>(false);
  const [playingAyahIndex, setPlayingAyahIndex] = useState<number | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);

  // Refs for media resources
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const offlineSpeechRef = useRef<{ stop: (silent?: boolean) => void } | null>(null);
  const offlineTranscriptRef = useRef<string>('');
  const liveCursorRef = useRef<number>(0);
  const startFromWordIdRef = useRef<string | null>(null);
  const lastStoppedWordIdRef = useRef<string | null>(null);
  const bypassedWrongWordsRef = useRef<Record<string, string>>({});
  const wrongAttemptsRef = useRef<Record<string, number>>({});
  const lastWrongInfoRef = useRef<{
    wordId: string;
    normSpoken: string;
    tokenCount: number;
    rawLen: number;
  } | null>(null);
  const lastLiveResultRef = useRef<RecitationResult | null>(null);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const autoAdvanceGuardPageRef = useRef<number | null>(null);
  const recitationPageDataRef = useRef<QuranPageData | null>(null);
  const focusedAyahRef = useRef<number | null>(null);
  const viewModeRef = useRef<ViewMode>(viewMode);
  const settingsRef = useRef<FeedbackSettings>(userState.settings);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const refAudioRef = useRef<HTMLAudioElement | null>(null);
  const refObjectUrlRef = useRef<string | null>(null);
  const pageQueueActiveRef = useRef<boolean>(false);

  const language = userState.language;
  const theme = userState.theme;
  const settings = userState.settings;
  const fontSize = settings.quranFontSize || 30;
  const t = TRANSLATIONS[language];

  const refreshOfflineStats = useCallback(() => {
    getOfflineStats().then(setOfflineStats).catch(() => {});
  }, []);

  useEffect(() => {
    refreshOfflineStats();
  }, [refreshOfflineStats]);

  // Fetch exact 15-line Pakistani Mushaf page data (1..610) when in pakistani-html mode
  useEffect(() => {
    if (!isPakistaniHtmlView) return;
    const cached = getCachedIndoPak15Page(indopakPage);
    if (cached) {
      setIndopak15Page(cached);
      prefetchIndoPak15Neighbors(indopakPage, language);
      return;
    }
    let cancelled = false;
    fetchIndoPak15Page(indopakPage, language).then((data) => {
      if (cancelled || !data) return;
      setIndopak15Page(data);
      prefetchIndoPak15Neighbors(indopakPage, language);
    });
    return () => {
      cancelled = true;
    };
  }, [indopakPage, isPakistaniHtmlView, language, reloadNonce]);

  // Pre-seed bundled pages (1, 562, 604) into IndexedDB on first mount so offline stats reflect them immediately
  useEffect(() => {
    (async () => {
      for (const pg of [1, 562, 604]) {
        const existing = await getCachedPageOffline(pg, 'tr');
        if (!existing) {
          const seeded = getBundledPage(pg, language);
          if (seeded) await savePageOffline(seeded);
        }
      }
      refreshOfflineStats();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync HTML dir, lang, and dark mode class
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = t.dir;
  }, [language, t.dir]);

  const themePreference: ThemePreference = userState.themePreference ?? 'auto';
  const readingTheme: ReadingThemeId = userState.readingTheme ?? 'classic';

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const apply = () => {
      const paletteForcesDark = readingTheme === 'dusk' || readingTheme === 'charcoal';
      const resolvedDark =
        paletteForcesDark ||
        themePreference === 'dark' ||
        (themePreference === 'auto' && Boolean(mq?.matches));
      document.documentElement.classList.toggle('dark', resolvedDark);
      document.documentElement.dataset.readingTheme = readingTheme;
      const metaColorMap: Record<ReadingThemeId, string> = {
        classic: resolvedDark ? '#161616' : '#f5f5f7',
        sepia: '#f5ebd6',
        sand: '#efe7d8',
        sage: '#eaf2ec',
        dusk: '#131c28',
        charcoal: '#161616',
      };
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', metaColorMap[readingTheme] || '#f5f5f7');
      }
      setUserState((prev) =>
        prev.theme === (resolvedDark ? 'dark' : 'light')
          ? prev
          : { ...prev, theme: resolvedDark ? 'dark' : 'light' },
      );
    };
    apply();
    if (themePreference === 'auto' && mq) {
      mq.addEventListener?.('change', apply);
      return () => mq.removeEventListener?.('change', apply);
    }
  }, [themePreference, readingTheme]);

  useEffect(() => {
    const fontFamilyMap: Record<string, string> = {
      scheherazade: '"Scheherazade New", "Amiri Quran", serif',
      'amiri-quran': '"Amiri Quran", "Scheherazade New", serif',
      amiri: '"Amiri", "Scheherazade New", serif',
      'noto-naskh': '"Noto Naskh Arabic", "Scheherazade New", serif',
    };
    const chosen = fontFamilyMap[settings.quranFont || 'scheherazade'] || fontFamilyMap.scheherazade;
    document.documentElement.style.setProperty('--active-quran-font', chosen);
  }, [settings.quranFont]);

  useEffect(() => {
    saveUserState(userState);
  }, [userState]);

  const stopTtsAudio = useCallback(() => {
    stopOfflineSpeech();
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.src = '';
      ttsAudioRef.current = null;
    }
    setIsPlayingTts(false);
    setTtsSpokenText('');
  }, []);

  const stopRefAudio = useCallback(() => {
    pageQueueActiveRef.current = false;
    stopOfflineSpeech();
    if (refAudioRef.current) {
      refAudioRef.current.pause();
      refAudioRef.current.src = '';
      refAudioRef.current = null;
    }
    if (refObjectUrlRef.current) {
      URL.revokeObjectURL(refObjectUrlRef.current);
      refObjectUrlRef.current = null;
    }
    setPlayingAyahNumber(null);
    setIsPlayingPageAudio(false);
    setPlayingAyahIndex(null);
  }, []);

  const cleanupMicResources = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
    }
    setMicLevels(DEFAULT_MIC_BARS);
  }, []);

  useEffect(() => {
    return () => {
      cleanupMicResources();
      stopTtsAudio();
      stopRefAudio();
    };
  }, [cleanupMicResources, stopTtsAudio, stopRefAudio]);

  // Zero-backend Offline-first Quran page loader:
  // IndexedDB -> Bundled Local 604-Page Medina JSON (0ms, zero server!) -> Optional online translation enrichment
  useEffect(() => {
    let cancelled = false;
    setPageError(null);

    (async () => {
      const cached = await getCachedPageOffline(currentPage, language);
      const localFull = cached ? null : await loadLocalQuranPage(currentPage, language);
      const initial = cached ?? localFull ?? getBundledPage(currentPage, language);

      if (!cancelled && initial) {
        setPageData(initial);
        setPageLoading(false);
      } else if (!cancelled) {
        setPageLoading(true);
      }

      // If we didn't have it in IndexedDB yet, save the local page immediately so offline vault stays updated
      const basePage = cached ?? localFull;
      if (!cached && localFull) {
        savePageOffline(localFull).catch(() => {});
      }

      if (!basePage) {
        if (!cancelled) {
          setPageData(null);
          setPageError(t.errors.pageOfflineMissing);
          setPageLoading(false);
        }
        return;
      }

      // Only connect online when user explicitly has internet and wants translations for non-Arabic UI
      const needTranslation =
        isOnline &&
        language !== 'ar' &&
        (basePage.lang !== language || !basePage.translationEdition || reloadNonce > 0);

      if (!needTranslation) return;

      const translation = await fetchTranslationOnline(currentPage, language);
      if (!translation || cancelled) return;

      const enriched: QuranPageData = {
        ...attachTranslationsToPage(basePage, translation, language),
        source: 'indexeddb',
      };
      await savePageOffline(enriched).catch(() => {});
      if (!cancelled) {
        setPageData(enriched);
        refreshOfflineStats();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentPage, language, isOnline, reloadNonce, refreshOfflineStats, t.errors.pageOfflineMissing]);

  const handleGoToPage = useCallback(
    (page: number, startMemorize = false) => {
      const clamped = Math.max(1, Math.min(604, Math.floor(page)));
      stopTtsAudio();
      stopRefAudio();
      if (offlineSpeechRef.current) {
        offlineSpeechRef.current.stop(true);
        offlineSpeechRef.current = null;
      }
      if (isRecording && mediaRecorderRef.current) {
        mediaRecorderRef.current.stop();
      }
      setCurrentPage(clamped);
      setIndopakPage(Math.max(1, Math.min(610, clamped)));
      setActiveSection((prev) => {
        if (prev !== 'mushaf') setReturnSection(prev);
        return 'mushaf';
      });
      if (startMemorize) {
        setPracticeMode('memorize');
        if (hideMode === 'none') setHideMode('blocks');
      }
      liveCursorRef.current = 0;
      lastStoppedWordIdRef.current = null;
      bypassedWrongWordsRef.current = {};
      wrongAttemptsRef.current = {};
      lastWrongInfoRef.current = null;
      lastLiveResultRef.current = null;
      setFocusedAyahNumber(null);
      setSelectedWordId(null);
      setLiveTranscript('');
      setResult(null);
      setCoachTip('');
      setRevealedWordIds(new Set());
      setActionError(null);
      setUserState((prev) => ({ ...prev, lastPage: clamped }));
    },
    [hideMode, isRecording, stopRefAudio, stopTtsAudio],
  );

  const handleUpdateSettings = useCallback((patch: Partial<FeedbackSettings>) => {
    setUserState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const handleChangeLanguage = useCallback((lang: Language) => {
    setUserState((prev) => ({ ...prev, language: lang }));
  }, []);

  const handleToggleTheme = useCallback(() => {
    setUserState((prev) => {
      const nextTheme = prev.theme === 'dark' ? 'light' : 'dark';
      return {
        ...prev,
        theme: nextTheme,
        themePreference: nextTheme,
      };
    });
  }, []);

  const handleChangeThemePreference = useCallback((pref: ThemePreference) => {
    const mqDark =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    const resolvedTheme =
      pref === 'dark' ? 'dark' : pref === 'light' ? 'light' : mqDark ? 'dark' : 'light';
    setUserState((prev) => ({
      ...prev,
      themePreference: pref,
      theme: resolvedTheme,
      readingTheme:
        resolvedTheme === 'dark' &&
        prev.readingTheme !== 'dusk' &&
        prev.readingTheme !== 'charcoal'
          ? 'charcoal'
          : resolvedTheme === 'light' &&
              (prev.readingTheme === 'dusk' || prev.readingTheme === 'charcoal')
            ? 'classic'
            : prev.readingTheme ?? 'classic',
    }));
  }, []);

  const handleChangeReadingTheme = useCallback((palette: ReadingThemeId) => {
    const isDarkPalette = palette === 'dusk' || palette === 'charcoal';
    setUserState((prev) => ({
      ...prev,
      readingTheme: palette,
      theme: isDarkPalette ? 'dark' : 'light',
      themePreference: isDarkPalette ? 'dark' : 'light',
    }));
  }, []);

  const handleClearAllRecitationHistory = useCallback(() => {
    setResult(null);
    setLiveTranscript('');
    setCoachTip('');
    setSelectedWordId(null);
    setUserState((prev) => ({
      ...prev,
      pageProgress: {},
      history: [],
      savedMistakes: [],
      dailyCounts: {},
    }));
  }, []);

  const handleToggleBookmarkForPage = useCallback((pageNum: number) => {
    setUserState((prev) => {
      const exists = prev.bookmarks.includes(pageNum);
      return {
        ...prev,
        bookmarks: exists
          ? prev.bookmarks.filter((p) => p !== pageNum)
          : [...prev.bookmarks, pageNum],
      };
    });
  }, []);

  const handleToggleBookmark = useCallback(() => {
    handleToggleBookmarkForPage(currentPage);
  }, [currentPage, handleToggleBookmarkForPage]);

  const handleChangeMadinaLayout = useCallback((layout: MadinaLayoutId) => {
    setUserState((prev) => {
      const next: UserState = {
        ...prev,
        settings: { ...prev.settings, madinaLayout: layout },
      };
      saveUserState(next);
      return next;
    });
    // quran-madina-html reads data-layout once on custom element registration
    window.setTimeout(() => {
      window.location.reload();
    }, 120);
  }, []);

  const handleStartMemorizeFromHeader = useCallback(() => {
    setActiveSection('mushaf');
    setPracticeMode('memorize');
    if (hideMode === 'none') setHideMode('blocks');
  }, [hideMode]);

  const handleRevealWord = useCallback((wordId: string) => {
    setRevealedWordIds((prev) => {
      const next = new Set(prev);
      next.add(wordId);
      return next;
    });
  }, []);

  const handleRevealAll = useCallback(() => {
    if (!recitationPageData) return;
    const allIds = new Set<string>();
    for (const ayah of recitationPageData.ayahs) {
      for (const w of ayah.words) allIds.add(w.id);
    }
    setRevealedWordIds(allIds);
  }, [recitationPageData]);

  const handleHideAll = useCallback(() => {
    setRevealedWordIds(new Set());
    if (hideMode === 'none') setHideMode('blocks');
  }, [hideMode]);

  // Reveals the next concealed word one at a time ("İpucu" button from Screenshot 10)
  const handleHintNextWord = useCallback(() => {
    if (!recitationPageData) return;
    for (const ayah of recitationPageData.ayahs) {
      for (const w of ayah.words) {
        if (!revealedWordIds.has(w.id)) {
          setRevealedWordIds((prev) => {
            const next = new Set(prev);
            next.add(w.id);
            return next;
          });
          setSelectedWordId(w.id);
          return;
        }
      }
    }
  }, [recitationPageData, revealedWordIds]);

  // Reveals the next ayah that still has any hidden word ("Sonraki Ayeti Önizle" << button)
  const handleHintNextAyah = useCallback(() => {
    if (!recitationPageData) return;
    for (const ayah of recitationPageData.ayahs) {
      const hasHidden = ayah.words.some((w) => !revealedWordIds.has(w.id));
      if (hasHidden) {
        setRevealedWordIds((prev) => {
          const next = new Set(prev);
          for (const w of ayah.words) next.add(w.id);
          return next;
        });
        if (ayah.words[0]) setSelectedWordId(ayah.words[0].id);
        return;
      }
    }
  }, [recitationPageData, revealedWordIds]);

  // Play Voice Correction (Online Gemini 3.8 TTS -> Seamless Offline Arabic SpeechSynthesis fallback!)
  const playTtsCorrection = useCallback(
    async (payload: {
      mode: 'summary' | 'word';
      targetText?: string;
      mistakes?: MistakeItem[];
    }) => {
      stopTtsAudio();
      stopRefAudio();
      setActionError(null);

      const fallbackOfflineText =
        payload.mode === 'word'
          ? payload.targetText ?? ''
          : (payload.mistakes ?? [])
              .filter((m) => m.status !== 'extra' && m.expectedText)
              .slice(0, 8)
              .map((m) => m.expectedText)
              .join(' ... ');

      const runOfflineFallback = () => {
        if (!fallbackOfflineText) return;
        setTtsSpokenText(fallbackOfflineText);
        setIsPlayingTts(true);
        const started = speakArabicOffline(fallbackOfflineText, {
          rate: 0.78,
          onEnd: () => {
            setIsPlayingTts(false);
            setTtsSpokenText('');
          },
          onError: () => {
            setIsPlayingTts(false);
            setTtsSpokenText('');
            setActionError(t.errors.ttsFailed);
          },
        });
        if (!started) {
          setIsPlayingTts(false);
          setTtsSpokenText('');
          setActionError(t.errors.ttsFailed);
        }
      };

      if (!isOnline) {
        runOfflineFallback();
        return;
      }

      setIsGeneratingTts(true);
      try {
        const res = await fetch('/api/recite/tts-correct', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: payload.mode,
            language,
            targetText: payload.targetText,
            mistakes: payload.mistakes?.map((m) => ({
              status: m.status,
              expectedText: m.expectedText,
              spokenText: m.spokenText,
            })),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.audioBase64) {
          throw new Error(typeof data?.error === 'string' ? data.error : t.errors.ttsFailed);
        }

        const mime = typeof data.mimeType === 'string' ? data.mimeType : 'audio/wav';
        const audio = new Audio(`data:${mime};base64,${data.audioBase64}`);
        ttsAudioRef.current = audio;
        setTtsSpokenText(typeof data.spokenText === 'string' ? data.spokenText : '');
        setIsPlayingTts(true);

        audio.onended = () => {
          setIsPlayingTts(false);
          setTtsSpokenText('');
          ttsAudioRef.current = null;
        };
        audio.onerror = () => {
          setIsPlayingTts(false);
          setTtsSpokenText('');
          ttsAudioRef.current = null;
          runOfflineFallback();
        };

        await audio.play();
      } catch {
        // Fallback seamlessly to local Arabic speech synthesis if online TTS fails
        runOfflineFallback();
      } finally {
        setIsGeneratingTts(false);
      }
    },
    [isOnline, language, stopRefAudio, stopTtsAudio, t.errors.ttsFailed],
  );

  // Align recognized text, fire haptic/chime feedback, save to localStorage, and optionally auto-correct!
  const applyTranscriptCheck = useCallback(
    (transcriptText: string, engineUsed: 'gemini' | 'offline-speech' | 'manual') => {
      if (!recitationPageData) return;
      const clean = transcriptText.trim();
      setLiveTranscript(clean);
      if (!clean) {
        setActionError(t.labels.emptyTranscript);
        return;
      }

      const aligned: RecitationResult = {
        ...alignRecitation(recitationPageData.page, recitationPageData.ayahs, clean, focusedAyahNumber, {
          strictHifz: settings.examStrictMode,
          tajweedStrict: settings.tajweedStrictPass,
          detectHarakatErrors: settings.detectHarakatErrors,
          waqfTolerance: true,
        }),
        engineUsed,
      };
      setResult(aligned);
      setCoachTip('');

      if (aligned.mistakes.length > 0) {
        triggerHapticAlert(settings.hapticAlert);
        playMistakeChime(settings.soundAlert);

        const firstMistakeWithWord = aligned.mistakes.find((m) => m.expectedText);
        if (firstMistakeWithWord) {
          const targetWord = recitationPageData.ayahs
            .flatMap((a) => a.words)
            .find(
              (w) =>
                w.surahNumber === firstMistakeWithWord.surahNumber &&
                w.ayahNumberInSurah === firstMistakeWithWord.ayahNumberInSurah &&
                w.wordIndex === firstMistakeWithWord.wordIndex,
            );
          if (targetWord) setSelectedWordId(targetWord.id);
        }

        if (settings.autoVoiceCorrect) {
          playTtsCorrection({ mode: 'summary', mistakes: aligned.mistakes });
        }
      }

      const surahLabel = recitationPageData.surahs
        .map((s) => getSurahLocalizedName(s.number, language, s.englishName))
        .slice(0, 2)
        .join(', ');

      setUserState((prev) => recordRecitationInState(prev, aligned, surahLabel));
    },
    [
      focusedAyahNumber,
      language,
      recitationPageData,
      playTtsCorrection,
      settings.autoVoiceCorrect,
      settings.examStrictMode,
      settings.hapticAlert,
      settings.soundAlert,
      t.labels.emptyTranscript,
    ],
  );

  // Save live stop-on-mistake prefix result once on stop (never overwrite with global skipped words)
  const finalizeLiveSession = useCallback(() => {
    const liveResult = lastLiveResultRef.current;
    lastLiveResultRef.current = null;
    if (liveResult && recitationPageData) {
      setResult(liveResult);
      const surahLabel = recitationPageData.surahs
        .map((s) => getSurahLocalizedName(s.number, language, s.englishName))
        .slice(0, 2)
        .join(', ');
      setUserState((prev) => recordRecitationInState(prev, liveResult, surahLabel));
      return;
    }
    if (offlineTranscriptRef.current.trim()) {
      applyTranscriptCheck(offlineTranscriptRef.current, 'offline-speech');
    } else {
      setActionError(t.labels.emptyTranscript);
    }
  }, [applyTranscriptCheck, language, recitationPageData, t.labels.emptyTranscript]);

  // Start Live Streaming Recitation Tracking (colors each word green in real time, stops immediately on mistake!)
  const handleStartRecording = useCallback(async () => {
    if (!recitationPageData) return;
    setActionError(null);
    stopTtsAudio();
    stopRefAudio();
    playStartEndCue(settings.startEndSound, 'start');

    // Always prefer live streaming recognition when supported so words color immediately while reciting
    const useLiveSpeech = isOfflineSpeechSupported();

    if (useLiveSpeech) {
      offlineTranscriptRef.current = '';
      liveCursorRef.current = 0;
      lastStoppedWordIdRef.current = null;
      bypassedWrongWordsRef.current = {};
      wrongAttemptsRef.current = {};
      lastWrongInfoRef.current = null;
      lastLiveResultRef.current = null;
      autoAdvanceGuardPageRef.current = null;
      if (autoAdvanceTimerRef.current !== null) {
        window.clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
      setLiveTranscript('');
      setResult(null);
      setCoachTip('');
      setSelectedWordId(null);

      // Do NOT open a competing getUserMedia stream while SpeechRecognition is active!
      // Holding getUserMedia open simultaneously starves/blocks SpeechRecognition on Android,
      // WebView, and many desktop browsers, causing silent empty transcripts.
      const handle = startOfflineArabicSpeech({
        keepAlive: true,
        onTranscript: (text, isFinalChunk, alternatives) => {
          const activeData = recitationPageDataRef.current;
          if (!activeData) return;
          const candidates = alternatives && alternatives.length > 0 ? alternatives : [text];
          offlineTranscriptRef.current = text;
          setLiveTranscript(text);
          if (!text.trim()) return;

          const alignOpts = {
            strictHifz: settingsRef.current.examStrictMode,
            tajweedStrict: settingsRef.current.tajweedStrictPass,
            detectHarakatErrors: settingsRef.current.detectHarakatErrors,
            startFromWordId: startFromWordIdRef.current,
            waqfTolerance: true,
            bypassedWrongWords: bypassedWrongWordsRef.current,
          };

          let live = pickBestTranscriptCandidate(
            activeData.page,
            activeData.ayahs,
            candidates,
            focusedAyahRef.current,
            liveCursorRef.current,
            isFinalChunk,
            alignOpts,
          );

          // Persist any words automatically bypassed after 3+ failed attempts in one continuous stream
          if (Object.keys(live.autoBypassedWords).length > 0) {
            Object.assign(bypassedWrongWordsRef.current, live.autoBypassedWords);
            for (const wordId of Object.keys(live.autoBypassedWords)) {
              delete wrongAttemptsRef.current[wordId];
            }
          }

          // Track repeated distinct wrong attempts across chunks/pauses for the current frontier word.
          // After 3 failed attempts without correction, keep the word permanently RED and continue!
          if (live.stoppedAtWordId) {
            const stoppedId = live.stoppedAtWordId;
            const normSpoken = normalizeArabicWord(live.stoppedWrongSpoken);
            const rawLen = (live.result.transcript || text).trim().split(/\s+/).filter(Boolean).length;
            const prev = lastWrongInfoRef.current;

            let delta = 0;
            if (!prev || prev.wordId !== stoppedId) {
              delta = Math.max(1, live.wrongTokensAtFrontier);
            } else if (live.wrongTokensAtFrontier > prev.tokenCount) {
              delta = live.wrongTokensAtFrontier - prev.tokenCount;
            } else if (
              isFinalChunk &&
              !live.continuedAfterWrong &&
              (rawLen !== prev.rawLen || normSpoken !== prev.normSpoken)
            ) {
              delta = 1;
            }

            if (delta > 0) {
              wrongAttemptsRef.current[stoppedId] =
                (wrongAttemptsRef.current[stoppedId] ?? 0) + delta;
            }
            lastWrongInfoRef.current = {
              wordId: stoppedId,
              normSpoken,
              tokenCount: Math.max(prev?.wordId === stoppedId ? prev.tokenCount : 0, live.wrongTokensAtFrontier),
              rawLen,
            };

            const attempts = wrongAttemptsRef.current[stoppedId] ?? 0;
            if (attempts >= 3 && (live.continuedAfterWrong || isFinalChunk)) {
              bypassedWrongWordsRef.current[stoppedId] = live.stoppedWrongSpoken;
              delete wrongAttemptsRef.current[stoppedId];
              lastWrongInfoRef.current = null;
              lastStoppedWordIdRef.current = null;

              live = pickBestTranscriptCandidate(
                activeData.page,
                activeData.ayahs,
                candidates,
                focusedAyahRef.current,
                liveCursorRef.current,
                isFinalChunk,
                {
                  ...alignOpts,
                  bypassedWrongWords: bypassedWrongWordsRef.current,
                },
              );
              if (Object.keys(live.autoBypassedWords).length > 0) {
                Object.assign(bypassedWrongWordsRef.current, live.autoBypassedWords);
              }
            }
          } else {
            lastWrongInfoRef.current = null;
          }

          if (live.result.transcript) {
            offlineTranscriptRef.current = live.result.transcript;
            setLiveTranscript(live.result.transcript);
          }

          liveCursorRef.current = live.lockedCursor;
          lastLiveResultRef.current = live.result;
          setResult(live.result);

          if (live.stoppedAtWordId) {
            if (lastStoppedWordIdRef.current !== live.stoppedAtWordId) {
              lastStoppedWordIdRef.current = live.stoppedAtWordId;
              triggerHapticAlert(settingsRef.current.hapticAlert);
              playMistakeChime(settingsRef.current.soundAlert);
            }
          } else {
            lastStoppedWordIdRef.current = null;
          }

          // Auto-advance to next Mushaf page when current page finishes accurately while reading/memorizing
          // (Skip forced jump in continuous Mahfuz Surah/Juz scroll where the reader already spans pages smoothly)
          if (
            live.allCompleted &&
            !live.stoppedAtWordId &&
            focusedAyahRef.current === null &&
            autoAdvanceGuardPageRef.current !== activeData.page &&
            !(viewModeRef.current === 'mahfuz' && mahfuzContinuousRef.current)
          ) {
            const vm = viewModeRef.current;
            const isIndo =
              vm === 'pakistani-html' || vm === 'indopak-original' || vm === 'indopak-clean';
            const maxPg = isIndo ? 610 : 604;
            if (activeData.page < maxPg) {
              autoAdvanceGuardPageRef.current = activeData.page;
              const nextPg = activeData.page + 1;
              if (autoAdvanceTimerRef.current !== null) {
                window.clearTimeout(autoAdvanceTimerRef.current);
              }
              autoAdvanceTimerRef.current = window.setTimeout(() => {
                autoAdvanceTimerRef.current = null;
                liveCursorRef.current = 0;
                startFromWordIdRef.current = null;
                lastStoppedWordIdRef.current = null;
                bypassedWrongWordsRef.current = {};
                wrongAttemptsRef.current = {};
                lastWrongInfoRef.current = null;
                lastLiveResultRef.current = null;
                offlineTranscriptRef.current = '';
                setResult(null);
                setLiveTranscript('');
                setRevealedWordIds(new Set());
                if (isIndo) {
                  setIndopakPage(nextPg);
                } else {
                  setCurrentPage(nextPg);
                  setUserState((prev) => ({ ...prev, lastPage: nextPg }));
                }
              }, 650);
            }
          }
        },
        onError: (code) => {
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            setActionError(t.errors.micDenied);
            cleanupMicResources();
            setIsRecording(false);
          } else if (code === 'network') {
            setActionError(
              language === 'ug'
                ? 'توردا ئاۋاز تونۇش مۇلازىمىتى ئىشلىمىدى. ئىنتېرنېتنى تەكشۈرۈڭ ياكى Chrome توركۆرگۈچتە ئېچىڭ.'
                : language === 'ar'
                  ? 'تعذر الاتصال بخدمة التعرف الصوتي المباشر. تحقق من الإنترنت أو استخدم متصفح Chrome.'
                  : language === 'en'
                    ? 'Live speech recognition unavailable (network error). On desktop Electron, please check your connection or open in Chrome/Edge.'
                    : 'Canlı ses tanıma servisine ulaşılamadı. Masaüstü sürümünde interneti kontrol edin veya Chrome/Edge tarayıcıdan açın.',
            );
            cleanupMicResources();
            setIsRecording(false);
          } else if (code === 'audio-capture') {
            setActionError(t.errors.micDenied);
            cleanupMicResources();
            setIsRecording(false);
          }
        },
        onEnd: () => {
          offlineSpeechRef.current = null;
          cleanupMicResources();
          setIsRecording(false);
          finalizeLiveSession();
        },
      });

      if (!handle) {
        cleanupMicResources();
        setActionError(t.errors.offlineSpeechUnsupported);
        return;
      }

      offlineSpeechRef.current = handle;
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
      return;
    }

    // Fallback (when browser has no Web Speech API): MediaRecorder -> Server Transcribe
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setActionError(t.errors.micUnsupported);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      try {
        const AudioContextClass =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const audioCtx = new AudioContextClass();
        audioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const dataArr = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(dataArr);
          const bars: number[] = [];
          for (let i = 0; i < 12; i++) bars.push(Math.max(0.14, (dataArr[i * 2] ?? 0) / 255));
          setMicLevels(bars);
          rafRef.current = window.requestAnimationFrame(tick);
        };
        rafRef.current = window.requestAnimationFrame(tick);
      } catch {
        // Ignore visualizer failure
      }

      const preferredMime = pickSupportedAudioMime();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const mimeType = recorder.mimeType || preferredMime || 'audio/webm';
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        cleanupMicResources();
        setIsRecording(false);

        if (chunks.length === 0) {
          setActionError(t.errors.noSpeechDetected);
          return;
        }
        const audioBlob = new Blob(chunks, { type: mimeType });
        if (audioBlob.size < 400) {
          setActionError(t.errors.noSpeechDetected);
          return;
        }

        setIsTranscribing(true);
        setActionError(null);
        try {
          const audioBase64 = await blobToBase64(audioBlob);
          const res = await fetch('/api/recite/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64,
              mimeType,
              page: recitationPageData.page,
              language,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(typeof data?.error === 'string' ? data.error : t.errors.transcribeFailed);
          }

          const transcript = typeof data?.transcript === 'string' ? data.transcript.trim() : '';
          if (!transcript) {
            setLiveTranscript('');
            setActionError(t.labels.emptyTranscript);
          } else {
            applyTranscriptCheck(transcript, 'gemini');
          }
        } catch (err) {
          setActionError(err instanceof Error ? err.message : t.errors.transcribeFailed);
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
    } catch (err) {
      cleanupMicResources();
      setIsRecording(false);
      if (
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
      ) {
        setActionError(t.errors.micDenied);
      } else {
        setActionError(t.errors.micUnsupported);
      }
    }
  }, [
    applyTranscriptCheck,
    cleanupMicResources,
    finalizeLiveSession,
    focusedAyahNumber,
    language,
    recitationPageData,
    settings.examStrictMode,
    settings.hapticAlert,
    settings.soundAlert,
    settings.startEndSound,
    stopRefAudio,
    stopTtsAudio,
    t.errors.micDenied,
    t.errors.micUnsupported,
    t.errors.noSpeechDetected,
    t.errors.offlineSpeechUnsupported,
    t.errors.transcribeFailed,
    t.labels.emptyTranscript,
    t.labels.unclearSpeechHint,
  ]);

  const handleStopRecording = useCallback(() => {
    playStartEndCue(settings.startEndSound, 'end');
    if (offlineSpeechRef.current) {
      offlineSpeechRef.current.stop(true);
      offlineSpeechRef.current = null;
      cleanupMicResources();
      setIsRecording(false);
      finalizeLiveSession();
      return;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }, [cleanupMicResources, finalizeLiveSession, settings.startEndSound]);

  // Offline-aware Reference Audio Playback (IndexedDB Blob -> Network+Cache with bitrate fallback -> Device Speech Fallback!)
  const playAyahAudioByIndex = useCallback(
    async (index: number, continuous: boolean, repeatStep = 1) => {
      if (!pageData) return;
      const ayah = pageData.ayahs[index];
      if (!ayah) {
        stopRefAudio();
        return;
      }

      stopTtsAudio();
      if (refAudioRef.current) {
        refAudioRef.current.pause();
        refAudioRef.current = null;
      }
      if (refObjectUrlRef.current) {
        URL.revokeObjectURL(refObjectUrlRef.current);
        refObjectUrlRef.current = null;
      }

      setPlayingAyahNumber(ayah.number);
      setPlayingAyahIndex(index);
      setIsPlayingPageAudio(continuous);
      pageQueueActiveRef.current = continuous;

      const maxRepeats = Math.max(1, Math.min(5, settings.ayahRepeatCount || 1));
      const candidates = getAyahAudioUrlCandidates(
        settings.reciterId,
        ayah.number,
        userState.customReciters,
      );
      let resolvedUrl = await fetchAndCacheAudioUrl(ayah.number, candidates, settings.reciterId);

      // True offline fallback: if preferred reciter isn't cached yet, play ANY other downloaded Hafiz
      // from IndexedDB before falling back to synthetic speechSynthesis.
      if (!resolvedUrl) {
        const anyCached = await getAnyCachedAudioBlob(ayah.number, settings.reciterId);
        if (anyCached?.blob) {
          resolvedUrl = URL.createObjectURL(anyCached.blob);
        }
      }

      if (!resolvedUrl) {
        // Offline & uncached: speak ayah using browser Arabic speechSynthesis so listening STILL works offline!
        setActionError(t.errors.audioOfflineMissing);
        speakArabicOffline(ayah.text, {
          rate: Math.max(0.65, (settings.playbackRate || 1) * 0.82),
          onEnd: () => {
            if (continuous && pageQueueActiveRef.current && repeatStep < maxRepeats) {
              playAyahAudioByIndex(index, true, repeatStep + 1);
            } else if (continuous && pageQueueActiveRef.current && index + 1 < pageData.ayahs.length) {
              playAyahAudioByIndex(index + 1, true, 1);
            } else {
              stopRefAudio();
            }
          },
          onError: () => stopRefAudio(),
        });
        return;
      }

      if (resolvedUrl.startsWith('blob:')) {
        refObjectUrlRef.current = resolvedUrl;
      }
      refreshOfflineStats();

      const audio = new Audio(resolvedUrl);
      audio.playbackRate = settings.playbackRate || 1;
      refAudioRef.current = audio;

      audio.onended = () => {
        if (repeatStep < maxRepeats && (pageQueueActiveRef.current || !continuous)) {
          if (continuous && !pageQueueActiveRef.current) {
            stopRefAudio();
            return;
          }
          playAyahAudioByIndex(index, continuous, repeatStep + 1);
        } else if (pageQueueActiveRef.current && index + 1 < pageData.ayahs.length) {
          playAyahAudioByIndex(index + 1, true, 1);
        } else {
          stopRefAudio();
        }
      };
      audio.onerror = () => {
        stopRefAudio();
        setActionError(t.errors.audioPlayFailed);
      };
      audio.play().catch(() => {
        stopRefAudio();
        setActionError(t.errors.audioPlayFailed);
      });
    },
    [
      pageData,
      refreshOfflineStats,
      settings.ayahRepeatCount,
      settings.playbackRate,
      settings.reciterId,
      stopRefAudio,
      stopTtsAudio,
      t.errors.audioOfflineMissing,
      t.errors.audioPlayFailed,
      userState.customReciters,
    ],
  );

  const handleTogglePlayAyah = useCallback(
    (ayah: QuranAyah) => {
      if (!pageData) return;
      if (playingAyahNumber === ayah.number) {
        stopRefAudio();
        return;
      }
      const idx = pageData.ayahs.findIndex((a) => a.number === ayah.number);
      if (idx >= 0) playAyahAudioByIndex(idx, false);
    },
    [pageData, playAyahAudioByIndex, playingAyahNumber, stopRefAudio],
  );

  const handleTogglePageAudio = useCallback(() => {
    if (!pageData) return;
    if (isPlayingPageAudio) {
      stopRefAudio();
      return;
    }
    playAyahAudioByIndex(0, true);
    // Silently pre-cache the rest of this page's audio when online so playing once makes it offline-ready!
    if (isOnline && pageData.ayahs.length > 0) {
      const ayahNumbers = pageData.ayahs.map((a) => a.number);
      downloadReciterAyahsOffline({
        reciterId: settings.reciterId,
        ayahNumbers,
        bitrate: 128,
        concurrency: 2,
        isCancelled: () => !pageQueueActiveRef.current,
        onProgress: () => {},
      })
        .then(() => refreshOfflineStats())
        .catch(() => {});
    }
  }, [isOnline, isPlayingPageAudio, pageData, playAyahAudioByIndex, refreshOfflineStats, settings.reciterId, stopRefAudio]);

  // Keep current page offline audio readiness count synced
  useEffect(() => {
    let cancelled = false;
    if (!pageData || pageData.ayahs.length === 0) {
      setPageAudioCachedCount(0);
      return;
    }
    getCachedAyahSetForReciter(settings.reciterId)
      .then((cachedSet) => {
        if (cancelled) return;
        let count = 0;
        for (const a of pageData.ayahs) {
          if (cachedSet.has(a.number)) count++;
        }
        setPageAudioCachedCount(count);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [offlineStats.cachedAudioCount, pageData, settings.reciterId]);

  // Zero-backend Batch Offline Downloader (Local 604-page text + optional translation, concurrent reciter MP3s & word clips)
  const downloadPageRange = useCallback(
    async (pages: number[], label: string, includeAudio: boolean) => {
      if (includeAudio && !isOnline) return;
      cancelDownloadRef.current = false;
      setDownloadProgress({ active: true, label, current: 0, total: pages.length });

      const allAyahNumbers: number[] = [];
      const wordUrls: string[] = [];

      for (let i = 0; i < pages.length; i++) {
        if (cancelDownloadRef.current) break;
        const pg = pages[i];
        try {
          const base = await loadLocalQuranPage(pg, language);
          if (base) {
            let finalPage: QuranPageData = { ...base, source: 'indexeddb' };
            if (isOnline && language !== 'ar') {
              const tr = await fetchTranslationOnline(pg, language);
              if (tr) {
                finalPage = {
                  ...attachTranslationsToPage(base, tr, language),
                  source: 'indexeddb',
                };
              }
            }
            await savePageOffline(finalPage);
            if (includeAudio && Array.isArray(finalPage.ayahs)) {
              for (const ayah of finalPage.ayahs) {
                allAyahNumbers.push(ayah.number);
                if (pages.length <= 3) {
                  for (const w of ayah.words) {
                    wordUrls.push(getWordByWordAudioUrl(ayah.surahNumber, ayah.numberInSurah, w.wordIndex));
                  }
                }
              }
            }
          }
        } catch {
          // Continue remaining pages
        }
        if (!includeAudio) {
          setDownloadProgress({ active: true, label, current: i + 1, total: pages.length });
        }
      }

      if (includeAudio && isOnline && !cancelDownloadRef.current && allAyahNumbers.length > 0) {
        const uniqueAyahs = Array.from(new Set(allAyahNumbers));
        await downloadReciterAyahsOffline({
          reciterId: settings.reciterId,
          ayahNumbers: uniqueAyahs,
          bitrate: 128,
          concurrency: 4,
          isCancelled: () => cancelDownloadRef.current,
          onProgress: (done, total) => {
            setDownloadProgress({ active: true, label, current: done, total });
          },
        });
        if (wordUrls.length > 0 && !cancelDownloadRef.current) {
          await downloadWordAudioPackOffline({
            urls: wordUrls,
            concurrency: 4,
            isCancelled: () => cancelDownloadRef.current,
          });
        }
      }

      setDownloadProgress({ active: false, label: '', current: 0, total: 0 });
      refreshOfflineStats();
    },
    [isOnline, language, refreshOfflineStats, settings.reciterId],
  );

  const handleDownloadCurrentPage = () =>
    downloadPageRange([currentPage], `${t.labels.page} ${currentPage}`, true);

  const handleDownloadCurrentJuz = () => {
    const juz = getJuzForPage(currentPage);
    const pages = Array.from(
      { length: juz.endPage - juz.startPage + 1 },
      (_, i) => juz.startPage + i,
    );
    downloadPageRange(pages, `${t.labels.juz} ${juz.number}`, true);
  };

  const handleDownloadJuz30 = () => {
    const juz30 = JUZ_LIST[29];
    const pages = Array.from(
      { length: juz30.endPage - juz30.startPage + 1 },
      (_, i) => juz30.startPage + i,
    );
    downloadPageRange(pages, `${t.labels.juz} 30`, true);
  };

  const handleDownloadAllText = () => {
    const pages = Array.from({ length: 604 }, (_, i) => i + 1);
    downloadPageRange(pages, t.actions.downloadAllText, false);
  };

  const handleCancelDownload = () => {
    cancelDownloadRef.current = true;
  };

  const handleClearOfflineCache = async () => {
    await clearOfflineVault();
    refreshOfflineStats();
  };

  const handleVoiceCorrectAll = useCallback(() => {
    if (!result) return;
    playTtsCorrection({ mode: 'summary', mistakes: result.mistakes });
  }, [playTtsCorrection, result]);

  const handleVoiceCorrectWord = useCallback(
    (text: string) => {
      playTtsCorrection({ mode: 'word', targetText: text });
    },
    [playTtsCorrection],
  );

  const handleRequestTip = useCallback(async () => {
    if (!result || result.mistakes.length === 0 || !isOnline) return;
    setIsLoadingTip(true);
    setActionError(null);
    try {
      const res = await fetch('/api/recite/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language,
          mistakes: result.mistakes.slice(0, 8),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data?.error === 'string' ? data.error : t.errors.transcribeFailed);
      setCoachTip(typeof data?.tip === 'string' ? data.tip : '');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t.errors.transcribeFailed);
    } finally {
      setIsLoadingTip(false);
    }
  }, [isOnline, language, result, t.errors.transcribeFailed]);

  // Keep refs synchronized with the latest page, mode, focus & settings for live mic callbacks
  useEffect(() => {
    recitationPageDataRef.current = recitationPageData;
    focusedAyahRef.current = focusedAyahNumber;
    viewModeRef.current = viewMode;
    settingsRef.current = userState.settings;
  }, [focusedAyahNumber, recitationPageData, userState.settings, viewMode]);

  const handleSelectWord = useCallback(
    (word: QuranWord) => {
      setSelectedWordId(word.id);
      if (isRecording) return;
      const ayah = recitationPageData?.ayahs.find(
        (a) =>
          a.surahNumber === word.surahNumber &&
          a.numberInSurah === word.ayahNumberInSurah,
      );
      setAyahMenuTarget({
        surahNumber: word.surahNumber,
        ayahNumberInSurah: word.ayahNumberInSurah,
        wordId: word.id,
        wordText: word.text,
        arabicText: ayah?.text,
        cachedTranslation: ayah?.translation,
      });
    },
    [isRecording, recitationPageData],
  );

  const handleStartFromAyah = useCallback(
    (surahNumber: number, ayahNumberInSurah: number, wordId?: string) => {
      const ayah = recitationPageDataRef.current?.ayahs.find(
        (a) => a.surahNumber === surahNumber && a.numberInSurah === ayahNumberInSurah,
      );
      const targetWordId = wordId || ayah?.words[0]?.id || null;
      startFromWordIdRef.current = targetWordId;
      liveCursorRef.current = 0;
      lastStoppedWordIdRef.current = null;
      bypassedWrongWordsRef.current = {};
      wrongAttemptsRef.current = {};
      lastWrongInfoRef.current = null;
      lastLiveResultRef.current = null;
      setFocusedAyahNumber(null);
      setResult(null);
      setLiveTranscript('');
      setSelectedWordId(targetWordId);

      // Reveal words prior to the starting point if in hidden memorize mode so user sees context
      if (practiceMode === 'memorize' && hideMode !== 'none' && recitationPageDataRef.current && targetWordId) {
        const allWords = recitationPageDataRef.current.ayahs.flatMap((a) => a.words);
        const startIdx = allWords.findIndex((w) => w.id === targetWordId);
        if (startIdx > 0) {
          setRevealedWordIds((prev) => {
            const next = new Set(prev);
            for (let i = 0; i < startIdx; i++) next.add(allWords[i].id);
            return next;
          });
        }
      }

      if (offlineSpeechRef.current) {
        offlineSpeechRef.current.stop(true);
        offlineSpeechRef.current = null;
      }
      window.setTimeout(() => {
        handleStartRecording();
      }, 120);
    },
    [handleStartRecording, hideMode, practiceMode],
  );

  const handleSelectMistake = useCallback(
    (mistake: MistakeItem) => {
      if (!recitationPageData) return;
      const targetWord = recitationPageData.ayahs
        .flatMap((a) => a.words)
        .find(
          (w) =>
            w.surahNumber === mistake.surahNumber &&
            w.ayahNumberInSurah === mistake.ayahNumberInSurah &&
            w.wordIndex === mistake.wordIndex,
        );
      if (targetWord) setSelectedWordId(targetWord.id);
    },
    [recitationPageData],
  );

  const handleClearResult = useCallback(() => {
    stopTtsAudio();
    liveCursorRef.current = 0;
    startFromWordIdRef.current = null;
    lastStoppedWordIdRef.current = null;
    bypassedWrongWordsRef.current = {};
    wrongAttemptsRef.current = {};
    lastWrongInfoRef.current = null;
    lastLiveResultRef.current = null;
    setResult(null);
    setLiveTranscript('');
    setCoachTip('');
    setSelectedWordId(null);
    setActionError(null);
  }, [stopTtsAudio]);

  const handleToggleMistakeResolved = useCallback((id: string) => {
    setUserState((prev) => ({
      ...prev,
      savedMistakes: prev.savedMistakes.map((m) =>
        m.id === id ? { ...m, resolved: !m.resolved } : m,
      ),
    }));
  }, []);

  const handleClearResolvedMistakes = useCallback(() => {
    setUserState((prev) => ({
      ...prev,
      savedMistakes: prev.savedMistakes.filter((m) => !m.resolved),
    }));
  }, []);

  const handleUpdateHifzPlan = useCallback((patch: Partial<HifzPlanState>) => {
    setUserState((prev) => ({
      ...prev,
      hifzPlan: { ...prev.hifzPlan, ...patch },
    }));
  }, []);

  const handleCompletePlanPage = useCallback((page: number) => {
    setUserState((prev) => {
      const nextPages = prev.hifzPlan.completedPages.includes(page)
        ? prev.hifzPlan.completedPages
        : [...prev.hifzPlan.completedPages, page];
      return {
        ...prev,
        hifzPlan: {
          ...prev.hifzPlan,
          completedPages: nextPages,
          lastCompletedDate: getTodayKey(),
        },
      };
    });
  }, []);

  const handleOpenCoursePage = useCallback((pg: number) => {
    const clamped = Math.max(1, Math.min(604, Math.floor(pg)));
    setCurrentPage(clamped);
    setUserState((prev) => ({ ...prev, lastPage: clamped }));
    setActiveSection('course');
  }, []);

  const handleAddCustomReciter = useCallback((reciter: CustomReciter) => {
    setUserState((prev) => {
      if (prev.customReciters.some((r) => r.id === reciter.id)) return prev;
      return {
        ...prev,
        customReciters: [...prev.customReciters, reciter].slice(0, 40),
      };
    });
  }, []);

  const handleRemoveCustomReciter = useCallback((id: string) => {
    setUserState((prev) => {
      const nextCustom = prev.customReciters.filter((r) => r.id !== id);
      const nextReciterId = prev.settings.reciterId === id ? 'ar.alafasy' : prev.settings.reciterId;
      return {
        ...prev,
        customReciters: nextCustom,
        settings: { ...prev.settings, reciterId: nextReciterId },
      };
    });
  }, []);

  const currentJuz = getJuzForPage(currentPage).number;
  const currentSurahLabel = pageData?.surahs?.length
    ? pageData.surahs
        .map((s) => getSurahLocalizedName(s.number, language, s.englishName))
        .slice(0, 2)
        .join(' · ')
    : t.brand;

  const handleSelectSection = useCallback(
    (next: AppSection) => {
      if (next === 'mushaf' && activeSection !== 'mushaf') {
        setReturnSection(activeSection);
      }
      setActiveSection(next);
    },
    [activeSection],
  );

  const handleExitMushaf = useCallback(() => {
    stopTtsAudio();
    stopRefAudio();
    if (offlineSpeechRef.current) {
      offlineSpeechRef.current.stop(true);
      offlineSpeechRef.current = null;
    }
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
    }
    liveCursorRef.current = 0;
    lastStoppedWordIdRef.current = null;
    bypassedWrongWordsRef.current = {};
    wrongAttemptsRef.current = {};
    lastWrongInfoRef.current = null;
    lastLiveResultRef.current = null;
    setActiveSection(returnSection === 'mushaf' ? 'today' : returnSection);
  }, [isRecording, returnSection, stopRefAudio, stopTtsAudio]);

  // Phone hardware / browser Back button support: steps back ONE layer at a time
  // (topmost modal/sheet -> fullscreen Mushaf -> previous section -> home)
  const pushedHistoryDepthRef = useRef<number>(0);
  const skipPopCountRef = useRef<number>(0);
  const backHandlersRef = useRef({
    splashPreviewOpen: false,
    analyzerOpen: false,
    focusedRule: false,
    pageMistakesOpen: false,
    ayahMenuOpen: false,
    searchOpen: false,
    reciterManagerOpen: false,
    settingsOpen: false,
    layoutSheetOpen: false,
    goToPageOpen: false,
    activeSection: 'today' as AppSection,
    exitMushaf: () => {},
  });

  useEffect(() => {
    backHandlersRef.current = {
      splashPreviewOpen: showSplash && splashPreview,
      analyzerOpen,
      focusedRule: Boolean(focusedTajweedRule),
      pageMistakesOpen,
      ayahMenuOpen: Boolean(ayahMenuTarget),
      searchOpen,
      reciterManagerOpen,
      settingsOpen,
      layoutSheetOpen,
      goToPageOpen,
      activeSection,
      exitMushaf: handleExitMushaf,
    };
  }, [
    activeSection,
    analyzerOpen,
    ayahMenuTarget,
    focusedTajweedRule,
    goToPageOpen,
    handleExitMushaf,
    layoutSheetOpen,
    pageMistakesOpen,
    reciterManagerOpen,
    searchOpen,
    settingsOpen,
    showSplash,
    splashPreview,
  ]);

  // Reliable Android hardware / browser / WebView Back button handler:
  // Always steps back ONE layer (modal -> sheet -> fullscreen Mushaf -> previous section -> home)
  // instead of abruptly closing the app. Also registers window.__kuranimHandleBack for native APK builds.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleStepBack = (): boolean => {
      const cur = backHandlersRef.current;
      if (cur.splashPreviewOpen) {
        setShowSplash(false);
        setSplashPreview(false);
        return true;
      }
      if (cur.goToPageOpen) {
        setGoToPageOpen(false);
        return true;
      }
      if (cur.analyzerOpen) {
        setAnalyzerOpen(false);
        return true;
      }
      if (cur.focusedRule) {
        setFocusedTajweedRule(null);
        return true;
      }
      if (cur.pageMistakesOpen) {
        setPageMistakesOpen(false);
        return true;
      }
      if (cur.ayahMenuOpen) {
        setAyahMenuTarget(null);
        return true;
      }
      if (cur.searchOpen) {
        setSearchOpen(false);
        return true;
      }
      if (cur.reciterManagerOpen) {
        setReciterManagerOpen(false);
        return true;
      }
      if (cur.settingsOpen) {
        setSettingsOpen(false);
        return true;
      }
      if (cur.layoutSheetOpen) {
        setLayoutSheetOpen(false);
        return true;
      }
      if (cur.activeSection === 'mushaf') {
        cur.exitMushaf();
        return true;
      }
      if (cur.activeSection !== 'today') {
        setActiveSection('today');
        return true;
      }
      return false;
    };

    const win = window as unknown as { __kuranimHandleBack?: () => boolean };
    win.__kuranimHandleBack = handleStepBack;

    // Seed two guard entries so aggressive WebView back gestures still fire popstate inside the app
    const state = window.history.state as { hafizGuard?: boolean } | null;
    if (!state?.hafizGuard) {
      window.history.pushState({ hafizGuard: true }, '');
    }

    const onPopState = () => {
      const handled = handleStepBack();
      if (handled) {
        window.history.pushState({ hafizGuard: true }, '');
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      if (win.__kuranimHandleBack === handleStepBack) {
        delete win.__kuranimHandleBack;
      }
    };
  }, []);

  const isMushafFullScreen = activeSection === 'mushaf';
  const isIndoPakView =
    viewMode === 'pakistani-html' ||
    viewMode === 'indopak-original' ||
    viewMode === 'indopak-clean';
  const activeDisplayPage = isIndoPakView ? indopakPage : currentPage;
  const activeMaxPage = isIndoPakView ? 610 : 604;

  // Live glowing word-by-word cursor (inspired by Quran-Tajweed-Web)
  const activeVoiceWordId = useMemo<string | null>(() => {
    if (result && result.alignments.length > 0 && isRecording) {
      for (let i = result.alignments.length - 1; i >= 0; i--) {
        const al = result.alignments[i];
        if (al.expectedWordId && (al.status === 'correct' || al.status === 'wrong')) {
          return al.expectedWordId;
        }
      }
    }
    if (playingAyahNumber !== null && recitationPageData) {
      const ayah = recitationPageData.ayahs.find((a) => a.number === playingAyahNumber);
      if (ayah?.words[0]) return ayah.words[0].id;
    }
    return null;
  }, [isRecording, playingAyahNumber, recitationPageData, result]);

  const handleMushafStepPage = useCallback(
    (delta: number) => {
      if (isIndoPakView) {
        setIndopakPage((prev) => {
          const next = Math.max(1, Math.min(610, prev + delta));
          if (next !== prev) {
            liveCursorRef.current = 0;
            lastStoppedWordIdRef.current = null;
            bypassedWrongWordsRef.current = {};
            wrongAttemptsRef.current = {};
            lastWrongInfoRef.current = null;
            lastLiveResultRef.current = null;
            setResult(null);
            setLiveTranscript('');
            setCoachTip('');
            setSelectedWordId(null);
            setFocusedAyahNumber(null);
            setRevealedWordIds(new Set());
          }
          return next;
        });
      } else {
        handleGoToPage(currentPage + delta);
      }
    },
    [currentPage, handleGoToPage, isIndoPakView],
  );

  const modeReadLabel =
    language === 'ug'
      ? 'ئوقۇش'
      : language === 'ar'
        ? 'قراءة'
        : language === 'en'
          ? 'Read'
          : 'Okuma';
  const modeMemorizeLabel =
    language === 'ug'
      ? 'يادلاش'
      : language === 'ar'
        ? 'حفظ'
        : language === 'en'
          ? 'Memorize'
          : 'Ezber';
  const listenLabel =
    language === 'ug'
      ? 'تىڭشاش'
      : language === 'ar'
        ? 'استماع'
        : language === 'en'
          ? 'Listen'
          : 'Dinle';

  return (
    <div
      className={`flex flex-col ${
        isMushafFullScreen
          ? 'h-[100dvh] overflow-hidden reading-mushaf-bg'
          : 'min-h-[100dvh] reading-app-bg'
      }`}
    >
      {!isMushafFullScreen && (
        <TopBar
          t={t}
          activeSection={activeSection}
          practiceMode={practiceMode}
          currentPage={currentPage}
          currentJuz={currentJuz}
          currentSurahLabel={currentSurahLabel}
          isBookmarked={userState.bookmarks.includes(currentPage)}
          onToggleBookmark={handleToggleBookmark}
          onSelectSection={handleSelectSection}
          onStartMemorize={handleStartMemorizeFromHeader}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
        />
      )}

      {/* Pure Mushaf top header: full-width on desktop split view, centered on mobile */}
      {isMushafFullScreen && (
        <header dir="ltr" className="shrink-0 z-30 pt-[env(safe-area-inset-top)] px-2 sm:px-3 lg:px-4">
          <div className="relative mx-auto flex h-[34px] max-w-[780px] lg:max-w-none items-center justify-center">
            <button
              type="button"
              onClick={() => setGoToPageOpen(true)}
              aria-label={
                language === 'ug'
                  ? 'بەتكە يۆتكىلىش'
                  : language === 'ar'
                    ? 'الانتقال إلى صفحة'
                    : language === 'en'
                      ? 'Go to page'
                      : 'Sayfaya git'
              }
              title={
                language === 'ug'
                  ? 'بەت نومۇرى كىرگۈزۈپ يۆتكىلىش'
                  : language === 'ar'
                    ? 'أدخل رقم الصفحة للانتقال'
                    : language === 'en'
                      ? 'Enter page number to jump'
                      : 'Sayfa numarası girerek git'
              }
              className="h-7 px-3 rounded-full inline-flex items-center gap-1.5 bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border border-black/[0.06] dark:border-white/[0.09] text-[11px] font-semibold text-[#27272a] dark:text-[#e4e4e7] transition-colors tabular-nums select-none cursor-pointer"
            >
              <Hash className="w-3 h-3 text-[#0d4e38] dark:text-[#55e6a5] shrink-0" />
              <span>
                {isIndoPakView
                  ? `${indopakPage} / 610`
                  : `${currentJuz} · ${currentPage}`}
              </span>
              {pageData && pageData.ayahs.length > 0 && pageAudioCachedCount >= pageData.ayahs.length && (
                <span
                  aria-label="Offline audio ready"
                  className="w-1.5 h-1.5 rounded-full bg-[#16a34a] dark:bg-[#55e6a5] shrink-0"
                />
              )}
            </button>

            <button
              type="button"
              onClick={handleExitMushaf}
              aria-label={
                language === 'ug'
                  ? 'ئارقىغا قايتىش'
                  : language === 'ar'
                    ? 'رجوع'
                    : language === 'en'
                      ? 'Go back'
                      : 'Geri'
              }
              title={
                language === 'ug'
                  ? 'ئارقىغا قايتىش'
                  : language === 'ar'
                    ? 'رجوع'
                    : language === 'en'
                      ? 'Go back'
                      : 'Geri'
              }
              className="absolute right-0 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full inline-flex items-center justify-center bg-black/[0.06] hover:bg-black/[0.12] dark:bg-white/[0.1] dark:hover:bg-white/[0.18] text-[#1f2937] dark:text-[#f4f4f5] transition-colors active:scale-95 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4 stroke-[2.2]" />
            </button>
          </div>
        </header>
      )}

      <main
        className={`flex-1 w-full mx-auto ${
          isMushafFullScreen
            ? 'min-h-0 max-w-[820px] lg:max-w-none px-0 sm:px-2 lg:px-4 pb-[calc(48px+env(safe-area-inset-bottom))] lg:pb-3 flex flex-col overflow-hidden'
            : 'max-w-[1680px] px-2 sm:px-4 md:px-6 pt-2 pb-[84px]'
        }`}
      >
        {activeSection === 'today' && (
          <TodayView
            t={t}
            language={language}
            userState={userState}
            isOnline={isOnline}
            offlineStats={offlineStats}
            onOpenPage={handleGoToPage}
            onOpenCourse={handleOpenCoursePage}
            onOpenMistakes={() => setActiveSection('mistakes')}
            onOpenTajweed={() => setActiveSection('tajweed')}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        {activeSection === 'course' && (
          <LearningCourseView
            t={t}
            language={language}
            isOnline={isOnline}
            pageData={pageData}
            pageLoading={pageLoading}
            currentPage={currentPage}
            onGoToPage={(pg) => {
              const clamped = Math.max(1, Math.min(604, Math.floor(pg)));
              setCurrentPage(clamped);
              setUserState((prev) => ({ ...prev, lastPage: clamped }));
            }}
            onOpenMushafMemorize={(pg) => handleGoToPage(pg, true)}
            onOpenMushafRead={(pg) => handleGoToPage(pg, false)}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            hifzPlan={userState.hifzPlan}
            onUpdateHifzPlan={handleUpdateHifzPlan}
            onCompletePlanPage={handleCompletePlanPage}
            onRecordAyahResult={(res, surahLabel) => {
              setUserState((prev) => recordRecitationInState(prev, res, surahLabel));
            }}
            onHearWord={handleVoiceCorrectWord}
            onRefreshOfflineStats={refreshOfflineStats}
            customReciters={userState.customReciters}
            onOpenReciterManager={() => setReciterManagerOpen(true)}
          />
        )}

        {activeSection === 'mushaf' && (
          <div className="flex-1 min-h-0 h-full w-full flex flex-col lg:grid lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] lg:gap-4">
            <div className="flex-1 min-h-0 h-full flex flex-col lg:col-span-7 xl:col-span-7 lg:pb-[48px] overflow-hidden">
              <MushafStage
                t={t}
                language={language}
                pageData={recitationPageData}
                loading={pageLoading}
                error={pageError}
                onRetryLoad={() => setReloadNonce((n) => n + 1)}
                viewMode={viewMode}
                practiceMode={practiceMode}
                hideMode={hideMode}
                isDark={theme === 'dark'}
                tajweedColors={settings.tajweedColors}
                highlightMistakeHistory={settings.highlightMistakeHistory}
                highlightSimilarPhrases={settings.highlightSimilarPhrases}
                savedMistakes={userState.savedMistakes}
                revealedWordIds={revealedWordIds}
                onRevealWord={handleRevealWord}
                showTranslation={showTranslation}
                onToggleTranslation={() => setShowTranslation((v) => !v)}
                fontSize={fontSize}
                result={result}
                selectedWordId={selectedWordId}
                onSelectWord={handleSelectWord}
                focusedAyahNumber={focusedAyahNumber}
                onFocusAyah={setFocusedAyahNumber}
                playingAyahNumber={playingAyahNumber}
                onTogglePlayAyah={handleTogglePlayAyah}
                onSpeakWord={handleVoiceCorrectWord}
                isSpeakingTts={isGeneratingTts || isPlayingTts}
                immersionMode
                indopakPage={indopakPage}
                displayPage={activeDisplayPage}
                indopak15Data={isPakistaniHtmlView ? indopak15Page : null}
                madinaLayout={settings.madinaLayout || '1405H'}
                focusedTajweedRule={focusedTajweedRule}
                onSelectTajweedRule={setFocusedTajweedRule}
                activeWordId={activeVoiceWordId}
                onLineMetricsChange={setMadinaLineMetrics}
                onPrevPage={() => handleMushafStepPage(-1)}
                onNextPage={() => handleMushafStepPage(1)}
                canGoPrev={activeDisplayPage > 1}
                canGoNext={activeDisplayPage < activeMaxPage}
                onOpenAyahMenu={setAyahMenuTarget}
                isRecording={isRecording}
                onMahfuzActiveDataChange={handleMahfuzActiveDataChange}
              />
            </div>

            <div className="hidden lg:flex lg:col-span-5 xl:col-span-5 min-h-0 h-full flex-col">
              <DesktopMushafCompanion
                t={t}
                language={language}
                isDark={theme === 'dark'}
                currentPage={activeDisplayPage}
                maxPage={activeMaxPage}
                pageData={recitationPageData}
                pageProgress={userState.pageProgress}
                bookmarks={userState.bookmarks}
                isBookmarked={userState.bookmarks.includes(currentPage)}
                onToggleBookmark={handleToggleBookmark}
                onToggleBookmarkPage={(pg) => {
                  setUserState((prev) => ({
                    ...prev,
                    bookmarks: prev.bookmarks.includes(pg)
                      ? prev.bookmarks.filter((b) => b !== pg)
                      : [...prev.bookmarks, pg],
                  }));
                }}
                onChangeLanguage={handleChangeLanguage}
                onToggleTheme={handleToggleTheme}
                onGoToPage={(pg) => {
                  const clamped = Math.max(1, Math.min(activeMaxPage, Math.floor(pg)));
                  if (isIndoPakView) {
                    setIndopakPage(clamped);
                  } else {
                    setCurrentPage(clamped);
                    setUserState((prev) => ({ ...prev, lastPage: clamped }));
                  }
                }}
                result={result}
                savedMistakes={userState.savedMistakes}
                onHearWord={handleVoiceCorrectWord}
                liveTranscript={liveTranscript}
                isRecording={isRecording}
                actionError={actionError}
                practiceMode={practiceMode}
                onChangePracticeMode={(mode) => {
                  setPracticeMode(mode);
                  if (mode === 'memorize' && hideMode === 'none') setHideMode('lines');
                  setRevealedWordIds(new Set());
                }}
                hideMode={hideMode}
                onChangeHideMode={(mode) => {
                  setHideMode(mode);
                  setPracticeMode(mode === 'none' ? 'read' : 'memorize');
                  setRevealedWordIds(new Set());
                }}
                onHintNextWord={handleHintNextWord}
                onHintNextAyah={handleHintNextAyah}
                onRevealAll={() => {
                  if (!recitationPageData) return;
                  const all = new Set<string>();
                  for (const ay of recitationPageData.ayahs) {
                    for (const w of ay.words) all.add(w.id);
                  }
                  setRevealedWordIds(all);
                }}
                tajweedColors={settings.tajweedColors}
                onToggleTajweedColors={() =>
                  handleUpdateSettings({ tajweedColors: !settings.tajweedColors })
                }
                focusedTajweedRule={focusedTajweedRule}
                onSelectTajweedRule={setFocusedTajweedRule}
                onOpenFullTajweed={() => handleSelectSection('tajweed')}
                fontSize={fontSize}
                onChangeFontSize={(sz) => handleUpdateSettings({ quranFontSize: sz })}
                madinaLayout={settings.madinaLayout || '1405H'}
                onChangeMadinaLayout={handleChangeMadinaLayout}
                onOpenAnalyzer={() => setAnalyzerOpen(true)}
              />
            </div>
          </div>
        )}

        {activeSection === 'tajweed' && (
          <TajweedCorrectionView
            t={t}
            language={language}
            pageData={pageData}
            pageLoading={pageLoading}
            currentPage={currentPage}
            tajweedColorsOnMushaf={settings.tajweedColors}
            onToggleTajweedOnMushaf={() =>
              handleUpdateSettings({ tajweedColors: !settings.tajweedColors })
            }
            onGoToPage={(pg) => {
              const clamped = Math.max(1, Math.min(604, Math.floor(pg)));
              setCurrentPage(clamped);
              setUserState((prev) => ({ ...prev, lastPage: clamped }));
            }}
            onOpenMushaf={(pg) => handleGoToPage(pg, false)}
            onHearWord={handleVoiceCorrectWord}
            playingAyahNumber={playingAyahNumber}
            onTogglePlayAyah={handleTogglePlayAyah}
            isSpeakingTts={isGeneratingTts || isPlayingTts}
            tajweedStrictPass={settings.tajweedStrictPass}
            onToggleTajweedStrict={() =>
              handleUpdateSettings({ tajweedStrictPass: !settings.tajweedStrictPass })
            }
          />
        )}

        {activeSection === 'mistakes' && (
          <MistakesView
            t={t}
            language={language}
            mistakes={userState.savedMistakes}
            tajweedStrictPass={settings.tajweedStrictPass}
            onOpenPage={handleGoToPage}
            onHearWord={handleVoiceCorrectWord}
            onToggleResolved={handleToggleMistakeResolved}
            onClearResolved={handleClearResolvedMistakes}
          />
        )}

        {activeSection === 'index' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5e7eb] dark:border-[#2a2a2a] pb-4">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#eceef0] dark:bg-[#232323]">
                {([
                  { id: 'juz' as const, label: t.juzView.tabJuz },
                  { id: 'surahs' as const, label: t.juzView.tabSurahs },
                  {
                    id: 'hizb' as const,
                    label:
                      language === 'ug'
                        ? 'ھىزب / چارەك'
                        : language === 'ar'
                          ? 'الأحزاب والأرباع'
                          : language === 'en'
                            ? 'Hizb / Rub’'
                            : 'Hizb / Rub’',
                  },
                  {
                    id: 'bookmarks' as const,
                    label:
                      language === 'ug'
                        ? `بەلگىلەر (${userState.bookmarks.length})`
                        : language === 'ar'
                          ? `الإشارات (${userState.bookmarks.length})`
                          : language === 'en'
                            ? `Bookmarks (${userState.bookmarks.length})`
                            : `Yer İmleri (${userState.bookmarks.length})`,
                  },
                ]).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setIndexSubTab(tab.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                      indexSubTab === tab.id
                        ? 'bg-white dark:bg-[#323232] text-[#111111] dark:text-[#f5f5f5] shadow-xs'
                        : 'text-[#6b7280] dark:text-[#a1a1aa] hover:text-[#141414] dark:hover:text-[#f2f2f2]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Direct Page Jump (1..604) inspired by aymendn/quran-app */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const num = parseInt(pageJumpInput.trim(), 10);
                  if (Number.isFinite(num) && num >= 1 && num <= 604) {
                    setPageJumpInput('');
                    handleGoToPage(num);
                  }
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="number"
                  min={1}
                  max={604}
                  value={pageJumpInput}
                  onChange={(e) => setPageJumpInput(e.target.value)}
                  placeholder={
                    language === 'ug'
                      ? 'بەت (1–604)'
                      : language === 'ar'
                        ? 'صفحة (1–604)'
                        : language === 'en'
                          ? 'Page (1–604)'
                          : 'Sayfa (1–604)'
                  }
                  className="w-32 h-9 px-3 rounded-lg border border-[#e0e2e5] dark:border-[#363636] bg-white dark:bg-[#1f1f1f] text-xs sm:text-sm tabular-nums text-[#141414] dark:text-[#f2f2f2] placeholder:text-[#9ca3af] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26c485]"
                />
                <button
                  type="submit"
                  className="h-9 px-3 rounded-lg bg-[#0e623f] dark:bg-[#55e6a5] text-white dark:text-[#0b2319] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <CornerDownLeft className="w-3.5 h-3.5" />
                  <span>
                    {language === 'ug'
                      ? 'ئۆتۈش'
                      : language === 'ar'
                        ? 'انتقال'
                        : language === 'en'
                          ? 'Go'
                          : 'Git'}
                  </span>
                </button>
              </form>
            </div>

            {indexSubTab === 'juz' && (
              <JuzBrowser
                t={t}
                language={language}
                onChangeLanguage={handleChangeLanguage}
                theme={theme}
                onToggleTheme={handleToggleTheme}
                pageProgress={userState.pageProgress}
                onOpenPage={handleGoToPage}
              />
            )}
            {indexSubTab === 'surahs' && (
              <SurahBrowser
                t={t}
                language={language}
                onOpenPage={handleGoToPage}
              />
            )}
            {indexSubTab === 'hizb' && (
              <HizbBrowser
                language={language}
                pageProgress={userState.pageProgress}
                onOpenPage={handleGoToPage}
              />
            )}
            {indexSubTab === 'bookmarks' && (
              <BookmarksBrowser
                language={language}
                bookmarks={userState.bookmarks}
                lastPage={userState.lastPage}
                onOpenPage={handleGoToPage}
                onToggleBookmark={handleToggleBookmarkForPage}
              />
            )}
          </div>
        )}

        {activeSection === 'progress' && (
          <ProgressView
            t={t}
            language={language}
            userState={userState}
            onOpenPage={handleGoToPage}
            onChangeDailyGoal={(dailyGoalPages) => handleUpdateSettings({ dailyGoalPages })}
          />
        )}
      </main>

      {/* Pure Full-Screen Mushaf Bottom Margin: Icon-Only Translucent Controls + Whisper-Tiny Edge Color Key */}
      {isMushafFullScreen && (
        <div className="fixed bottom-0 inset-x-0 lg:right-auto lg:w-[58.3333%] z-30 pointer-events-none px-3 pb-[max(4px,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-[780px] flex flex-col gap-1">
            {/* Floating translucent icon-only controls (zero text clutter over the Mushaf!) */}
            <div className="flex items-center justify-between gap-1 sm:gap-2 px-0.5">
              {/* Left: Read / Hide-Memorize icon switch + Peek Next Word (<) / Ayah (<<) */}
              <div className="flex items-center gap-1 shrink-0">
                <div
                  role="tablist"
                  aria-label="Page mode"
                  className="pointer-events-auto h-8.5 sm:h-9 p-0.5 rounded-full bg-[#ffffff]/40 dark:bg-[#1a1a1a]/40 border border-black/10 dark:border-white/15 inline-flex items-center gap-0.5 backdrop-blur-md"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={practiceMode === 'read'}
                    aria-label={modeReadLabel}
                    title={modeReadLabel}
                    onClick={() => {
                      setPracticeMode('read');
                      setRevealedWordIds(new Set());
                    }}
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                      practiceMode === 'read'
                        ? 'bg-[#111111]/75 dark:bg-[#f2f2f2]/80 text-white dark:text-[#111111]'
                        : 'text-[#374151]/80 dark:text-[#d4d4d8]/80 hover:text-[#111111] dark:hover:text-white'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={practiceMode === 'memorize'}
                    aria-label={modeMemorizeLabel}
                    title={modeMemorizeLabel}
                    onClick={() => {
                      setPracticeMode('memorize');
                      if (hideMode === 'none') setHideMode('lines');
                      setRevealedWordIds(new Set());
                    }}
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                      practiceMode === 'memorize'
                        ? 'bg-[#0d4e38]/82 dark:bg-[#55e6a5]/82 text-white dark:text-[#06291b]'
                        : 'text-[#374151]/80 dark:text-[#d4d4d8]/80 hover:text-[#111111] dark:hover:text-white'
                    }`}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                  </button>
                </div>

                {practiceMode === 'memorize' && (
                  <>
                    <button
                      type="button"
                      onClick={handleHintNextWord}
                      aria-label={
                        language === 'ug'
                          ? 'كېيىنكى سۆزنى كۆرۈش'
                          : language === 'ar'
                            ? 'معاينة الكلمة التالية'
                            : language === 'en'
                              ? 'Peek next word'
                              : 'Sonraki kelimeyi önizle'
                      }
                      title={
                        language === 'ug'
                          ? 'كېيىنكى سۆزنى كۆرۈش'
                          : language === 'ar'
                            ? 'معاينة الكلمة التالية'
                            : language === 'en'
                              ? 'Peek next word'
                              : 'Sonraki kelimeyi önizle'
                      }
                      className="pointer-events-auto w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer shrink-0 backdrop-blur-md border bg-[#ffffff]/45 hover:bg-[#ffffff]/70 dark:bg-[#1a1a1a]/45 dark:hover:bg-[#1a1a1a]/70 border-black/10 dark:border-white/15 text-[#059669] dark:text-[#55e6a5]"
                    >
                      <ChevronLeft className="w-3.5 h-3.5 stroke-[2.2]" />
                    </button>
                    <button
                      type="button"
                      onClick={handleHintNextAyah}
                      aria-label={
                        language === 'ug'
                          ? 'كېيىنكى ئايەتنى كۆرۈش'
                          : language === 'ar'
                            ? 'معاينة الآية التالية'
                            : language === 'en'
                              ? 'Peek next ayah'
                              : 'Sonraki ayeti önizle'
                      }
                      title={
                        language === 'ug'
                          ? 'كېيىنكى ئايەتنى كۆرۈش'
                          : language === 'ar'
                            ? 'معاينة الآية التالية'
                            : language === 'en'
                              ? 'Peek next ayah'
                              : 'Sonraki ayeti önizle'
                      }
                      className="pointer-events-auto w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer shrink-0 backdrop-blur-md border bg-[#ffffff]/45 hover:bg-[#ffffff]/70 dark:bg-[#1a1a1a]/45 dark:hover:bg-[#1a1a1a]/70 border-black/10 dark:border-white/15 text-[#059669] dark:text-[#55e6a5]"
                    >
                      <ChevronsLeft className="w-3.5 h-3.5 stroke-[2.2]" />
                    </button>
                  </>
                )}
              </div>

              {/* Center-right moved controls: Mushaf Layout (Layers) & Mushaf Analyzer (BarChart3) */}
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setLayoutSheetOpen(true)}
                  aria-label={t.actions.layoutMenu}
                  title={t.actions.layoutMenu}
                  className="pointer-events-auto w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer shrink-0 backdrop-blur-md border bg-[#ffffff]/40 hover:bg-[#ffffff]/65 dark:bg-[#1a1a1a]/40 dark:hover:bg-[#1a1a1a]/65 border-black/10 dark:border-white/15 text-[#374151]/85 dark:text-[#e4e4e7]/85"
                >
                  <Layers className="w-4 h-4 stroke-[2]" />
                </button>
                <button
                  type="button"
                  onClick={() => setAnalyzerOpen(true)}
                  aria-label={
                    language === 'ug'
                      ? 'مۇسھەپ تەھلىلى'
                      : language === 'ar'
                        ? 'تحليل المصحف'
                        : language === 'en'
                          ? 'Mushaf Analyzer'
                          : 'Mushaf Analizi'
                  }
                  title={
                    language === 'ug'
                      ? 'مۇسھەپ تەھلىلى'
                      : language === 'ar'
                        ? 'تحليل المصحف'
                        : language === 'en'
                          ? 'Mushaf Analyzer'
                          : 'Mushaf Analizi'
                  }
                  className="pointer-events-auto w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer shrink-0 backdrop-blur-md border bg-[#ffffff]/40 hover:bg-[#ffffff]/65 dark:bg-[#1a1a1a]/40 dark:hover:bg-[#1a1a1a]/65 border-black/10 dark:border-white/15 text-[#374151]/85 dark:text-[#e4e4e7]/85"
                >
                  <BarChart3 className="w-4 h-4 stroke-[2]" />
                </button>
              </div>

              {/* Right: Page Mistakes + Tajweed shortcut + Listen + Live Mic icons */}
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                {(() => {
                  const liveCount = result?.mistakes.length ?? 0;
                  const savedOpenCount = userState.savedMistakes.filter(
                    (m) => m.page === activeDisplayPage && !m.resolved,
                  ).length;
                  const badgeCount = liveCount + savedOpenCount;
                  const label =
                    language === 'ug'
                      ? 'بۇ بەتتىكى خاتالىقلار'
                      : language === 'ar'
                        ? 'أخطاء هذه الصفحة'
                        : language === 'en'
                          ? 'Page mistakes'
                          : 'Bu sayfadaki hatalar';
                  return (
                    <button
                      type="button"
                      onClick={() => setPageMistakesOpen(true)}
                      aria-label={label}
                      title={label}
                      className={`pointer-events-auto relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer shrink-0 backdrop-blur-md border ${
                        badgeCount > 0
                          ? 'bg-[#ef4444]/18 hover:bg-[#ef4444]/28 dark:bg-[#ef4444]/25 border-[#ef4444]/40 text-[#dc2626] dark:text-[#fca5a5]'
                          : 'bg-[#ffffff]/40 hover:bg-[#ffffff]/65 dark:bg-[#1a1a1a]/40 dark:hover:bg-[#1a1a1a]/65 border-black/10 dark:border-white/15 text-[#374151]/85 dark:text-[#e4e4e7]/85'
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4 stroke-[2]" />
                      {badgeCount > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#ef4444] text-white text-[9.5px] font-bold flex items-center justify-center leading-none shadow-sm">
                          {badgeCount > 99 ? '99+' : badgeCount}
                        </span>
                      )}
                    </button>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => handleSelectSection('tajweed')}
                  aria-label={t.nav.tajweed}
                  title={t.nav.tajweed}
                  className="pointer-events-auto w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer shrink-0 backdrop-blur-md border bg-[#ffffff]/40 hover:bg-[#ffffff]/65 dark:bg-[#1a1a1a]/40 dark:hover:bg-[#1a1a1a]/65 border-black/10 dark:border-white/15 text-[#0b5a8a]/85 dark:text-[#6bc5f8]/90"
                >
                  <Sparkles className="w-4 h-4 stroke-[2]" />
                </button>
                <button
                  type="button"
                  disabled={!pageData}
                  onClick={handleTogglePageAudio}
                  aria-label={isPlayingPageAudio ? t.actions.stopVoice : listenLabel}
                  title={isPlayingPageAudio ? t.actions.stopVoice : listenLabel}
                  className={`pointer-events-auto w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all active:scale-95 disabled:opacity-40 cursor-pointer shrink-0 backdrop-blur-md border ${
                    isPlayingPageAudio
                      ? 'bg-[#0d4e38]/80 dark:bg-[#55e6a5]/80 border-[#26c485]/50 text-white dark:text-[#06291b]'
                      : 'bg-[#ffffff]/40 hover:bg-[#ffffff]/65 dark:bg-[#1a1a1a]/40 dark:hover:bg-[#1a1a1a]/65 border-black/10 dark:border-white/15 text-[#1f2937]/85 dark:text-[#e4e4e7]/85'
                  }`}
                >
                  {isPlayingPageAudio ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Volume2 className="w-4 h-4 stroke-[2]" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={!pageData || isTranscribing}
                  onClick={isRecording ? handleStopRecording : handleStartRecording}
                  aria-label={isRecording ? t.actions.stopRecording : t.actions.startRecording}
                  title={
                    actionError
                      ? actionError
                      : isRecording
                        ? t.actions.stopRecording
                        : t.actions.startRecording
                  }
                  className={`pointer-events-auto relative w-10 h-10 rounded-full flex items-center justify-center transition-all active:scale-95 disabled:opacity-50 cursor-pointer shrink-0 backdrop-blur-md border ${
                    isRecording
                      ? result && result.wrongCount > 0
                        ? 'bg-[#ef4444]/85 border-[#fca5a5]/70 text-white ring-2 ring-[#ef4444]/45 animate-pulse'
                        : 'bg-[#10b981]/82 border-[#6ee7b7]/60 text-white ring-2 ring-[#10b981]/35 animate-pulse'
                      : 'bg-[#10b981]/52 hover:bg-[#10b981]/74 dark:bg-[#55e6a5]/58 dark:hover:bg-[#55e6a5]/78 border-[#059669]/35 dark:border-[#55e6a5]/45 text-[#052e22]'
                  }`}
                >
                  {isTranscribing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : isRecording ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Mic className="w-4.5 h-4.5 stroke-[2.2]" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <MushafLayoutSheet
        open={layoutSheetOpen}
        onClose={() => setLayoutSheetOpen(false)}
        t={t}
        language={language}
        viewMode={viewMode}
        onChangeViewMode={handleChangeViewMode}
        fontSize={fontSize}
        onChangeFontSize={(sz) => handleUpdateSettings({ quranFontSize: sz })}
        tajweedColors={settings.tajweedColors}
        onToggleTajweed={() =>
          handleUpdateSettings({ tajweedColors: !settings.tajweedColors })
        }
        showTranslation={showTranslation}
        onToggleTranslation={() => setShowTranslation((v) => !v)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenSettings={() => setSettingsOpen(true)}
        madinaLayout={settings.madinaLayout || '1405H'}
        onChangeMadinaLayout={handleChangeMadinaLayout}
        onOpenAnalyzer={() => setAnalyzerOpen(true)}
      />

      <GoToPageModal
        open={goToPageOpen}
        onClose={() => setGoToPageOpen(false)}
        language={language}
        currentPage={activeDisplayPage}
        maxPage={activeMaxPage}
        onGoToPage={(pg) => {
          if (isIndoPakView) {
            setIndopakPage(Math.max(1, Math.min(610, pg)));
          } else {
            handleGoToPage(pg, practiceMode === 'memorize');
          }
        }}
        isOnline={isOnline}
        pageAyahCount={pageData?.ayahs.length ?? 0}
        pageAudioCachedCount={pageAudioCachedCount}
        downloadProgress={downloadProgress}
        onDownloadCurrentPage={handleDownloadCurrentPage}
        onDownloadCurrentJuz={handleDownloadCurrentJuz}
        onCancelDownload={handleCancelDownload}
        onOpenOfflineSettings={() => setReciterManagerOpen(true)}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        t={t}
        language={language}
        onChangeLanguage={handleChangeLanguage}
        theme={theme}
        themePreference={themePreference}
        onChangeThemePreference={handleChangeThemePreference}
        readingTheme={readingTheme}
        onChangeReadingTheme={handleChangeReadingTheme}
        isOnline={isOnline}
        currentPage={currentPage}
        currentJuz={currentJuz}
        viewMode={viewMode}
        onChangeViewMode={handleChangeViewMode}
        hideMode={hideMode}
        onChangeHideMode={(mode) => {
          setHideMode(mode);
          setPracticeMode(mode === 'none' ? 'read' : 'memorize');
          setRevealedWordIds(new Set());
        }}
        showTranslation={showTranslation}
        onToggleTranslation={() => setShowTranslation((v) => !v)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        offlineStats={offlineStats}
        customReciters={userState.customReciters}
        onOpenReciterManager={() => setReciterManagerOpen(true)}
        downloadProgress={downloadProgress}
        onDownloadCurrentPage={handleDownloadCurrentPage}
        onDownloadCurrentJuz={handleDownloadCurrentJuz}
        onDownloadJuz30={handleDownloadJuz30}
        onDownloadAllText={handleDownloadAllText}
        onCancelDownload={handleCancelDownload}
        onClearOfflineCache={handleClearOfflineCache}
        onClearAllRecitationHistory={handleClearAllRecitationHistory}
        onReplaySplash={() => {
          setSettingsOpen(false);
          setSplashPreview(true);
          setShowSplash(true);
        }}
      />

      <ReciterManagerModal
        open={reciterManagerOpen}
        onClose={() => setReciterManagerOpen(false)}
        language={language}
        isOnline={isOnline}
        activeReciterId={settings.reciterId}
        customReciters={userState.customReciters}
        reciterAudioCounts={offlineStats.reciterAudioCounts}
        currentPageAyahNumbers={pageData?.ayahs.map((a) => a.number) ?? []}
        currentPage={currentPage}
        onSelectReciter={(id) => handleUpdateSettings({ reciterId: id })}
        onAddCustomReciter={handleAddCustomReciter}
        onRemoveCustomReciter={handleRemoveCustomReciter}
        onRefreshOfflineStats={refreshOfflineStats}
      />

      <VoiceSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        language={language}
        onJumpToAyah={(pg) => handleGoToPage(pg)}
      />

      <AyahLongPressSheet
        target={ayahMenuTarget}
        language={language}
        onClose={() => setAyahMenuTarget(null)}
        onStartFromAyah={handleStartFromAyah}
      />

      <PageMemorizeSheet
        open={pageMistakesOpen}
        onClose={() => setPageMistakesOpen(false)}
        language={language}
        activePage={activeDisplayPage}
        pageData={recitationPageData}
        result={result}
        savedMistakes={userState.savedMistakes}
        practiceMode={practiceMode}
        hideMode={hideMode}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onToggleMemorizeMode={(enabled) => {
          setPracticeMode(enabled ? 'memorize' : 'read');
          if (enabled && hideMode === 'none') setHideMode('lines');
          if (!enabled) setRevealedWordIds(new Set());
        }}
        onChangeHideMode={(mode) => {
          setHideMode(mode);
          if (mode === 'none') {
            setPracticeMode('read');
          } else {
            setPracticeMode('memorize');
          }
          setRevealedWordIds(new Set());
        }}
        onHintNextWord={handleHintNextWord}
        onHintNextAyah={handleHintNextAyah}
        onRevealAll={handleRevealAll}
        onHideAll={handleHideAll}
        onHearWord={handleVoiceCorrectWord}
        onStartFromAyah={handleStartFromAyah}
        onToggleMistakeResolved={handleToggleMistakeResolved}
      />

      {recitationPageData && (
        <MushafAnalyzerSheet
          open={analyzerOpen}
          onClose={() => setAnalyzerOpen(false)}
          language={language}
          isDark={theme === 'dark'}
          viewMode={viewMode}
          displayPage={activeDisplayPage}
          pageData={recitationPageData}
          madinaLayout={settings.madinaLayout || '1405H'}
          onChangeMadinaLayout={handleChangeMadinaLayout}
          lineMetrics={viewMode === 'medina' ? madinaLineMetrics : []}
          focusedTajweedRule={focusedTajweedRule}
          onSelectTajweedRule={setFocusedTajweedRule}
        />
      )}

      {showSplash && (
        <OpeningBookSplash
          previewMode={splashPreview}
          language={language}
          onDone={() => {
            setShowSplash(false);
            setSplashPreview(false);
          }}
          title={t.brand}
        />
      )}
    </div>
  );
}
