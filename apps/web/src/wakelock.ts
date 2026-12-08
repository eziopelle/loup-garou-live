import { useEffect } from 'react';

/** Garde l'écran allumé pendant la partie (Wake Lock), et le redemande au retour sur la page. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stop = false;
    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
      } catch {
        // refusé (batterie faible, onglet caché) : on réessaiera au retour sur la page
      }
    };
    const onVisible = () => {
      if (!stop && document.visibilityState === 'visible') void acquire();
    };
    void acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stop = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
    };
  }, [active]);
}
