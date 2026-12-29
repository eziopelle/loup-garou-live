// Types partagés du moteur. L'état (GameState) est un objet JSON pur :
// sérialisable, rejouable, sans fonction. Les fonctions (rôles, étapes)
// vivent dans le registre et sont retrouvées par leur identifiant.

export type PlayerId = string;
export type RoomId = string;
export type Team = 'village' | 'wolves' | 'solo';
export type Winner = 'village' | 'wolves' | 'lovers' | 'angel' | 'none';

export interface Room {
  id: RoomId;
  name: string;
  /** Numéro de la pièce : sert aux voisinages (Montreur d'ours). */
  number: number;
  /** Le lieu de réunion (vote, loups, Sorcière, morts). Exactement une pièce l'est. */
  isLobby: boolean;
}

export const DURATION_KEYS = [
  'launch',
  'cupid',
  'loversMeet',
  'loversReturn',
  'seer',
  'seerReturn',
  'fox',
  'guard',
  'wolves',
  'wolvesReturn',
  'colossus',
  'colossusReturn',
  'witch',
  'witchReturn',
  'sisters',
  'dawn',
  'hunter',
  'vote',
  'revote',
  'ballot',
  'tieDecision',
  'reveal',
  'scapegoat',
  'backToRooms',
] as const;
export type DurationKey = (typeof DURATION_KEYS)[number];
/** Durées en secondes, toutes réglables par le MJ au lobby. */
export type Durations = Record<DurationKey, number>;

export interface GameConfig {
  rooms: Room[];
  roleCounts: Record<string, number>;
  durations: Durations;
  /** Vote secret : pas de vote en direct ; à la fin du débat, chacun a quelques secondes pour voter, puis tout est dévoilé. */
  secretVote?: boolean;
  /** Qui anime la partie (compte du village choisi par le MJ) : affiché sur la TV, les téléphones et l'écran MJ. */
  master?: GameMaster | null;
}

/** Maître du jeu affiché : prénom et photo de son compte. */
export interface GameMaster {
  name: string;
  photoUrl: string | null;
  accountId?: string | null;
}

export type DeathCause =
  | 'wolves'
  | 'witch'
  | 'vote'
  | 'hunter'
  | 'colossus'
  | 'scapegoat'
  | 'love'
  | 'mj';

export interface Player {
  id: PlayerId;
  pseudo: string;
  photoUrl: string | null;
  roomId: RoomId | null;
  roleId: string | null;
  alive: boolean;
  connected: boolean;
  /** Faux pour l'Idiot révélé, ou si le Bouc émissaire l'a exclu du vote du jour. */
  canVote: boolean;
  /** Rôle révélé à tous (mort, Idiot gracié). */
  revealed: boolean;
  /** Rôle affiché à la révélation ; null si caché (Servante). */
  revealedRole: string | null;
  loverId: PlayerId | null;
  /** Mention publique, par exemple 'maid' quand la Servante s'est révélée. */
  publicTag: string | null;
  /** Mémoire propre au rôle (potions utilisées, bouclier de l'Ancien...). */
  roleState: Record<string, unknown>;
  /** Joueur fictif du mode essai : le serveur le fait jouer au hasard. */
  bot?: boolean;
}

export interface PendingDeath {
  playerId: PlayerId;
  cause: DeathCause;
  /** Mort définitive : la Sorcière ne peut pas l'annuler (Colosse). */
  final: boolean;
}

export interface Death {
  playerId: PlayerId;
  cause: DeathCause;
  day: number;
  night: number;
  revealedRole: string | null;
}

export interface Action {
  stepKey: string;
  actorId: PlayerId | 'mj';
  type: string;
  targetId?: string;
  targetIds?: string[];
  at: number;
}

export type Phase =
  | 'lobby'
  | 'launch'
  | 'night'
  | 'dawn'
  | 'vote'
  | 'tie'
  | 'reveal'
  | 'reaction'
  | 'return'
  | 'over';

export interface AgendaItem {
  defId: string;
  data?: Record<string, unknown>;
}

export interface StepInstance {
  key: string;
  defId: string;
  roleId: string | null;
  phase: Phase;
  label: string;
  publicLabel: string;
  actors: PlayerId[];
  input: 'mj' | 'player' | 'none';
  sub: 'act' | 'return';
  actDuration: number;
  returnDuration: number;
  /** Types d'action déjà utilisés pendant cette étape. */
  done: string[];
  actions: Action[];
  data: Record<string, unknown>;
}

export interface VoteState {
  day: number;
  round: 1 | 2;
  candidates: PlayerId[];
  voters: PlayerId[];
  ballots: Record<PlayerId, PlayerId | null>;
}

