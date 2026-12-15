import type { Engine } from './engine.js';
import { allPlayers, occupiedRooms, player, roomOf } from './helpers.js';
import type { DurationKey, GameEvent, GameMaster, GameState, Phase, PlayerId, Room, VoteRecord, Winner } from './types.js';

/** Historique public des votes terminés (c'est un vote à main levée). */
const voteHistory = (s: GameState): VoteRecord[] => structuredClone(s.voteLog ?? []);

/** Vote en cours, tel que la TV le montre en direct : qui a voté contre qui, au fur et à mesure. */
export interface LiveVote {
  round: 1 | 2;
  candidates: PlayerId[];
  voters: PlayerId[];
  /** Vide pendant un vote secret : on ne voit personne voter avant la fin. */
  ballots: Record<PlayerId, PlayerId | null>;
  secret: boolean;
  /** Vote secret : faux pendant le débat, vrai pendant la courte fenêtre de vote. Toujours vrai sinon. */
  open: boolean;
  votedCount: number;
  /** Tous les votants vivants ont voté : le timer a fondu à quelques secondes. */
  allIn: boolean;
}
/** Tous les votants vivants ont voté. */
const allVoted = (s: GameState) => !!s.vote && s.vote.voters.every((id) => !s.playersById[id]?.alive || s.vote!.ballots[id] !== undefined);
/** Le vote se fait-il maintenant ? (vote secret : seulement pendant la fenêtre qui suit le débat) */
const voteOpen = (s: GameState) => !!s.step && s.step.defId === 'vote' && s.step.sub === (s.step.returnDuration > 0 ? 'return' : 'act');
export const liveVote = (s: GameState): LiveVote | null => {
  if (!s.vote || s.step?.defId !== 'vote') return null;
  const secret = Boolean(s.config.secretVote);
  return {
    round: s.vote.round,
    candidates: [...s.vote.candidates],
    voters: [...s.vote.voters],
    ballots: secret ? {} : { ...s.vote.ballots },
    secret,
    open: voteOpen(s),
    votedCount: Object.keys(s.vote.ballots).length,
    allIn: allVoted(s),
  };
};

/** Animation lancée par le MJ pour l'étape en cours (sinon null). */
export interface ActiveCue {
  kind: 'dawn.reveal' | 'arrive';
  seq: number;
}

// Chaque écran reçoit sa propre vue, calculée par le serveur à partir de l'état.
// Aucune vue (sauf MJ et spectateurs) ne contient le rôle d'un joueur vivant non révélé.

export interface PublicPlayer {
  id: PlayerId;
  pseudo: string;
  photoUrl: string | null;
  roomId: string | null;
  alive: boolean;
  connected: boolean;
  /** Présent seulement si le rôle est public (mort, Idiot gracié, fin de partie). null = caché (Servante). */
  revealedRole?: string | null;
  tag: string | null;
}

export interface PublicStep {
  key: string;
  label: string;
  phase: Phase;
  sub: 'act' | 'return';
  /** 'wolves' : les loups choisissent leur victime au salon. */
  scene?: 'wolves';
}

export interface Announcement {
  seq: number;
  type: string;
  payload: Record<string, unknown>;
  at: number;
}

const PUBLIC_ANNOUNCEMENTS = new Set([
  'dawn',
  'death',
  'bear.growl',
  'idiot.pardoned',
  'maid.took',
  'vote.result',
  'vote.tie',
  'vote.restricted',
  'village.powersLost',
  'revive',
  'game.over',
]);

/** Aube retenue : le MJ n'a pas encore lancé l'annonce des morts de la nuit. */
export const isDawnHeld = (s: GameState) => s.status === 'running' && s.step?.defId === 'dawn' && s.flags.dawnHold;

/** Morts de l'aube en cours, cachés (vivants, rôle secret) tant que l'aube est retenue. */
const heldDead = (s: GameState): Set<PlayerId> =>
  isDawnHeld(s) ? new Set(s.deaths.filter((d) => d.day === s.dayNumber).map((d) => d.playerId)) : new Set();

const activeCue = (s: GameState): ActiveCue | null =>
  s.cue && s.step && s.cue.stepKey === s.step.key ? { kind: s.cue.kind, seq: s.cue.seq } : null;

