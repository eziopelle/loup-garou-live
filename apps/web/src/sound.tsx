import { SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';

/**
 * Ambiance sonore, générée à la volée (aucun fichier à charger, tout marche hors ligne).
 * Pour utiliser de vrais enregistrements, déposer `/sounds/<nom>.mp3` dans `apps/web/public/sounds/` :
 * il remplace automatiquement le son de synthèse du même nom.
 */
export type SoundName = 'vote' | 'change' | 'voteStart' | 'drumroll' | 'drum' | 'sting' | 'rooster' | 'whoosh' | 'gong' | 'potion' | 'wolf' | 'tick' | 'pop' | 'seal';

const KEY = 'lg.sound';
let ctx: AudioContext | null = null;
let enabled = localStorage.getItem(KEY) !== 'off';
/** Le son ne sort que sur la TV ; les téléphones (en silencieux pendant la soirée) se contentent de vibrer. */
let isTv = false;
export const useTvSound = () => {
  isTv = true;
};
const listeners = new Set<() => void>();
const overrides = new Map<SoundName, Promise<string | null>>();

function ac(): AudioContext | null {
  if (!ctx) {
    const C = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  return ctx;
}

/** Les navigateurs exigent un geste de l'utilisateur avant le premier son. */
export function unlockSound() {
  const c = ac();
  if (c && c.state !== 'running') void c.resume().then(notify);
  notify();
}
export const soundReady = () => !!ctx && ctx.state === 'running';
export const soundEnabled = () => enabled;
export function setSoundEnabled(on: boolean) {
  enabled = on;
  localStorage.setItem(KEY, on ? 'on' : 'off');
  if (on) unlockSound();
  notify();
}
const notify = () => listeners.forEach((l) => l());
export function useSoundState() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    // un premier toucher n'importe où débloque l'audio
    const once = () => unlockSound();
    window.addEventListener('pointerdown', once, { once: true });
    return () => {
      listeners.delete(l);
      window.removeEventListener('pointerdown', once);
    };
  }, []);
  return { enabled, ready: soundReady(), unlock: unlockSound, setEnabled: setSoundEnabled };
}

function override(name: SoundName): Promise<string | null> {
  let p = overrides.get(name);
  if (!p) {
    const url = `/sounds/${name}.mp3`;
    p = fetch(url, { method: 'HEAD' })
      .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('audio') ? url : null))
      .catch(() => null);
    overrides.set(name, p);
  }
  return p;
}

// --- Briques de synthèse -------------------------------------------------------
function noise(c: AudioContext, secs: number) {
  const b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * secs)), c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource();
  s.buffer = b;
  return s;
}
function env(c: AudioContext, t: number, peak: number, attack: number, decay: number) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(c.destination);
  return g;
}
function tone(c: AudioContext, type: OscillatorType, f0: number, f1: number, t: number, dur: number, peak: number, attack = 0.01) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  o.connect(env(c, t, peak, attack, dur));
  o.start(t);
  o.stop(t + dur + attack + 0.05);
}
function timpani(c: AudioContext, t: number, peak = 0.9, pitch = 95) {
  tone(c, 'sine', pitch * 1.6, pitch * 0.55, t, 0.55, peak, 0.004);
  const n = noise(c, 0.12);
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 520;
  n.connect(f);
  f.connect(env(c, t, peak * 0.6, 0.002, 0.1));
  n.start(t);
}

