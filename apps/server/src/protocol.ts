import type { Command, GameEvent, Visibility } from '@lg/engine';

/** Qui est derrière une connexion WebSocket. */
export type Identity =
  | { kind: 'guest' }
  | { kind: 'player'; playerId: string }
  | { kind: 'mj' }
  | { kind: 'plan' }
  /** Vue spectateurs sur la TV : ouverte depuis l'ordinateur du MJ, demande le jeton MJ. */
  | { kind: 'spectators' };

type Without<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type PlayerCommand = Without<Extract<Command, { type: 'player.action' | 'player.vote' | 'player.leave' | 'dead.chat' }>, 'playerId'>;
export type MjCommand = Exclude<Extract<Command, { type: `mj.${string}` }>, { type: 'mj.start' }> | { type: 'mj.start' };

/** Musique de la TV, réglée par le MJ. `seq` change à chaque ordre (morceau choisi, suivant, arrêt, reprise). */
export interface MusicState {
  seq: number;
  on: boolean;
  /** 0 à 100. */
  volume: number;
  /** Morceau demandé par le dernier ordre ; null : au hasard. */
  track: string | null;
}
export interface MusicNow {
  track: string | null;
  status: string;
  /** Morceaux dont le fichier n'est pas déployé. */
  missing: string[];
}
export type MusicCommand = { type: 'mj.music' } & ({ op: 'play'; track: string } | { op: 'next' | 'stop' } | { op: 'volume'; volume: number });

/** Messages client → serveur */
export type ClientMessage =
  | { t: 'hello'; role: 'player' | 'mj' | 'plan' | 'spectators'; token?: string }
  | { t: 'join'; pseudo: string; photo?: string | null }
  | { t: 'cmd'; cmd: PlayerCommand | MjCommand | MusicCommand }
  /** La TV dit au MJ ce qu'elle joue. */
  | { t: 'music.now'; now: MusicNow };

/** Messages serveur → client */
export type ServerMessage =
  | { t: 'welcome'; role: Identity['kind']; playerId?: string; token?: string; code: string }
  | { t: 'view'; seq: number; view: unknown }
  | { t: 'signal'; seq: number; type: string; payload: Record<string, unknown>; at: number; visibility?: Visibility }
  /** Journal complet, envoyé au seul MJ à la connexion ; la suite arrive par les signaux. */
  | { t: 'journal'; events: GameEvent[] }
  /** MJ et TV du salon seulement. */
  | { t: 'music'; music: MusicState }
  /** MJ seulement ; null : aucune TV connectée. */
  | { t: 'music.now'; now: MusicNow | null }
  | { t: 'error'; code: string; message: string }
  | { t: 'bye'; reason: string };

/** Taille maximale d'un selfie en data URL (environ 50 Ko d'image). */
export const MAX_PHOTO_CHARS = 72_000;
