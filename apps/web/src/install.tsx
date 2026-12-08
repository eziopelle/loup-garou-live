import { BellSimpleSlash, DeviceMobile, SunDim } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';

// Événement d'installation de Chrome (Android, ordinateur), capturé dès le chargement de la page.
interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let deferred: InstallPrompt | null = null;
const listeners = new Set<() => void>();
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e as InstallPrompt;
  listeners.forEach((l) => l());
});
window.addEventListener('appinstalled', () => {
  deferred = null;
  listeners.forEach((l) => l());
});

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const HIDE_KEY = 'lg.installHint.hidden';

/**
 * Conseils avant la partie : ajouter l'app à l'écran d'accueil (facultatif, l'app ne dépend jamais
 * de l'installation) et préparer son téléphone.
 */
export function InstallHint() {
  const [, refresh] = useState(0);
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDE_KEY) === '1');
  useEffect(() => {
    const l = () => refresh((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  if (hidden) return null;
  const installed = isStandalone();
  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    refresh((n) => n + 1);
  };
  return (
    <div className="card hint">
      <h2 style={{ marginTop: 0 }}>Prépare ton téléphone</h2>
      <ul className="tips">
        <li><BellSimpleSlash size="1.6em" /><span>Mode <strong>silencieux</strong> : l’app vibre</span></li>
        <li><DeviceMobile size="1.6em" /><span>Garde la page <strong>ouverte</strong></span></li>
        <li><SunDim size="1.6em" /><span><strong>Luminosité</strong> au minimum</span></li>
      </ul>
      {!installed && deferred && (
        <p>
          Pour plus de confort : <button className="small" onClick={install}>Installer Loup-Garou</button>
        </p>
      )}
      {/* Pas de conseil d'installation sur iPhone : l'app de l'écran d'accueil n'y partage pas
          sa mémoire avec Safari, le joueur perdrait sa place dans la partie. */}
      {isIos() && !installed && <p className="muted small">Reste dans Safari : n’ajoute pas l’app à l’écran d’accueil en cours de partie.</p>}
      <button
        className="secondary small"
        onClick={() => {
          localStorage.setItem(HIDE_KEY, '1');
          setHidden(true);
        }}
      >
        C’est noté
      </button>
    </div>
  );
}