const SYNTH: Record<SoundName, (c: AudioContext, t: number) => void> = {
  // Vote posé : petit « toc » de bois.
  // (hauteur légèrement variée à chaque bulletin, ±2 demi-tons, pour que la salle n'entende pas une mitraillette)
  vote(c, t) {
    const k = 2 ** ((Math.random() * 4 - 2) / 12);
    tone(c, 'triangle', 880 * k, 420 * k, t, 0.12, 0.5, 0.003);
    tone(c, 'sine', 1320 * k, 990 * k, t + 0.02, 0.1, 0.18, 0.003);
  },
  // Dernières secondes du timer : tic-tac sec.
  tick(c, t) {
    tone(c, 'square', 1800, 1700, t, 0.03, 0.08, 0.001);
  },
  // Un joueur arrive dans le lobby : « pop » doux.
  pop(c, t) {
    tone(c, 'sine', 420, 880, t, 0.09, 0.3, 0.004);
  },
  // Changement de moment : coup sourd et grave, puis une note tenue.
  seal(c, t) {
    timpani(c, t, 0.7, 55);
    tone(c, 'sine', 110, 108, t + 0.04, 1.2, 0.2, 0.03);
  },
  // Vote modifié : deux notes qui se croisent.
  change(c, t) {
    tone(c, 'triangle', 520, 520, t, 0.1, 0.35);
    tone(c, 'triangle', 780, 780, t + 0.09, 0.14, 0.35);
  },
  // Ouverture du vote : gong grave.
  voteStart(c, t) {
    timpani(c, t, 0.9, 80);
    tone(c, 'sine', 196, 190, t + 0.05, 1.8, 0.35, 0.02);
    tone(c, 'sine', 392, 388, t + 0.05, 1.4, 0.18, 0.02);
  },
  // Roulement de tambour qui s'accélère (≈ 4 s), puis coup final.
  drumroll(c, t) {
    let at = 0;
    let gap = 0.16;
    while (at < 3.6) {
      const k = at / 3.6;
      timpani(c, t + at, 0.18 + 0.5 * k, 110 + 30 * Math.random());
      at += gap;
      gap = Math.max(0.045, gap * 0.9);
    }
    timpani(c, t + 3.8, 1, 70);
  },
  drum(c, t) {
    timpani(c, t, 0.95, 90);
  },
  // Accord menaçant : la révélation.
  sting(c, t) {
    for (const f of [110, 165, 233]) tone(c, 'sawtooth', f, f * 0.97, t, 1.6, 0.14, 0.04);
    timpani(c, t, 0.8, 60);
  },
  // Coq : « co-co-ri-co-o-o ».
  rooster(c, t) {
    const notes: [number, number, number, number][] = [
      [520, 760, 0.0, 0.2],
      [700, 790, 0.24, 0.14],
      [800, 1080, 0.42, 0.24],
      [960, 780, 0.7, 0.16],
      [1050, 600, 0.9, 0.9],
    ];
    for (const [f0, f1, st, d] of notes) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, t + st);
      o.frequency.linearRampToValueAtTime(f1, t + st + d);
      const lfo = c.createOscillator();
      const lg = c.createGain();
      lfo.frequency.value = 26;
      lg.gain.value = f0 * 0.03;
      lfo.connect(lg);
      lg.connect(o.frequency);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1500;
      bp.Q.value = 2.2;
      o.connect(bp);
      bp.connect(env(c, t + st, 0.5, 0.025, d));
      o.start(t + st);
      lfo.start(t + st);
      o.stop(t + st + d + 0.1);
      lfo.stop(t + st + d + 0.1);
    }
  },
  // Souffle : arrivée dans le salon.
  whoosh(c, t) {
    const n = noise(c, 1.4);
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.4;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(2400, t + 1);
    n.connect(f);
    f.connect(env(c, t, 0.4, 0.5, 0.8));
    n.start(t);
  },
  gong(c, t) {
    for (const [f, p] of [[150, 0.5], [225, 0.3], [340, 0.2]] as const) tone(c, 'sine', f, f * 0.99, t, 2.6, p, 0.01);
  },
  // Potion : bulles montantes.
  potion(c, t) {
    for (let i = 0; i < 7; i++) tone(c, 'sine', 300 + i * 90, 500 + i * 140, t + i * 0.09, 0.16, 0.22, 0.01);
  },
  // Hurlement lointain.
  wolf(c, t) {
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(260, t);
    o.frequency.exponentialRampToValueAtTime(520, t + 0.9);
    o.frequency.exponentialRampToValueAtTime(300, t + 2.2);
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    o.connect(f);
    f.connect(env(c, t, 0.28, 0.5, 1.8));
    o.start(t);
    o.stop(t + 2.4);
  },
};

const soundListeners = new Set<(name: SoundName) => void>();
/** Prévient à chaque effet sonore joué (la musique baisse pendant ce temps). */
export function onSound(l: (name: SoundName) => void): () => void {
  soundListeners.add(l);
  return () => void soundListeners.delete(l);
}

export function play(name: SoundName, delayMs = 0) {
  if (!enabled || !isTv) return;
  const go = () => {
    soundListeners.forEach((l) => l(name));
    void override(name).then((url) => {
      if (url) {
        const a = new Audio(url);
        void a.play().catch(() => {});
        return;
      }
      const c = ac();
      if (!c || c.state !== 'running') return;
      SYNTH[name](c, c.currentTime + 0.02);
    });
  };
  if (delayMs > 0) setTimeout(go, delayMs);
  else go();
}

/** Bouton de la TV pour activer / couper le son (affiche une invite tant que l'audio n'est pas débloqué). */
export function SoundToggle() {
  const s = useSoundState();
  if (!s.enabled)
    return <button className="secondary small" onClick={() => s.setEnabled(true)}><SpeakerSlash /> Son coupé</button>;
  if (!s.ready)
    return <button className="small pulse-btn" onClick={() => { s.unlock(); play('drum'); }}><SpeakerHigh /> Activer le son</button>;
  return <button className="secondary small" onClick={() => s.setEnabled(false)}><SpeakerHigh /> Son activé</button>;
}
