import { useEffect, useRef, useState } from 'react';
import { play } from './sound';

/** Vrai pendant l'animation de lever de soleil, lancée automatiquement quand la phase passe à l'aube. */
export function useSunrise(phase: string | null | undefined, status: string | null | undefined): boolean {
  const [on, setOn] = useState(false);
  const prev = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const was = prev.current;
    prev.current = phase ?? null;
    if (status === 'running' && phase === 'dawn' && was !== null && was !== 'dawn') {
      setOn(true);
      play('rooster');
      if ('vibrate' in navigator) navigator.vibrate([120, 80, 120, 80, 300]);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setOn(false), 6800);
    }
  }, [phase, status]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return on;
}

/** Le jour se lève : ciel qui s'embrase, soleil qui monte, coq qui chante. Plein écran, ne bloque pas les touches. */
export function Sunrise() {
  return (
    <div className="sunrise" aria-hidden>
      <div className="sky" />
      <div className="rays" />
      <div className="sun" />
      <div className="hills" />
      <div className="sr-text">
        <span className="sr-rooster">🐓</span>
        <b>Cocorico !</b>
        <span>Le jour se lève sur le village…</span>
      </div>
    </div>
  );
}