function publicPlayers(s: GameState): PublicPlayer[] {
  const over = s.status === 'over';
  const held = heldDead(s);
  return allPlayers(s).map((p) => {
    if (held.has(p.id)) {
      return { id: p.id, pseudo: p.pseudo, photoUrl: p.photoUrl, roomId: p.roomId, alive: true, connected: p.connected, tag: null };
    }
    const pub: PublicPlayer = {
      id: p.id,
      pseudo: p.pseudo,
      photoUrl: p.photoUrl,
      roomId: p.roomId,
      alive: p.alive,
      connected: p.connected,
      tag: p.publicTag,
    };
    if (over) pub.revealedRole = p.roleId;
    else if (p.revealed) pub.revealedRole = p.revealedRole;
    return pub;
  });
}

/** Étapes dont le nom peut être public ; les autres s'affichent « night » pour ne rien trahir (Costaud…). */
const PUBLIC_STEP_IDS = new Set(['launch', 'dawn', 'vote', 'tie', 'reveal', 'return']);
const publicStep = (s: GameState): PublicStep | null => {
  if (!s.step) return null;
  const defId = s.step.defId;
  const step: PublicStep = { key: `${s.step.key.split(':')[0]}:${PUBLIC_STEP_IDS.has(defId) ? defId : 'night'}`, label: s.step.publicLabel, phase: s.step.phase, sub: s.step.sub };
  // Le tour des loups est déjà annoncé publiquement : la TV montre les joueurs au lieu du plan.
  if (defId === 'wolves.kill' && s.step.sub === 'act') step.scene = 'wolves';
  return step;
};

const announcements = (s: GameState, limit = 30): Announcement[] => {
  // Une mort annulée par le MJ (« Ressusciter ») n'est plus annoncée, et son rôle n'est plus montré.
  const held = isDawnHeld(s);
  const dawnSeq = held ? ([...s.log].reverse().find((e) => e.type === 'dawn')?.seq ?? Infinity) : Infinity;
  const revivedAt = new Map<string, number>();
  for (const e of s.log) if (e.type === 'revive') revivedAt.set(e.payload.playerId as string, e.seq);
  return s.log
    .filter((e) => e.visibility.to === 'all' && PUBLIC_ANNOUNCEMENTS.has(e.type))
    .filter((e) => !(e.type === 'death' && (revivedAt.get(e.payload.playerId as string) ?? -1) > e.seq))
    // Aube retenue : ni les morts, ni le grognement, ni la liste de l'annonce ne sont encore publics.
    .filter((e) => !(held && e.seq > dawnSeq && (e.type === 'death' || e.type === 'bear.growl')))
    .slice(-limit)
    .map(({ seq, type, payload, at }) =>
      held && type === 'dawn' && seq === dawnSeq ? { seq, type, payload: { ...payload, deaths: [], held: true }, at } : { seq, type, payload, at },
    );
};

const timer = (s: GameState) => ({ deadline: s.deadline, paused: s.pausedRemaining !== null, remaining: s.pausedRemaining });

// --- Vue joueur -------------------------------------------------------------

export interface TargetOption {
  id: string;
  kind: 'player' | 'room';
  label: string;
  /** Voyante : pseudo de l'occupant de la pièce. */
  occupant?: string;
}