/** Un vote terminé : qui a voté contre qui (public, c'est un vote à main levée). */
export interface VoteRecord {
  day: number;
  round: 1 | 2;
  ballots: Record<PlayerId, PlayerId | null>;
  counts: Record<PlayerId, number>;
}

export type Visibility =
  | { to: 'all' }
  | { to: 'mj' }
  | { to: 'spectators' }
  | { to: 'players'; ids: PlayerId[] };

export interface GameEvent {
  seq: number;
  type: string;
  payload: Record<string, unknown>;
  at: number;
  visibility: Visibility;
}

export interface GameState {
  id: string;
  code: string;
  status: 'lobby' | 'running' | 'over';
  config: GameConfig;
  players: PlayerId[];
  playersById: Record<PlayerId, Player>;
  phase: Phase;
  step: StepInstance | null;
  agenda: AgendaItem[];
  /** Heure absolue (ms) de fin de la sous-étape en cours. */
  deadline: number | null;
  /** Temps restant figé pendant une pause (ms). */
  pausedRemaining: number | null;
  dayNumber: number;
  nightNumber: number;
  winner: Winner | null;
  pendingDeaths: PendingDeath[];
  deaths: Death[];
  vote: VoteState | null;
  /** Historique des votes terminés (le plus ancien d'abord). */
  voteLog: VoteRecord[];
  /** Électeurs autorisés pour le vote d'un jour donné (Bouc émissaire). */
  voteRestriction: { day: number; voters: PlayerId[] } | null;
  /** Où se trouve chaque joueur hors de sa chambre (déplacement de la Voyante). MJ et spectateurs seulement. */
  locations: Record<PlayerId, RoomId>;
  flags: {
    villagePowersLost: boolean;
    /** Aube retenue : les morts de la nuit ne sont annoncés qu'au signal du MJ (animation de suspense). */
    dawnHold: boolean;
  };
  /** Dernière animation lancée par le MJ ; ne vaut que tant que l'étape `stepKey` est en cours. */
  cue: Cue | null;
  rngState: number;
  stepSeq: number;
  eventSeq: number;
  /** Derniers événements seulement (voir LOG_WINDOW) ; le journal complet est dans les `events` renvoyés. */
  log: GameEvent[];
}

export type CueKind = 'dawn.reveal' | 'arrive';
export interface Cue {
  kind: CueKind;
  stepKey: string;
  /** Numéro d'événement : relancer la même animation change ce numéro. */
  seq: number;
  at: number;
}

export type Command =
  | { type: 'player.join'; playerId: PlayerId; pseudo: string; photoUrl?: string | null; bot?: boolean }
  | { type: 'player.leave'; playerId: PlayerId }
  | { type: 'player.connection'; playerId: PlayerId; connected: boolean }
  | { type: 'player.action'; playerId: PlayerId; actionType: string; targetId?: string; targetIds?: string[] }
  | { type: 'player.vote'; playerId: PlayerId; targetId: PlayerId | null }
  | { type: 'dead.chat'; playerId: PlayerId; text: string }
  | { type: 'mj.config'; config: Partial<GameConfig> }
  | { type: 'mj.kick'; playerId: PlayerId }
  | { type: 'mj.master'; master: GameMaster | null }
  | { type: 'mj.start'; seed: number }
  | { type: 'mj.action'; actionType: string; targetId?: string; targetIds?: string[] }
  | { type: 'mj.tieBreak'; mode: 'revote' }
  | { type: 'mj.tieBreak'; mode: 'decide'; playerId: PlayerId }
  | { type: 'mj.control'; op: 'pause' | 'resume' | 'skipStep' }
  | { type: 'mj.control'; op: 'addTime'; seconds: number }
  | { type: 'mj.override'; op: 'kill' | 'revive'; playerId: PlayerId }
  | { type: 'mj.cue'; kind: CueKind };

export type ErrorCode =
  | 'NOT_IN_LOBBY'
  | 'BAD_MASTER'
  | 'NOT_RUNNING'
  | 'PSEUDO_TAKEN'
  | 'PLAYER_EXISTS'
  | 'GAME_FULL'
  | 'INVALID_CONFIG'
  | 'UNKNOWN_PLAYER'
  | 'NO_STEP'
  | 'NOT_ACTOR'
  | 'WRONG_INPUT'
  | 'INVALID_ACTION'
  | 'INVALID_TARGET'
  | 'ALREADY_DONE'
  | 'VOTE_CLOSED'
  | 'CANNOT_VOTE'
  | 'PAUSED'
  | 'NOT_PAUSED'
  | 'NO_TIE'
  | 'NOT_DEAD'
  | 'CHAT_CLOSED';

export interface EngineError {
  code: ErrorCode;
  message: string;
}

export interface Result {
  state: GameState;
  events: GameEvent[];
  error?: EngineError;
}
