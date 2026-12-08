import { useEffect, useRef, useState } from 'react';
import { Logo } from './brand';

/**
 * Animations réduites : respecte le réglage du système (prefers-reduced-motion) et un interrupteur
 * propre à l'app (TV), désactivé par défaut. La classe `reduce-motion` sur <html> remplace
 * retournements, zooms et secousses par de simples fondus (voir styles.css).
 */
const KEY = 'lg.motion';
const listeners = new Set<() => void>();
export const motionReduced = () =>
  localStorage.getItem(KEY) === 'reduce' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export function applyMotionPref() {
  document.documentElement.classList.toggle('reduce-motion', motionReduced());
  listeners.forEach((l) => l());
}
export function setMotionReduced(on: boolean) {
  localStorage.setItem(KEY, on ? 'reduce' : 'full');
  applyMotionPref();
}

/** Interrupteur « Animations réduites » (TV). */
export function MotionToggle() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  const on = localStorage.getItem(KEY) === 'reduce';
  return (
    <button className="secondary small" aria-pressed={on} onClick={() => setMotionReduced(!on)}>
      {on ? 'Animations réduites' : 'Animations complètes'}
    </button>
  );
}

/** Vrai pendant ~3 s après le dernier mouvement de souris / toucher : sert à masquer les commandes de la TV. */
export function useIdle(ms = 3000): boolean {
  const [idle, setIdle] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const wake = () => {
      setIdle(false);
      clearTimeout(t.current);
      t.current = setTimeout(() => setIdle(true), ms);
    };
    wake();
    for (const e of ['pointermove', 'pointerdown', 'keydown'] as const) window.addEventListener(e, wake);
    return () => {
      clearTimeout(t.current);
      for (const e of ['pointermove', 'pointerdown', 'keydown'] as const) window.removeEventListener(e, wake);
    };
  }, [ms]);
  return idle;
}

/**
 * Transition « sceau » entre deux moments de la partie (TV) : fondu au noir, logo, fondu.
 * 250 + 600 + 250 ms ≈ 1,1 s. Renvoie le libellé à afficher pendant la transition, ou null.
 */
export function useSealTransition(key: string | null, label: string, skip: boolean): string | null {
  const [shown, setShown] = useState<string | null>(null);
  const prev = useRef<string | null>(null);
  useEffect(() => {
    const was = prev.current;
    prev.current = key;
    if (!key || was === null || was === key || skip) return;
    setShown(label);
    const t = setTimeout(() => setShown(null), 1100);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return shown;
}

export function SealOverlay({ label }: { label: string }) {
  return (
    <div className="seal" aria-hidden>
      <div className="seal-mark">
        <Logo size={150} glow />
        <span className="seal-label">{label}</span>
      </div>
    </div>
  );
}
