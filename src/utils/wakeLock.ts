import { useEffect } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

/**
 * Keeps the device screen awake while the app is open and the user is active.
 * Automatically releases the wake lock after `idleTimeoutMs` (default: 10 minutes)
 * of zero interaction, allowing the screen to sleep normally when unattended.
 */
export function useIdleWakeLock(idleTimeoutMs = 10 * 60 * 1000): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
    const wlApi = (navigator as unknown as { wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> } }).wakeLock;
    if (!wlApi) return;

    let sentinel: WakeLockSentinelLike | null = null;
    let idleTimer: number | null = null;
    let disposed = false;

    const release = () => {
      if (sentinel && !sentinel.released) {
        sentinel.release().catch(() => {});
      }
      sentinel = null;
    };

    const acquire = async () => {
      if (disposed || document.visibilityState !== 'visible') return;
      if (sentinel && !sentinel.released) return;
      try {
        sentinel = await wlApi.request('screen');
      } catch {
        // Unsupported or battery saver denied
      }
    };

    const bumpActivity = () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      acquire();
      idleTimer = window.setTimeout(() => {
        release();
      }, idleTimeoutMs);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') bumpActivity();
      else release();
    };

    const events = ['pointerdown', 'touchstart', 'keydown', 'scroll', 'input'] as const;
    events.forEach((ev) => window.addEventListener(ev, bumpActivity, { passive: true }));
    document.addEventListener('visibilitychange', onVisibility);

    bumpActivity();

    return () => {
      disposed = true;
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      events.forEach((ev) => window.removeEventListener(ev, bumpActivity));
      document.removeEventListener('visibilitychange', onVisibility);
      release();
    };
  }, [idleTimeoutMs]);
}
