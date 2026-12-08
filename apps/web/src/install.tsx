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
      <ul>
        <li>Coupe le son : l’app te prévient par <strong>vibration</strong>.</li>
        <li>Garde cette page ouverte pendant toute la partie ; l’écran reste allumé tout seul.</li>
        <li>Baisse la luminosité : personne ne doit voir ton écran depuis le couloir.</li>
        {!installed && deferred && (
          <li>
            Pour plus de confort, installe l’app : <button className="small" onClick={install}>Installer Loup-Garou</button>
          </li>
        )}
        {/* Pas de conseil d'installation sur iPhone : l'app de l'écran d'accueil n'y partage pas
            sa mémoire avec Safari, le joueur perdrait sa place dans la partie. */}
        {isIos() && !installed && <li>Reste dans Safari : n’ajoute pas l’app à l’écran d’accueil en cours de partie.</li>}
      </ul>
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
