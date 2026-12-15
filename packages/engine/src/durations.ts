import type { Durations } from './types.js';

/**
 * Timers par défaut, en secondes : réglage « rapide » (partie de 12 joueurs en une heure environ).
 * Le MJ peut tous les régler au lobby.
 */
/** Quand tous les votants ont voté, il ne reste que ce temps pour changer d'avis (vote à main levée). */
export const ALL_VOTED_SECONDS = 15;

/**
 * Durée de l'animation de l'aube sur la TV (même découpage que DeathReveal côté web) : le vote démarre
 * dès qu'elle est finie. Intro 6,6 s, puis 9,8 s par mort (tambour, visage, carte), puis 3 s de bilan.
 */
export const dawnRevealMs = (deaths: number) => (deaths === 0 ? 11_800 : 6_600 + deaths * 9_800) + 3_000;

export const DEFAULT_DURATIONS: Durations = {
  launch: 90,
  cupid: 60,
  loversMeet: 45,
  loversReturn: 20,
  seer: 90,
  seerReturn: 20,
  fox: 45,
  guard: 60,
  wolves: 180,
  wolvesReturn: 20,
  colossus: 60,
  colossusReturn: 20,
  witch: 90,
  witchReturn: 20,
  sisters: 90,
  dawn: 60,
  hunter: 30,
  vote: 180,
  revote: 90,
  ballot: 20,
  tieDecision: 120,
  reveal: 15,
  scapegoat: 60,
  backToRooms: 45,
};
