import type { Engine } from './engine.js';
import { allPlayers, occupiedRooms, player, roomOf } from './helpers.js';
import type { GameEvent, GameState, Phase, PlayerId, Room, Winner } from './types.js';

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

function publicPlayers(s: GameState): PublicPlayer[] {
  const over = s.status === 'over';
  return allPlayers(s).map((p) => {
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

const publicStep = (s: GameState): PublicStep | null =>
  s.step ? { key: s.step.key, label: s.step.publicLabel, phase: s.step.phase, sub: s.step.sub } : null;

const announcements = (s: GameState, limit = 30): Announcement[] => {
  // Une mort annulée par le MJ (« Ressusciter ») n'est plus annoncée, et son rôle n'est plus montré.
  const revivedAt = new Map<string, number>();
  for (const e of s.log) if (e.type === 'revive') revivedAt.set(e.payload.playerId as string, e.seq);
  return s.log
    .filter((e) => e.visibility.to === 'all' && PUBLIC_ANNOUNCEMENTS.has(e.type))
    .filter((e) => !(e.type === 'death' && (revivedAt.get(e.payload.playerId as string) ?? -1) > e.seq))
    .slice(-limit)
    .map(({ seq, type, payload, at }) => ({ seq, type, payload, at }));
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
  vote: { round: 1 | 2; candidates: PlayerId[]; canVote: boolean; myBallot: PlayerId | null | undefined } | null;
  players: PublicPlayer[];
  rooms: Room[];
  announcements: Announcement[];
  winner: Winner | null;
}

export function playerView(engine: Engine, s: GameState, id: PlayerId): PlayerView {
  const p = player(s, id);
  const role = p.roleId ? engine.registry.roles.get(p.roleId) : undefined;
  const lover = p.loverId ? player(s, p.loverId) : null;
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
          if (def.id === 'seer.visit') {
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
      alive: p.alive,
      canVote: p.canVote,
      roomId: p.roomId,
      role: role ? { id: role.id, name: role.name, description: role.description, team: role.team } : null,
      roleState: { ...p.roleState },
      lover: lover ? { id: lover.id, pseudo: lover.pseudo, photoUrl: lover.photoUrl, roomId: lover.roomId } : null,
      sisters,
    },
    myStep,
    vote: v
      ? { round: v.round, candidates: [...v.candidates], canVote: v.voters.includes(id) && p.alive, myBallot: v.ballots[id] }
      : null,
    players: publicPlayers(s),
    rooms: s.config.rooms,
    announcements: announcements(s),
    winner: s.winner,
  };
}

// --- Plan public (TV) ---------------------------------------------------------

export interface PlanView {
  kind: 'plan';
  status: GameState['status'];
  phase: Phase;
  dayNumber: number;
  nightNumber: number;
  step: PublicStep | null;
  timer: ReturnType<typeof timer>;
  rooms: Room[];
  players: PublicPlayer[];
  announcements: Announcement[];
  winner: Winner | null;
}

export function planView(s: GameState): PlanView {
  return {
    kind: 'plan',
    status: s.status,
    phase: s.phase,
    dayNumber: s.dayNumber,
    nightNumber: s.nightNumber,
    step: publicStep(s),
    timer: timer(s),
    rooms: s.config.rooms,
    players: publicPlayers(s),
    announcements: announcements(s),
    winner: s.winner,
  };
}

// --- Spectateurs (téléphones des morts, TV quand aucun vivant n'est au salon) ---

export interface SpectatorView {
  kind: 'spectators';
  /** La TV n'affiche cette vue que si `tvAllowed` ; sinon elle repasse au plan public. */
  tvAllowed: boolean;
  status: GameState['status'];
  phase: Phase;
  dayNumber: number;
  nightNumber: number;
  step: { key: string; label: string; phase: Phase; sub: 'act' | 'return'; actors: PlayerId[] } | null;
  timer: ReturnType<typeof timer>;
  rooms: Room[];
  players: (PublicPlayer & { roleId: string | null; loverId: PlayerId | null; locationId: string | null })[];
  pendingDeaths: GameState['pendingDeaths'];
  vote: GameState['vote'];
  announcements: Announcement[];
  chat: { seq: number; playerId: PlayerId; text: string; at: number }[];
  winner: Winner | null;
}

export function spectatorView(engine: Engine, s: GameState): SpectatorView {
  const def = engine.stepDef(s);
  const tvAllowed = s.status === 'running' && s.phase === 'night' && !!def && !def.livingInLobby;
  return {
    kind: 'spectators',
    tvAllowed,
    status: s.status,
    phase: s.phase,
    dayNumber: s.dayNumber,
    nightNumber: s.nightNumber,
    step: s.step
      ? { key: s.step.key, label: s.step.label, phase: s.step.phase, sub: s.step.sub, actors: [...s.step.actors] }
      : null,
    timer: timer(s),
    rooms: s.config.rooms,
    players: publicPlayers(s).map((pp) => {
      const p = player(s, pp.id);
      return { ...pp, roleId: p.roleId, loverId: p.loverId, locationId: s.locations[p.id] ?? p.roomId };
    }),
    pendingDeaths: s.pendingDeaths.map((d) => ({ ...d })),
    vote: s.vote ? structuredClone(s.vote) : null,
    announcements: announcements(s),
    chat: s.log
      .filter((e: GameEvent) => e.type === 'dead.chat')
      .slice(-100)
      .map((e) => ({ seq: e.seq, playerId: e.payload.playerId as string, text: e.payload.text as string, at: e.at })),
    winner: s.winner,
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
  };
}
