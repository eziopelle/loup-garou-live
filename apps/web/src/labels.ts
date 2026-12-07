import { ALL_ROLES, type DurationKey } from '@lg/engine';

export const ROLES = ALL_ROLES;
export const roleName = (id: string | null | undefined) => ROLES.find((r) => r.id === id)?.name ?? '?';

export const DURATION_LABELS: Record<DurationKey, string> = {
  launch: 'Rejoindre sa pièce au lancement',
  cupid: 'Cupidon : choisir les amoureux',
  loversMeet: 'Amoureux : se retrouver',
  loversReturn: "Amoureux : retour (fin de 1re nuit)",
  seer: 'Voyante',
  wolves: 'Loups : descendre et choisir',
  wolvesReturn: 'Loups : remonter',
  colossus: 'Costaud : entrer chez un loup',
  colossusReturn: 'Costaud : descendre au salon',
  witch: 'Sorcière : descendre et choisir',
  witchReturn: 'Sorcière : remonter',
  sisters: 'Sœurs jumelles : se retrouver',
  dawn: 'Aube : annonce et descente au salon',
  hunter: 'Chasseur : tirer',
  vote: 'Vote',
  revote: 'Second tour en cas d’égalité',
  tieDecision: 'Décision du MJ en cas d’égalité',
  reveal: 'Pause avant révélation (Servante)',
  scapegoat: 'Bouc émissaire : choisir les votants',
  backToRooms: 'Retour aux chambres',
};

export const PHASE_LABELS: Record<string, string> = {
  lobby: 'Préparation',
  launch: 'Lancement',
  night: 'Nuit',
  dawn: 'Aube',
  vote: 'Jour',
  return: 'Retour aux chambres',
  over: 'Partie terminée',
};