export interface PlayerView {
  kind: 'player';
  status: GameState['status'];
  phase: Phase;
  dayNumber: number;
  nightNumber: number;
  step: PublicStep | null;
  timer: ReturnType<typeof timer>;
  me: {
    id: PlayerId;
    pseudo: string;
    alive: boolean;
    canVote: boolean;
    roomId: string | null;
    role: { id: string; name: string; description: string; team: string } | null;
    roleState: Record<string, unknown>;
    lover: { id: PlayerId; pseudo: string; photoUrl: string | null; roomId: string | null } | null;
    sisters: { id: PlayerId; pseudo: string; roomId: string | null }[];
  };
  /** Présent seulement si le joueur est acteur de l'étape en cours. */
  myStep: {
    key: string;
    label: string;
    input: 'mj' | 'player' | 'none';
    /** Consigne pour l'acteur (où aller, quoi faire). */
    instruction: string | null;
    /** L'acteur doit descendre au salon. */
    goToLobby: boolean;
    sub: 'act' | 'return';
    actionTypes: string[];
    targetCount: number | 'any';
    targets: Record<string, TargetOption[]>;
  } | null;
  vote: { round: 1 | 2; candidates: PlayerId[]; canVote: boolean; myBallot: PlayerId | null | undefined; secret: boolean; open: boolean; allIn: boolean } | null;
  voteHistory: VoteRecord[];
  players: PublicPlayer[];
  rooms: Room[];
  announcements: Announcement[];
  /** L'aube est retenue : le MJ n'a pas encore lancé l'annonce des morts. */
  dawnHeld: boolean;
  cue: ActiveCue | null;
  winner: Winner | null;
  /** Maître du jeu de la partie (prénom, photo). */
  master: GameMaster | null;
}

export function playerView(engine: Engine, s: GameState, id: PlayerId): PlayerView {
  const p = player(s, id);
  const role = p.roleId ? engine.registry.roles.get(p.roleId) : undefined;
  // Surprise de Cupidon : l'amoureux ne sait qui il aime qu'une fois qu'ils se sont retrouvés.
  const meeting = s.step?.defId === 'cupid.pair' || (s.step?.defId === 'cupid.meet' && s.step.sub === 'act');
  const lover = p.loverId && !meeting ? player(s, p.loverId) : null;
  const sisters =
    p.roleId && engine.registry.roles.get(p.roleId)?.exactCount
      ? allPlayers(s)
          .filter((q) => q.id !== id && q.roleId === p.roleId)
          .map((q) => ({ id: q.id, pseudo: q.pseudo, roomId: q.roomId }))
      : [];

  let myStep: PlayerView['myStep'] = null;
  const st = s.step;
  if (st && st.actors.includes(id) && st.defId !== 'vote') {
    const def = engine.stepDef(s)!;
    const types = st.input === 'player' ? engine.availableActionTypes(s, id) : [];
    const targets: Record<string, TargetOption[]> = {};
    for (const t of types) {
      targets[t] = engine.targetsFor(s, id, t).map((tid) => {
        if (def.targetKind === 'room') {
          const room = roomOf(s, tid);
          const opt: TargetOption = { id: tid, kind: 'room', label: room?.name ?? tid };
          if (['seer.visit', 'fox.sniff', 'guard.protect'].includes(def.id)) {
            const occ = occupiedRooms(s).find((r) => r.room.id === tid);
            if (occ) opt.occupant = occ.occupant.pseudo;
          }
          return opt;
        }
        return { id: tid, kind: 'player', label: player(s, tid).pseudo };
      });
    }
    myStep = {
      key: st.key,
      label: st.label,
      input: st.input,
      instruction: def.instruction?.(s, id, st.data) ?? null,
      goToLobby: Boolean(def.livingInLobby),
      sub: st.sub,
      actionTypes: types,
      targetCount: def.targetCount ?? 1,
      targets,
    };
  }

  const v = s.vote && s.step?.defId === 'vote' ? s.vote : null;
  return {
    kind: 'player',
    status: s.status,
    phase: s.phase,
    dayNumber: s.dayNumber,
    nightNumber: s.nightNumber,
    step: publicStep(s),
    timer: timer(s),
    me: {
      id,
      pseudo: p.pseudo,
      alive: p.alive || heldDead(s).has(id),
      canVote: p.canVote,
      roomId: p.roomId,
      role: role ? { id: role.id, name: role.name, description: role.description, team: role.team } : null,
      roleState: { ...p.roleState },
      lover: lover ? { id: lover.id, pseudo: lover.pseudo, photoUrl: lover.photoUrl, roomId: lover.roomId } : null,
      sisters,
    },
    myStep,
    vote: v
      ? { round: v.round, candidates: [...v.candidates], canVote: v.voters.includes(id) && p.alive, myBallot: v.ballots[id], secret: Boolean(s.config.secretVote), open: voteOpen(s), allIn: allVoted(s) }
      : null,
    voteHistory: voteHistory(s),
    players: publicPlayers(s),
    rooms: s.config.rooms,
    announcements: announcements(s),
    dawnHeld: isDawnHeld(s),
    cue: activeCue(s),
    winner: s.winner,
    master: s.config.master ?? null,
  };
}

