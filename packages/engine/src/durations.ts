import type { Durations } from './types.js';

/**
 * Timers par défaut, en secondes : réglage « rapide » (partie de 12 joueurs en une heure environ).
 * Le MJ peut tous les régler au lobby.
 */
/** Quand tous les votants ont voté, il ne reste que ce temps pour changer d'avis (vote à main levée). */
export const ALL_VOTED_SECONDS = 15;

export const DEFAULT_DURATIONS: Durations = {
  launch: 90,
  cupid: 60,
  loversMeet: 45,
  loversReturn: 30,
  seer: 90,
  seerReturn: 30,
  fox: 45,
  guard: 60,
  wolves: 120,
  wolvesReturn: 30,
  colossus: 60,
  colossusReturn: 30,
  witch: 90,
  witchReturn: 30,
  sisters: 90,
  dawn: 60,
  hunter: 60,
  vote: 180,
  revote: 90,
  ballot: 20,
  tieDecision: 120,
  reveal: 15,
  scapegoat: 60,
  backToRooms: 60,
};
