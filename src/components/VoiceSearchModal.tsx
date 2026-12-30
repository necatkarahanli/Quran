import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Search, Square, X } from 'lucide-react';
import { getSurahLocalizedName, toArabicDigits } from '../data/quranIndex';
import { searchAllAyahsOffline, type AyahSearchResult } from '../utils/quranSearch';
import { isOfflineSpeechSupported, startOfflineArabicSpeech } from '../utils/speechOffline';
import type { Language } from '../types';

interface VoiceSearchModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  onJumpToAyah: (page: number, surahNumber: number, numberInSurah: number) => void;
}

export function VoiceSearchModal({
  open,
  onClose,
  language,
  onJumpToAyah,
}: VoiceSearchModalProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AyahSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [listening, setListening] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const speechRef = useRef<{ stop: (silent?: boolean) => void } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const labels =
    language === 'ug'
      ? {
          title: 'ئايەت ئىزدەش (6236 ئايەت)',
          placeholder: 'ئايەت تېكىستى، سۈرە ئىسمى ياكى بەت نومۇرى...',
          speak: 'ئوقۇپ ئىزدەش',
          stop: 'توختىتىش',
          empty: 'ئىزدەش ئۈچۈن بىر نەچچە ھەرپ يېزىڭ ياكى مىكروفوننى بېسىپ ئوقۇڭ.',
          noMatch: 'ماس كېلىدىغان ئايەت تېپىلمىدى.',
          page: 'بەت',
          juz: 'جۈز',
          unsupported: 'بۇ ئۈسكۈنىدە تورسىز ئاۋاز تونۇش قوللانمايدۇ.',
        }
      : language === 'ar'
        ? {
            title: 'البحث بالصوت والنص (6236 آية)',
            placeholder: 'اكتب كلمة أو آية أو اسم سورة أو رقم صفحة...',
            speak: 'ابحث بصوتك',
            stop: 'إيقاف',
            empty: 'اكتب جزءاً من الآية أو اضغط الميكروفون واتلُ للانتقال المباشر.',
            noMatch: 'لم يتم العثور على نتائج مطابقة.',
            page: 'صفحة',
            juz: 'جزء',
            unsupported: 'التعرف الصوتي غير مدعوم في هذا المتصفح.',
          }
        : language === 'en'
          ? {
              title: 'Voice & Ayah Search (6,236)',
              placeholder: 'Type Arabic ayah, surah name, or page number...',
              speak: 'Recite to search',
              stop: 'Stop',
              empty: 'Type a phrase or tap the mic and recite any ayah to jump instantly.',
              noMatch: 'No matching ayahs found.',
              page: 'Page',
              juz: 'Juz',
              unsupported: 'Voice recognition is not supported on this device.',
            }
          : {
              title: 'Sesli & Ayet Arama (6.236 Ayet)',
              placeholder: 'Ayet, sure adı veya sayfa numarası yazın...',
              speak: 'Okuyarak ara',
              stop: 'Durdur',
              empty: 'Aramak için birkaç kelime yazın veya mikrofona basıp ayeti okuyun.',
              noMatch: 'Eşleşen ayet bulunamadı.',
              page: 'Sayfa',
              juz: 'Cüz',
              unsupported: 'Bu cihazda çevrimdışı ses tanıma desteklenmiyor.',
            };

  const stopListening = () => {
    if (speechRef.current) {
      speechRef.current.stop(true);
      speechRef.current = null;
    }
    setListening(false);
  };

  useEffect(() => {
    if (!open) {
      stopListening();
      setErrorMsg(null);
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 120);
    return () => {
      window.clearTimeout(timer);
      stopListening();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const t = window.setTimeout(() => {
      searchAllAyahsOffline(trimmed, language, 20)
        .then((res) => {
          if (!cancelled) setResults(res);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [open, query, language]);

  const handleToggleMic = () => {
    setErrorMsg(null);
    if (listening) {
      stopListening();
      return;
    }
    if (!isOfflineSpeechSupported()) {
      setErrorMsg(labels.unsupported);
      return;
    }
    const handle = startOfflineArabicSpeech({
      onTranscript: (txt) => {
        setQuery(txt);
      },
      onError: () => {
        setListening(false);
      },
      onEnd: () => {
        setListening(false);
        speechRef.current = null;
      },
    });
    if (!handle) {
      setErrorMsg(labels.unsupported);
      return;
    }
    speechRef.current = handle;
    setListening(true);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/55 backdrop-blur-xs p-2 sm:p-4 pt-10 sm:pt-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[600px] max-h-[82dvh] flex flex-col rounded-2xl border border-[#e5e7eb] dark:border-[#2f2f2f] bg-[#ffffff] dark:bg-[#1a1a1a] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-[#e5e7eb] dark:border-[#2a2a2a]">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-[#149964] dark:text-[#55e6a5]" />
            <h2 className="text-sm font-semibold text-[#111111] dark:text-[#f2f2f2]">
              {labels.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#6b7280] hover:bg-black/6 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Input + Live Mic Button */}
        <div className="shrink-0 p-3 border-b border-[#e5e7eb] dark:border-[#2a2a2a] flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              dir={/[\u0600-\u06FF]/.test(query) ? 'rtl' : language === 'ar' || language === 'ug' ? 'rtl' : 'ltr'}
              placeholder={labels.placeholder}
              className="w-full h-10 rounded-xl border border-[#d4d4d8] dark:border-[#363636] bg-[#f7f8fa] dark:bg-[#222222] px-3 pe-8 text-sm text-[#111111] dark:text-[#f2f2f2] focus:outline-none focus:ring-2 focus:ring-[#55e6a5]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="w-6 h-6 absolute top-2 end-2 rounded-full inline-flex items-center justify-center text-[#6b7280] hover:bg-black/8 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleToggleMic}
            title={listening ? labels.stop : labels.speak}
            aria-label={listening ? labels.stop : labels.speak}
            className={`h-10 px-3.5 rounded-xl font-semibold text-xs inline-flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
              listening
                ? 'bg-[#ef4444] text-white animate-pulse'
                : 'bg-[#55e6a5] hover:bg-[#3ad691] text-[#06291b]'
            }`}
          >
            {listening ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-4 h-4" />}
            <span className="hidden sm:inline">{listening ? labels.stop : labels.speak}</span>
          </button>
        </div>

        {errorMsg && (
          <div className="shrink-0 px-4 py-2 text-xs text-[#dc2626] dark:text-[#fca5a5] bg-[#ef4444]/8">
            {errorMsg}
          </div>
        )}

        {/* Results */}
        <div className="flex-1 overflow-y-auto quiet-scroll p-2.5 space-y-1.5">
          {searching ? (
            <div className="py-10 flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-[#149964] dark:text-[#55e6a5]" />
            </div>
          ) : query.trim().length < 2 ? (
            <p className="py-10 text-center text-xs text-[#6b7280] dark:text-[#9ca3af] px-4">
              {labels.empty}
            </p>
          ) : results.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#6b7280] dark:text-[#9ca3af] px-4">
              {labels.noMatch}
            </p>
          ) : (
            results.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  stopListening();
                  onJumpToAyah(item.page, item.surahNumber, item.numberInSurah);
                  onClose();
                }}
                className="w-full text-start rounded-xl border border-[#eceef0] dark:border-[#2a2a2a] hover:border-[#26c485] dark:hover:border-[#55e6a5] bg-[#fafafa] dark:bg-[#202020] p-3 transition-colors cursor-pointer space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                  <span className="text-[#128c5c] dark:text-[#55e6a5] truncate">
                    {getSurahLocalizedName(item.surahNumber, language, item.surahNameArabic)} ·{' '}
                    {item.numberInSurah}
                  </span>
                  <span className="text-[#6b7280] dark:text-[#9ca3af] tabular-nums shrink-0">
                    {labels.page} {item.page} · {labels.juz} {item.juz}
                  </span>
                </div>
                <p
                  dir="rtl"
                  className="font-quran text-lg sm:text-xl leading-[1.9] text-[#141414] dark:text-[#f2f2f2] line-clamp-2"
                >
                  {item.text}{' '}
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-[#8f7132]/70 text-[10px] align-middle mx-1">
                    {toArabicDigits(item.numberInSurah)}
                  </span>
                </p>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
