import { useEffect, useState } from 'react';

export function isWakeLockSupported(): boolean {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator && Boolean(navigator.wakeLock?.request);
}

/**
 * Keeps the screen awake via the Screen Wake Lock API while `enabled` is true.
 * Automatically re-acquires the lock when returning to the tab (`visibilitychange`).
 */
export function useScreenWakeLock(enabled: boolean): boolean {
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    if (!enabled || !isWakeLockSupported()) {
      return;
    }

    let cancelled = false;
    let sentinel: WakeLockSentinel | null = null;

    const handleRelease = () => {
      if (!cancelled) setLocked(false);
    };

    const request = async () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (cancelled) {
          void lock.release().catch(() => {});
          return;
        }
        sentinel = lock;
        lock.addEventListener('release', handleRelease);
        setLocked(true);
      } catch {
        // Silently ignore (battery saver, insecure context, denied permission, etc.)
        if (!cancelled) setLocked(false);
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && (!sentinel || sentinel.released)) {
        void request();
      }
    };

    void request();
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (sentinel) {
        sentinel.removeEventListener('release', handleRelease);
        void sentinel.release().catch(() => {});
        sentinel = null;
      }
    };
  }, [enabled]);

  return enabled && locked;
}
