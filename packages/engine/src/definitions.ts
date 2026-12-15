import type {
  Action,
  AgendaItem,
  DeathCause,
  DurationKey,
  GameState,
  Phase,
  PlayerId,
  RoomId,
  Team,
  Visibility,
  Winner,
} from './types.js';

/**
 * Verbes contrôlés offerts aux rôles. Un rôle ne modifie jamais l'état
 * directement : il passe par ces verbes, qui tracent tout dans le journal.
 */
export interface EngineCtx {
  readonly now: number;
  /** Ajoute une mort de nuit, annoncée à l'aube. Passe par les hooks onNightKill. */
  markForDeath(playerId: PlayerId, cause: DeathCause, opts?: { final?: boolean }): void;
  /** Annule une mort de nuit non définitive (potion de vie). */
  save(playerId: PlayerId): boolean;
  /** Tue tout de suite (jour, tir du Chasseur). Déclenche amoureux et hooks onDeath. */
  killNow(playerId: PlayerId, cause: DeathCause, opts?: { hideRole?: boolean }): void;
  setLovers(a: PlayerId, b: PlayerId): void;
  setCanVote(playerId: PlayerId, canVote: boolean): void;
  setPublicTag(playerId: PlayerId, tag: string | null): void;
  /** Électeurs autorisés au prochain vote (Bouc émissaire). */
  restrictNextVote(voters: PlayerId[]): void;
  /** Tous les villageois perdent leurs pouvoirs (Ancien éliminé par le village). */
  loseVillagePowers(): void;
  /** Fin immédiate de la partie (Ange). */
  declareWinner(winner: Winner): void;
  /** Révèle publiquement le rôle d'un joueur vivant (Idiot gracié). */
  reveal(playerId: PlayerId): void;
  /** Place un joueur dans une pièce hors de sa chambre (MJ et spectateurs seulement). */
  setLocation(playerId: PlayerId, roomId: RoomId): void;
  setRoleState(playerId: PlayerId, patch: Record<string, unknown>): void;
  /** Change le rôle d'un joueur (Servante), avec un état de rôle neuf. */
  changeRole(playerId: PlayerId, roleId: string): void;
  /** Insère une étape : juste après l'étape en cours ('next') ou en fin de phase ('end'). */
  pushStep(item: AgendaItem, where?: 'next' | 'end'): void;
  emit(type: string, payload: Record<string, unknown>, visibility: Visibility): void;
  random(): number;
}

/**
 * Étiquette publique des retours dans les chambres juste avant l'aube (amoureux, Voyante) : volontairement
 * vague, pour ne trahir ni qui bouge ni pourquoi.
 */
export const PRE_DAWN_LABEL = 'Le jour va bientôt se lever';

export type TargetKind = 'player' | 'room';

export interface StepDefinition {
  id: string;
  /** Étiquette montrée au MJ, aux spectateurs et aux acteurs. */
  label: string;
  /** Étiquette du plan public (par défaut : label). Ne doit rien révéler. */
  publicLabel?: string;
  phase: Phase;
  /** Consigne affichée sur le téléphone de l'acteur (où aller, quoi faire). */
  instruction?: (s: GameState, actor: PlayerId, data: Record<string, unknown>) => string;
  /** Des vivants descendent au salon pendant cette étape : la TV masque la vue spectateurs. */
  livingInLobby?: boolean;
  actors: (s: GameState, data: Record<string, unknown>) => PlayerId[];
  /** Si vrai, l'étape a lieu même sans acteur (aube, vote...). */
  runsWithoutActors?: boolean;
  act: DurationKey | ((s: GameState, data: Record<string, unknown>) => number);
  ret?: DurationKey | ((s: GameState, data: Record<string, unknown>) => number);
  input: 'mj' | 'player' | 'none';
  /** Types d'action possibles. Défaut : ['choose']. */
  actionTypes?: string[];
  targetKind?: TargetKind;
  /** Nombre de cibles d'une action (Cupidon : 2). Défaut : 1. */
  targetCount?: number | 'any';
  targets?: (s: GameState, actor: PlayerId | 'mj', type: string, data: Record<string, unknown>) => string[];
  /**
   * Fin de la sous-étape « agir » : 'allTypes' (défaut) quand tous les types
   * disponibles ont été utilisés, 'deadline' seulement au timer.
   */
  endsWhen?: 'allTypes' | 'deadline';
  onStart?: (s: GameState, ctx: EngineCtx, data: Record<string, unknown>) => void;
  resolve?: (s: GameState, a: Action, ctx: EngineCtx, data: Record<string, unknown>) => void;
  onEnd?: (s: GameState, ctx: EngineCtx, data: Record<string, unknown>) => void;
}

export interface RoleDefinition {
  id: string;
  team: Team;
  name: string;
  /** Explication complète affichée au joueur. */
  description: string;
  /** Ordre de passage la nuit ; absent = pas d'étape de nuit. */
  nightOrder?: number;
  firstNightOnly?: boolean;
  /** Nombre d'exemplaires imposé quand le rôle est présent (Sœurs : 2). */
  exactCount?: number;
  steps?: StepDefinition[];
  /** Étapes déclenchées par un hook (pas générées la nuit). */
  reactionSteps?: StepDefinition[];
  hooks?: {
    /** 'cancel' = la mort de nuit est annulée (Ancien) ; 'final' = la Sorcière ne peut plus la sauver (Colosse). */
    onNightKill?: (s: GameState, self: PlayerId, cause: DeathCause, ctx: EngineCtx) => 'keep' | 'cancel' | 'final';
    /**
     * Appelé pour chaque joueur vivant quand quelqu'un (lui compris) va mourir la nuit, avant le hook
     * onNightKill de la victime. true = la mort est empêchée (Salvateur).
     */
    onAnyNightKill?: (s: GameState, self: PlayerId, victim: PlayerId, cause: DeathCause, ctx: EngineCtx) => boolean;
    onDeath?: (s: GameState, self: PlayerId, cause: DeathCause, ctx: EngineCtx) => void;
    /** Appelé quand le village élimine ce joueur ; false = il survit (Idiot). */
    onVoteElimination?: (s: GameState, self: PlayerId, ctx: EngineCtx) => boolean;
    /** Égalité au vote ; true = le rôle s'en charge (Bouc émissaire). */
    onVoteTie?: (s: GameState, self: PlayerId, tied: PlayerId[], ctx: EngineCtx) => boolean;
    /** À l'aube, après l'annonce des morts (Montreur d'ours). */
    onDawn?: (s: GameState, self: PlayerId, ctx: EngineCtx) => void;
  };
  /**
   * Fenêtre avant la révélation d'un joueur éliminé par le vote (Servante).
   * Le joueur peut utiliser l'action `actionType` sur l'éliminé.
   */
  revealWindow?: {
    actionType: string;
    apply: (s: GameState, self: PlayerId, eliminated: PlayerId, ctx: EngineCtx) => { hideRole: boolean };
  };
}
