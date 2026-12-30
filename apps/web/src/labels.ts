import { ALL_ROLES, type DurationKey } from '@lg/engine';

export const ROLES = ALL_ROLES;
export const roleName = (id: string | null | undefined) => ROLES.find((r) => r.id === id)?.name ?? '?';

export const DURATION_LABELS: Record<DurationKey, string> = {
  launch: 'Rejoindre sa pièce au lancement',
  cupid: 'Cupidon : choisir les amoureux',
  loversMeet: 'Amoureux : se retrouver',
  loversReturn: "Amoureux : retour (fin de 1re nuit)",
  seer: 'Voyante',
  seerReturn: 'Voyante : regagner sa pièce avant l’aube',
  fox: 'Renard : flairer trois pièces',
  guard: 'Salvateur : protéger une pièce',
  wolves: 'Loups : descendre et choisir',
  wolvesReturn: 'Loups : remonter',
  colossus: 'Costaud : entrer chez un loup',
  colossusReturn: 'Costaud : rejoindre le lieu de réunion',
  witch: 'Sorcière : descendre et choisir',
  witchReturn: 'Sorcière : remonter',
  sisters: 'Sœurs jumelles : se retrouver',
  dawn: 'Aube : annonce et descente au lieu de réunion',
  hunter: 'Chasseur : tirer',
  vote: 'Vote',
  revote: 'Second tour en cas d’égalité',
  ballot: 'Vote secret : temps pour voter après le débat',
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
  tie: 'Égalité',
  reveal: 'Révélation',
  reaction: 'Réaction',
  return: 'Retour aux chambres',
  over: 'Partie terminée',
};

export const ACTION_LABELS: Record<string, string> = {
  kill: 'Victime',
  save: 'Potion de vie',
  visit: 'Aller dans cette pièce',
  pair: 'Lier ces deux amoureux',
  shoot: 'Tirer',
  strike: 'Entrer dans cette pièce',
  protect: 'Protéger cette pièce',
  sniff: 'Flairer autour de cette pièce',
  allow: 'Autoriser à voter',
  take: 'Prendre son rôle',
  choose: 'Choisir',
};
/** Libellé d'une action selon l'étape (la potion de mort et la victime des loups utilisent toutes deux `kill`). */
export const actionLabel = (stepId: string | undefined, type: string) =>
  type === 'kill' && stepId === 'witch.potions' ? 'Potion de mort' : (ACTION_LABELS[type] ?? type);
