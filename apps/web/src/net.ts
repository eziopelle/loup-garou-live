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
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    let stop = false;
    let retry = 0;
    let ping: ReturnType<typeof setInterval> | undefined;
    const open = () => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${location.host}/api/games/${code}/ws`);
      wsRef.current = ws;
      ws.onopen = () => {
        retry = 0;
        setConnected(true);
        const token = role === 'player' ? tokens.get('player', code) : role === 'plan' ? null : tokens.get('mj', code);
        ws.send(JSON.stringify({ t: 'hello', role, token: token ?? undefined }));
        ping = setInterval(() => ws.readyState === 1 && ws.send('ping'), 20_000);
      };
      ws.onmessage = (ev) => {
        if (ev.data === 'pong') return;
        const msg = JSON.parse(ev.data);
        if (msg.t === 'view') setView(msg.view);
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
          if ((msg.type === 'wake' || msg.type === 'role.assigned') && 'vibrate' in navigator) navigator.vibrate([200, 100, 200]);
        }
      };
      ws.onclose = () => {
        clearInterval(ping);
        setConnected(false);
        if (!stop) setTimeout(open, Math.min(10_000, 500 * 2 ** retry++));
      };
    };
    open();
    return () => {
      stop = true;
      clearInterval(ping);
      wsRef.current?.close();
    };
  }, [code, role]);

  const send = useCallback((msg: unknown) => {
    setError(null);
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    else setError({ code: 'OFFLINE', message: 'Connexion perdue, nouvelle tentative…' });
  }, []);
  const cmd = useCallback((c: unknown) => send({ t: 'cmd', cmd: c }), [send]);

  return { view, welcome, error, connected, signals, journal, send, cmd, clearError: () => setError(null) };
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