// --- Plan public (TV) ---------------------------------------------------------

export interface PlanView {
  kind: 'plan';
  vote: LiveVote | null;
  voteHistory: VoteRecord[];
  status: GameState['status'];
  phase: Phase;
  dayNumber: number;
  nightNumber: number;
  step: PublicStep | null;
  timer: ReturnType<typeof timer>;
  rooms: Room[];
  players: PublicPlayer[];
  announcements: Announcement[];
  dawnHeld: boolean;
  cue: ActiveCue | null;
  winner: Winner | null;
  /** Maître du jeu de la partie (prénom, photo). */
  master: GameMaster | null;
}

export function planView(s: GameState): PlanView {
  return {
    kind: 'plan',
    vote: liveVote(s),
    voteHistory: voteHistory(s),
    status: s.status,
    phase: s.phase,
    dayNumber: s.dayNumber,
    nightNumber: s.nightNumber,
    step: publicStep(s),
    timer: timer(s),
    rooms: s.config.rooms,
    players: publicPlayers(s),
    announcements: announcements(s),
    dawnHeld: isDawnHeld(s),
    cue: activeCue(s),
    winner: s.winner,
    master: s.config.master ?? null,
  };
}

// --- Spectateurs (téléphones des morts, TV quand aucun vivant n'est au salon) ---

/** Joueur en miniature, pour l'écran du salon. */
export interface Face {
  id: PlayerId;
  pseudo: string;
  photoUrl: string | null;
}

/**
 * Ce que montre la TV quand des vivants descendent au salon (loups, Sorcière…) : uniquement ce que
 * ces acteurs ont le droit de voir. Livré au seul écran ouvert avec le jeton du MJ.
 */
export interface SalonInfo {
  stepKey: string;
  defId: string;
  label: string;
  actors: Face[];
  /** Mémoire propre au rôle de chaque acteur (potions déjà utilisées…). */
  actorStates: Record<PlayerId, Record<string, unknown>>;
  /** Cibles possibles par type d'action (étapes saisies par le MJ). */
  targets: Record<string, Face[]>;
  /** Choix déjà saisis par le MJ. */
  actions: { type: string; targetId: PlayerId | null }[];
  /** Victimes désignées cette nuit (visibles de la Sorcière). */
  victims: (Face & { final: boolean })[];
  /** Tous les joueurs, vivants et morts (grille de la TV pendant le choix des loups). */
  players: (Face & { alive: boolean })[];
  cue: ActiveCue | null;
}

export interface SpectatorView {
  kind: 'spectators';
  salon: SalonInfo | null;
  dawnHeld: boolean;
  cue: ActiveCue | null;
  /** La TV n'affiche cette vue que si `tvAllowed` ; sinon elle repasse au plan public. */
  tvAllowed: boolean;
  status: GameState['status'];
  phase: Phase;
  dayNumber: number;
  nightNumber: number;
  step: { key: string; label: string; publicLabel: string; phase: Phase; sub: 'act' | 'return'; actors: PlayerId[] } | null;
  timer: ReturnType<typeof timer>;
  rooms: Room[];
  players: (PublicPlayer & { roleId: string | null; loverId: PlayerId | null; locationId: string | null })[];
  pendingDeaths: GameState['pendingDeaths'];
  vote: GameState['vote'];
  /** Le vote tel que la TV a le droit de le montrer (rien de secret). */
  liveVote: LiveVote | null;
  voteHistory: VoteRecord[];
  announcements: Announcement[];
  chat: { seq: number; playerId: PlayerId; text: string; at: number }[];
  winner: Winner | null;
  /** Maître du jeu de la partie (prénom, photo). */
  master: GameMaster | null;
}

