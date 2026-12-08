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

/** Messages client → serveur */
export type ClientMessage =
  | { t: 'hello'; role: 'player' | 'mj' | 'plan' | 'spectators'; token?: string }
  | { t: 'join'; pseudo: string; photo?: string | null }
  | { t: 'cmd'; cmd: PlayerCommand | MjCommand };

/** Messages serveur → client */
export type ServerMessage =
  | { t: 'welcome'; role: Identity['kind']; playerId?: string; token?: string; code: string }
  | { t: 'view'; seq: number; view: unknown }
  | { t: 'signal'; seq: number; type: string; payload: Record<string, unknown>; at: number; visibility?: Visibility }
  /** Journal complet, envoyé au seul MJ à la connexion ; la suite arrive par les signaux. */
  | { t: 'journal'; events: GameEvent[] }
  | { t: 'error'; code: string; message: string }
  | { t: 'bye'; reason: string };

/** Taille maximale d'un selfie en data URL (environ 50 Ko d'image). */
export const MAX_PHOTO_CHARS = 72_000;
