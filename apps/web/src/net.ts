import type { GameEvent } from '@lg/engine';
import { useCallback, useEffect, useRef, useState } from 'react';

export type Role = 'player' | 'mj' | 'plan' | 'spectators';
export interface Welcome {
  role: string;
  playerId?: string;
  token?: string;
  code: string;
}
export interface ServerError {
  code: string;
  message: string;
}

/** Réglage de la musique par le MJ ; `seq` change à chaque ordre (morceau choisi, suivant, arrêt, reprise). */
export interface MusicState {
  seq: number;
  on: boolean;
  volume: number;
  track: string | null;
}
/** Ce que joue la TV, renvoyé au MJ. null : aucune TV connectée. */
export interface MusicNow {
  track: string | null;
  status: 'playing' | 'loading' | 'stopped' | 'muted' | 'blocked' | 'missing';
  missing: string[];
}

// --- Jetons gardés sur l'appareil -------------------------------------------
const key = (kind: 'player' | 'mj', code: string) => `lg.${kind}.${code}`;
export const tokens = {
  get: (kind: 'player' | 'mj', code: string) => localStorage.getItem(key(kind, code)),
  set: (kind: 'player' | 'mj', code: string, t: string) => localStorage.setItem(key(kind, code), t),
  clear: (kind: 'player' | 'mj', code: string) => localStorage.removeItem(key(kind, code)),
};

export async function createGame(): Promise<{ code: string; mjToken: string }> {
  const res = await fetch('/api/games', { method: 'POST' });
  if (!res.ok) throw new Error('Impossible de créer la partie');
  return res.json();
}

export async function gameExists(code: string): Promise<boolean> {
  const res = await fetch(`/api/games/${code}`);
  return res.ok;
}

/**
 * Connexion temps réel à une partie, avec reconnexion automatique.
 * Le serveur fait autorité : on envoie des intentions, on affiche la vue reçue.
 */
export function useGame<V = any>(code: string, role: Role) {
  const [view, setView] = useState<V | null>(null);
  const [welcome, setWelcome] = useState<Welcome | null>(null);
  const [error, setError] = useState<ServerError | null>(null);
  const [connected, setConnected] = useState(false);
  const [signals, setSignals] = useState<{ type: string; payload: any; at: number }[]>([]);
  /** MJ seulement : journal complet (reçu à la connexion, puis complété par les signaux). */
  const [journal, setJournal] = useState<GameEvent[]>([]);
  /** MJ et TV : musique de la soirée. */
  const [music, setMusic] = useState<MusicState | null>(null);
  const [musicNow, setMusicNow] = useState<MusicNow | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    let stop = false;
    let retry = 0;
    let current: WebSocket | null = null;
    let lastSeen = 0;
    let connectTimer: ReturnType<typeof setTimeout> | undefined;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;

    const onMessage = (msg: any) => {
      if (msg.t === 'view') setView(msg.view);
      else if (msg.t === 'music') setMusic(msg.music);
      else if (msg.t === 'music.now') setMusicNow(msg.now);
      else if (msg.t === 'journal') setJournal(msg.events);
      else if (msg.t === 'welcome') {
        setWelcome(msg);
        if (msg.token) tokens.set('player', code, msg.token);
      } else if (msg.t === 'error') setError({ code: msg.code, message: msg.message });
      else if (msg.t === 'bye') {
        tokens.clear('player', code);
        setError({ code: 'BYE', message: msg.reason });
      } else if (msg.t === 'signal') {
        setSignals((s) => [...s.slice(-50), msg]);
        if (msg.visibility)
          setJournal((j) =>
            j.length && j[j.length - 1]!.seq >= msg.seq
              ? j
              : [...j, { seq: msg.seq, type: msg.type, payload: msg.payload, at: msg.at, visibility: msg.visibility }],
          );
        // Vibration sans son : réveil d'une étape ou rôle attribué.
        if ((msg.type === 'wake' || msg.type === 'role.assigned' || msg.type === 'cue' || msg.type === 'ballot.open') && 'vibrate' in navigator) navigator.vibrate([200, 100, 200]);
      }
    };

    /** Abandonne une connexion (fermée, bloquée ou silencieuse) et en prépare une nouvelle. */
    const drop = (ws: WebSocket, now = false) => {
      if (current !== ws) return;
      current = null;
      clearTimeout(connectTimer);
      clearInterval(ping);
      ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
      try {
        ws.close();
      } catch {
        // déjà fermée
      }
      setConnected(false);
      if (stop) return;
      clearTimeout(retryTimer);
      retryTimer = setTimeout(open, now ? 0 : Math.min(10_000, 500 * 2 ** retry++));
    };

    const open = () => {
      if (stop || current) return;
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${location.host}/api/games/${code}/ws`);
      current = ws;
      wsRef.current = ws;
      // Une tentative peut rester bloquée sans jamais échouer (wifi entre deux pièces) : on abandonne après 8 s.
      connectTimer = setTimeout(() => ws.readyState !== WebSocket.OPEN && drop(ws), 8_000);
      ws.onopen = () => {
        clearTimeout(connectTimer);
        retry = 0;
        lastSeen = Date.now();
        setConnected(true);
        const token = role === 'player' ? tokens.get('player', code) : role === 'plan' ? null : tokens.get('mj', code);
        ws.send(JSON.stringify({ t: 'hello', role, token: token ?? undefined }));
        // Connexion morte sans fermeture (téléphone sorti du wifi) : plus rien reçu depuis 45 s, on reconnecte.
        ping = setInterval(() => {
          if (Date.now() - lastSeen > 45_000) return drop(ws, true);
          if (ws.readyState === WebSocket.OPEN) ws.send('ping');
        }, 15_000);
      };
      ws.onmessage = (ev) => {
        lastSeen = Date.now();
        if (ev.data === 'pong') return;
        onMessage(JSON.parse(ev.data));
      };
      ws.onclose = () => drop(ws);
    };

    // Retour du réseau ou de l'écran : on vérifie tout de suite la connexion.
    const wake = () => {
      if (stop || document.visibilityState === 'hidden') return;
      if (current?.readyState === WebSocket.OPEN) {
        if (Date.now() - lastSeen > 20_000) current.send('ping');
        return;
      }
      retry = 0;
      if (current) drop(current, true);
      else {
        clearTimeout(retryTimer);
        open();
      }
    };
    window.addEventListener('online', wake);
    document.addEventListener('visibilitychange', wake);
    open();
    return () => {
      stop = true;
      window.removeEventListener('online', wake);
      document.removeEventListener('visibilitychange', wake);
      clearTimeout(retryTimer);
      if (current) drop(current);
    };
  }, [code, role]);

  const send = useCallback((msg: unknown) => {
    setError(null);
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    else setError({ code: 'OFFLINE', message: 'Connexion perdue, nouvelle tentative…' });
  }, []);
  const cmd = useCallback((c: unknown) => send({ t: 'cmd', cmd: c }), [send]);

  /** La TV dit ce qu'elle joue (rien à signaler si la connexion est coupée : elle le redira en revenant). */
  const reportMusic = useCallback((now: MusicNow) => {
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'music.now', now }));
  }, []);

  return { view, welcome, error, connected, signals, journal, music, musicNow, reportMusic, send, cmd, clearError: () => setError(null) };
}

/** Temps restant avant une deadline du serveur, rafraîchi chaque seconde. */
export function useCountdown(deadline: number | null, paused = false, remaining: number | null = null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  if (paused) return remaining ?? 0;
  if (deadline === null) return null;
  return Math.max(0, deadline - now);
}

export const fmt = (ms: number | null) => {
  if (ms === null) return '';
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