export function spectatorView(engine: Engine, s: GameState): SpectatorView {
  const def = engine.stepDef(s);
  const tvAllowed = s.status === 'running' && s.phase === 'night' && !!def && !def.livingInLobby;
  const face = (id: PlayerId): Face => ({ id, pseudo: player(s, id).pseudo, photoUrl: player(s, id).photoUrl });
  let salon: SalonInfo | null = null;
  if (s.status === 'running' && s.step && def?.livingInLobby && s.step.sub === 'act') {
    const types = s.step.input === 'mj' ? engine.availableActionTypes(s, 'mj') : [];
    salon = {
      stepKey: s.step.key,
      defId: s.step.defId,
      label: s.step.publicLabel,
      actors: s.step.actors.map(face),
      actorStates: Object.fromEntries(s.step.actors.map((a) => [a, { ...player(s, a).roleState }])),
      targets: Object.fromEntries(types.map((t) => [t, engine.targetsFor(s, 'mj', t).map(face)])),
      actions: s.step.actions.map((a) => ({ type: a.type, targetId: a.targetId ?? null })),
      victims: s.pendingDeaths.map((d) => ({ ...face(d.playerId), final: d.final })),
      players: s.players.map((id) => ({ ...face(id), alive: player(s, id).alive })),
      cue: activeCue(s),
    };
  }
  return {
    kind: 'spectators',
    salon,
    dawnHeld: isDawnHeld(s),
    cue: activeCue(s),
    tvAllowed,
    status: s.status,
    phase: s.phase,
    dayNumber: s.dayNumber,
    nightNumber: s.nightNumber,
    step: s.step
      ? { key: s.step.key, label: s.step.label, publicLabel: s.step.publicLabel, phase: s.step.phase, sub: s.step.sub, actors: [...s.step.actors] }
      : null,
    timer: timer(s),
    rooms: s.config.rooms,
    players: publicPlayers(s).map((pp) => {
      const p = player(s, pp.id);
      return { ...pp, roleId: p.roleId, loverId: p.loverId, locationId: s.locations[p.id] ?? p.roomId };
    }),
    pendingDeaths: s.pendingDeaths.map((d) => ({ ...d })),
    // Vote secret : même les spectateurs (morts) ne voient pas les bulletins avant la fin.
    vote: s.vote ? { ...structuredClone(s.vote), ballots: s.config.secretVote ? {} : { ...s.vote.ballots } } : null,
    liveVote: liveVote(s),
    voteHistory: voteHistory(s),
    announcements: announcements(s),
    chat: s.log
      .filter((e: GameEvent) => e.type === 'dead.chat')
      .slice(-100)
      .map((e) => ({ seq: e.seq, playerId: e.payload.playerId as string, text: e.payload.text as string, at: e.at })),
    winner: s.winner,
    master: s.config.master ?? null,
  };
}

// --- MJ ---------------------------------------------------------------------

export interface MjView {
  kind: 'mj';
  state: GameState;
  configErrors: string[];
  /** Carte des lieux : où est chacun, déplacement de la Voyante compris. */
  map: Record<PlayerId, string | null>;
  mjStep: { key: string; label: string; actionTypes: string[]; targets: Record<string, string[]> } | null;
  /** Animations que le MJ peut lancer maintenant. */
  stage: { canArrive: boolean; canReveal: boolean };
  /** Réglage de durée de l'étape en cours (pour mémoriser les retouches du MJ comme défaut). */
  durationKey: DurationKey | null;
}

export function mjView(engine: Engine, s: GameState): MjView {
  let mjStep: MjView['mjStep'] = null;
  if (s.step && s.step.input === 'mj') {
    const types = engine.availableActionTypes(s, 'mj');
    mjStep = {
      key: s.step.key,
      label: s.step.label,
      actionTypes: types,
      targets: Object.fromEntries(types.map((t) => [t, engine.targetsFor(s, 'mj', t)])),
    };
  }
  return {
    kind: 'mj',
    state: structuredClone(s),
    configErrors: s.status === 'lobby' ? engine.validateConfig(s) : [],
    map: Object.fromEntries(allPlayers(s).map((p) => [p.id, s.locations[p.id] ?? p.roomId])),
    mjStep,
    durationKey: engine.durationKey(s),
    stage: {
      canArrive: s.status === 'running' && !!s.step && s.step.sub === 'act' && !!engine.stepDef(s)?.livingInLobby,
      canReveal: isDawnHeld(s),
    },
  };
}
