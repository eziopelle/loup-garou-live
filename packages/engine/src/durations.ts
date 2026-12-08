import type { Durations } from './types.js';

/** Timers par défaut, en secondes. Le MJ peut tous les régler au lobby. */
export const DEFAULT_DURATIONS: Durations = {
  launch: 120,
  cupid: 60,
  loversMeet: 60,
  loversReturn: 30,
  seer: 120,
  seerReturn: 30,
  fox: 60,
  guard: 60,
  wolves: 180,
  wolvesReturn: 60,
  colossus: 60,
  colossusReturn: 30,
  witch: 180,
  witchReturn: 60,
  sisters: 120,
  dawn: 60,
  hunter: 60,
  vote: 300,
  revote: 120,
  ballot: 20,
  tieDecision: 120,
  reveal: 15,
  scapegoat: 60,
  backToRooms: 90,
};
