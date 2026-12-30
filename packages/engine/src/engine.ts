import type { EngineCtx, RoleDefinition, StepDefinition } from './definitions.js';
import { ALL_VOTED_SECONDS, DEFAULT_DURATIONS, dawnRevealMs } from './durations.js';
import { alivePlayers, allPlayers, bedrooms, player, roomOf } from './helpers.js';

const roomName = (s: GameState, id: PlayerId) => roomOf(s, player(s, id).roomId ?? '')?.name ?? 'ta chambre';
import { createRegistry, type Registry } from './registry.js';
import { ALL_ROLES } from './roles/index.js';
import { nextRandom } from './rng.js';
import type {
  Action,
  AgendaItem,
  Command,
  DeathCause,
  DurationKey,
  EngineError,
  ErrorCode,
  GameConfig,
  GameEvent,
  GameState,
  Player,
  PlayerId,
  Result,
  StepInstance,
  Visibility,
  Winner,
} from './types.js';

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 20;
/** Nombre d'événements récents gardés dans l'état. */
export const LOG_WINDOW = 120;

class CommandError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}
function fail(code: ErrorCode, message: string): never {
  throw new CommandError(code, message);
}

type Data = Record<string, unknown>;

// ---------------------------------------------------------------------------
// Étapes système : lancement, aube, vote, égalité, révélation, retour.
// ---------------------------------------------------------------------------

function systemSteps(): StepDefinition[] {
  return [
    {
      id: 'launch',
      label: 'Chacun rejoint sa pièce',
      phase: 'launch',
      instruction: (s, actor) => `Rejoins ta pièce : ${roomName(s, actor)}. Garde le doigt appuyé sur l'écran pour relire ton rôle.`,
      actors: (s) => alivePlayers(s).map((p) => p.id),
      runsWithoutActors: true,
      act: 'launch',
      input: 'none',
    },
    {
      id: 'dawn',
      label: "L'aube : annonce des morts",
      phase: 'dawn',
      actors: () => [],
      runsWithoutActors: true,
      act: 'dawn',
      input: 'none',
      // La logique de l'aube est dans startStep (elle a besoin des fonctions internes).
    },
    {
      id: 'vote',
      label: 'Vote du village',
      phase: 'vote',
      actors: (s) => s.vote?.voters ?? [],
      runsWithoutActors: true,
      act: (s, d) => (d.round === 2 ? s.config.durations.revote : s.config.durations.vote),
      // Vote secret : le temps de débat ci-dessus, puis une courte fenêtre pour voter (la sous-étape « retour »).
      ret: (s) => (s.config.secretVote ? (s.config.durations.ballot ?? 20) : 0),
      input: 'player',
      actionTypes: [],
      endsWhen: 'deadline',
    },
    {
      id: 'tie',
      label: 'Égalité : le MJ relance un vote ou tranche',
      phase: 'tie',
      actors: () => [],
      runsWithoutActors: true,
      act: 'tieDecision',
      input: 'mj',
      actionTypes: [],
      endsWhen: 'deadline',
    },
    {
      id: 'reveal',
      label: 'Révélation du joueur éliminé',
      phase: 'reveal',
      actors: () => [],
      runsWithoutActors: true,
      act: 'reveal',
      input: 'player',
      targets: (_s, _a, _t, d) => [d.target as string],
      endsWhen: 'allTypes',
    },
    {
      id: 'return',
      label: 'Retour aux chambres',
      phase: 'return',
      instruction: (s, actor) => `Regagne ta pièce : ${roomName(s, actor)}.`,
      actors: (s) => alivePlayers(s).map((p) => p.id),
      runsWithoutActors: true,
      act: 'backToRooms',
      input: 'none',
    },
  ];
}

// ---------------------------------------------------------------------------
// Création de partie
// ---------------------------------------------------------------------------

export function createGame(opts: { id: string; code: string; config?: Partial<GameConfig> }): GameState {
  return {
    id: opts.id,
    code: opts.code,
    status: 'lobby',
    config: {
      rooms: opts.config?.rooms ?? [],
      roleCounts: opts.config?.roleCounts ?? {},
      durations: { ...DEFAULT_DURATIONS, ...(opts.config?.durations ?? {}) },
    },
    players: [],
    playersById: {},
    phase: 'lobby',
    step: null,
    agenda: [],
    deadline: null,
    pausedRemaining: null,
    dayNumber: 0,
    nightNumber: 0,
    winner: null,
    pendingDeaths: [],
    deaths: [],
    vote: null,
    voteLog: [],
    voteRestriction: null,
    locations: {},
    flags: { villagePowersLost: false, dawnHold: false },
    cue: null,
    rngState: 1,
    stepSeq: 0,
    eventSeq: 0,
    log: [],
  };
}

// ---------------------------------------------------------------------------
// Moteur
// ---------------------------------------------------------------------------

export interface Engine {
  registry: Registry;
  /** Applique une commande à l'heure `at` (ms). Fonction pure : l'état d'entrée n'est pas modifié. */
  reduce(state: GameState, cmd: Command, at: number): Result;
  /** Fait avancer les timers jusqu'à l'heure `now`. */
  tick(state: GameState, now: number): Result;
  validateConfig(state: GameState): string[];
  /** Cibles possibles d'un type d'action pour l'étape en cours (affichage). */
  targetsFor(state: GameState, actor: PlayerId | 'mj', type: string): string[];
  availableActionTypes(state: GameState, actor: PlayerId | 'mj'): string[];
  stepDef(state: GameState): StepDefinition | null;
  /** Réglage de durée de la sous-étape en cours. */
  durationKey(state: GameState): DurationKey | null;
}

export function createEngine(roles: RoleDefinition[] = ALL_ROLES): Engine {
  const registry = createRegistry(roles, systemSteps());

  const stepEntry = (defId: string) => {
    const e = registry.steps.get(defId);
    if (!e) throw new Error(`Étape inconnue : ${defId}`);
    return e;
  };
  const roleOfPlayer = (p: Player): RoleDefinition | undefined =>
    p.roleId ? registry.roles.get(p.roleId) : undefined;
  const teamOf = (p: Player) => roleOfPlayer(p)?.team ?? 'village';

  // --- Contexte des rôles -------------------------------------------------

  function makeCtx(s: GameState, at: number, out: GameEvent[]): EngineCtx {
    let insertAt = 0;
    const ctx: EngineCtx = {
      now: at,
      emit: (type, payload, visibility) => emit(s, at, out, type, payload, visibility),
      random: () => {
        const r = nextRandom(s.rngState);
        s.rngState = r.state;
        return r.value;
      },
      markForDeath(id, cause, opts) {
        const p = player(s, id);
        if (!p.alive) return;
        const existing = s.pendingDeaths.find((d) => d.playerId === id);
        if (existing) {
          if (opts?.final) existing.final = true;
          return;
        }
        let final = opts?.final ?? false;
        // Protections (Salvateur) : avant le hook de la victime, pour qu'un Ancien protégé garde son bouclier.
        if (!final) {
          for (const q of allPlayers(s)) {
            const protect = q.alive ? roleOfPlayer(q)?.hooks?.onAnyNightKill : undefined;
            if (protect?.(s, q.id, id, cause, ctx)) return;
          }
        }
        const hook = roleOfPlayer(p)?.hooks?.onNightKill;
        if (hook) {
          const r = hook(s, id, cause, ctx);
          if (r === 'cancel') return;
          if (r === 'final') final = true;
        }
        s.pendingDeaths.push({ playerId: id, cause, final });
        ctx.emit('night.marked', { playerId: id, cause, final }, { to: 'mj' });
      },
      save(id) {
        const i = s.pendingDeaths.findIndex((d) => d.playerId === id && !d.final);
        if (i < 0) return false;
        s.pendingDeaths.splice(i, 1);
        ctx.emit('night.saved', { playerId: id }, { to: 'mj' });
        return true;
      },
      killNow: (id, cause, opts) => kill(s, id, cause, ctx, opts?.hideRole ?? false),
      reveal(id) {
        const p = player(s, id);
        p.revealed = true;
        p.revealedRole = p.roleId;
      },
      setLocation(id, roomId) {
        if (player(s, id).roomId === roomId) delete s.locations[id];
        else s.locations[id] = roomId;
        ctx.emit('map.move', { playerId: id, roomId }, { to: 'mj' });
      },
      setRoleState(id, patch) {
        const p = player(s, id);
        p.roleState = { ...p.roleState, ...patch };
      },
      changeRole(id, roleId) {
        const p = player(s, id);
        p.roleId = roleId;
        p.roleState = {};
        ctx.emit('role.changed', { playerId: id, roleId }, { to: 'players', ids: [id] });
      },
      setLovers(a, b) {
        if (a === b) return;
        player(s, a).loverId = b;
        player(s, b).loverId = a;
        // Seul le MJ l'apprend tout de suite : les amoureux découvrent qui ils aiment en se retrouvant.
        ctx.emit('lovers', { a, b }, { to: 'mj' });
      },
      setCanVote(id, canVote) {
        player(s, id).canVote = canVote;
      },
      setPublicTag(id, tag) {
        player(s, id).publicTag = tag;
      },
      restrictNextVote(voters) {
        s.voteRestriction = { day: s.dayNumber + 1, voters: [...voters] };
        ctx.emit('vote.restricted', { day: s.dayNumber + 1, voters }, { to: 'all' });
      },
      loseVillagePowers() {
        s.flags.villagePowersLost = true;
        ctx.emit('village.powersLost', {}, { to: 'all' });
      },
      declareWinner: (w) => gameOver(s, at, out, w),
      pushStep(item, where = 'next') {
        if (where === 'end') s.agenda.push(item);
        else s.agenda.splice(insertAt++, 0, item);
      },
    };
    return ctx;
  }

  function emit(
    s: GameState,
    at: number,
    out: GameEvent[],
    type: string,
    payload: Record<string, unknown>,
    visibility: Visibility,
  ) {
    const ev: GameEvent = { seq: ++s.eventSeq, type, payload, at, visibility };
    // L'état ne garde que les derniers événements (annonces, discussion des morts) ;
    // le journal complet est renvoyé dans `events` et enregistré par le serveur en SQLite.
    s.log.push(ev);
    if (s.log.length > LOG_WINDOW) s.log.splice(0, s.log.length - LOG_WINDOW);
    out.push(ev);
  }

  // --- Morts et victoire --------------------------------------------------

  function kill(s: GameState, id: PlayerId, cause: DeathCause, ctx: EngineCtx, hideRole = false) {
    const p = player(s, id);
    if (!p.alive) return;
    p.alive = false;
    p.revealed = true;
    p.revealedRole = hideRole ? null : p.roleId;
    s.pendingDeaths = s.pendingDeaths.filter((d) => d.playerId !== id);
    delete s.locations[id];
    s.deaths.push({ playerId: id, cause, day: s.dayNumber, night: s.nightNumber, revealedRole: p.revealedRole });
    ctx.emit('death', { playerId: id, role: p.revealedRole }, { to: 'all' });
    ctx.emit('death.cause', { playerId: id, cause }, { to: 'mj' });
    // Le joueur est retiré des acteurs de l'étape en cours (sauf étapes de réaction, faites pour les morts).
    if (s.step && s.step.phase !== 'reaction' && s.step.defId !== 'reveal') {
      s.step.actors = s.step.actors.filter((a) => a !== id);
    }
    const role = roleOfPlayer(p);
    role?.hooks?.onDeath?.(s, id, cause, ctx);
    if (p.loverId) {
      const lover = player(s, p.loverId);
      if (lover.alive) kill(s, lover.id, 'love', ctx);
    }
  }

  /** Conditions de victoire, vérifiées après chaque mort. */
  function computeWinner(s: GameState): Winner | null {
    const alive = alivePlayers(s);
    if (alive.length === 0) return 'none';
    const wolves = alive.filter((p) => teamOf(p) === 'wolves');
    if (alive.length === 2) {
      const [a, b] = alive as [Player, Player];
      if (a.loverId === b.id && teamOf(a) !== teamOf(b)) return 'lovers';
    }
    if (wolves.length === 0) return 'village';
    if (wolves.length >= alive.length - wolves.length) return 'wolves';
    return null;
  }

  function gameOver(s: GameState, at: number, out: GameEvent[], winner: Winner) {
    if (s.status === 'over') return;
    s.status = 'over';
    s.phase = 'over';
    s.winner = winner;
    s.step = null;
    s.agenda = [];
    s.deadline = null;
    s.pausedRemaining = null;
    emit(s, at, out, 'game.over', {
      winner,
      roles: Object.fromEntries(allPlayers(s).map((p) => [p.id, p.roleId])),
    }, { to: 'all' });
  }

  // --- Étapes --------------------------------------------------------------

  /** Réglage de durée qui pilote la sous-étape en cours (le MJ s'en sert pour mémoriser ses retouches). */
  function durationKeyOf(s: GameState): DurationKey | null {
    const st = s.step;
    if (!st) return null;
    const def = stepEntry(st.defId).def;
    if (st.sub === 'return') return typeof def.ret === 'function' ? (st.defId === 'vote' ? 'ballot' : null) : (def.ret ?? null);
    if (typeof def.act === 'string') return def.act;
    return st.defId === 'vote' ? (st.data.round === 2 ? 'revote' : 'vote') : null;
  }

  function durationOf(s: GameState, def: StepDefinition, data: Data) {
    const act = typeof def.act === 'function' ? def.act(s, data) : s.config.durations[def.act];
    const ret = typeof def.ret === 'function' ? def.ret(s, data) : def.ret ? s.config.durations[def.ret] : 0;
    return { act: Math.max(0, act), ret: Math.max(0, ret) };
  }

  function nightAgenda(s: GameState): AgendaItem[] {
    const present = new Set(alivePlayers(s).map((p) => p.roleId!));
    return [...present]
      .map((id) => registry.role(id))
      .filter((r) => r.nightOrder !== undefined)
      .filter((r) => !(r.firstNightOnly && s.nightNumber > 1))
      .filter((r) => !(s.flags.villagePowersLost && r.team === 'village'))
      .sort((a, b) => a.nightOrder! - b.nightOrder! || a.id.localeCompare(b.id))
      .flatMap((r) => (r.steps ?? []).map((st) => ({ defId: st.id })));
  }

  function startNight(s: GameState, at: number, out: GameEvent[]) {
    s.nightNumber += 1;
    s.phase = 'night';
    s.pendingDeaths = [];
    s.locations = {};
    s.agenda = nightAgenda(s);
    emit(s, at, out, 'phase', { phase: 'night', night: s.nightNumber }, { to: 'all' });
  }

  function startDawn(s: GameState, ctx: EngineCtx) {
    s.dayNumber += 1;
    s.flags.dawnHold = true;
    s.cue = null;
    const deaths = s.pendingDeaths.slice();
    s.pendingDeaths = [];
    s.locations = {};
    // Annonce d'abord l'aube, puis chaque mort (et ses conséquences : amoureux, Chasseur…).
    ctx.emit('dawn', { day: s.dayNumber, deaths: deaths.map((d) => d.playerId) }, { to: 'all' });
    for (const d of deaths) kill(s, d.playerId, d.cause, ctx);
    if (s.status === 'over') return;
    for (const p of alivePlayers(s)) roleOfPlayer(p)?.hooks?.onDawn?.(s, p.id, ctx);
  }

  function startVote(s: GameState, data: Data) {
    const round = (data.round as 1 | 2) ?? 1;
    const alive = alivePlayers(s);
    let voters = alive.filter((p) => p.canVote).map((p) => p.id);
    if (s.voteRestriction && s.voteRestriction.day === s.dayNumber) {
      const allowed = new Set(s.voteRestriction.voters);
      voters = voters.filter((v) => allowed.has(v));
    }
    const candidates = round === 2 ? (data.candidates as PlayerId[]) : alive.map((p) => p.id);
    s.vote = { day: s.dayNumber, round, candidates, voters, ballots: {} };
  }

  /** Démarre l'élément d'agenda. Retourne false si l'étape est sautée (aucun acteur). */
  function startStep(s: GameState, item: AgendaItem, at: number, out: GameEvent[]): boolean {
    const { def, roleId } = stepEntry(item.defId);
    const data: Data = { ...(item.data ?? {}) };
    const ctx = makeCtx(s, at, out);

    if (def.id === 'vote') startVote(s, data);
    const actors = def.actors(s, data);
    if (actors.length === 0 && !def.runsWithoutActors) return false;

    const { act, ret } = durationOf(s, def, data);
    const inst: StepInstance = {
      key: `${++s.stepSeq}:${def.id}`,
      defId: def.id,
      roleId,
      phase: def.phase,
      label: def.label,
      publicLabel: def.publicLabel ?? def.label,
      actors,
      input: def.input,
      sub: 'act',
      actDuration: act,
      returnDuration: ret,
      done: [],
      actions: [],
      data,
    };
    s.step = inst;
    s.deadline = at + act * 1000;

    if (def.id === 'reveal') {
      // Fenêtre de la Servante : acteurs = joueurs vivants dont le rôle a une fenêtre de révélation.
      inst.actors = s.flags.villagePowersLost
        ? []
        : alivePlayers(s)
            .filter((p) => p.id !== data.target && roleOfPlayer(p)?.revealWindow)
            .map((p) => p.id);
    }

    emit(s, at, out, 'step.start', { key: inst.key, label: inst.publicLabel, phase: inst.phase }, { to: 'all' });
    emit(s, at, out, 'step.detail', { key: inst.key, label: inst.label, actors: inst.actors, data }, { to: 'mj' });
    emit(s, at, out, 'timer', { key: inst.key, deadline: s.deadline, paused: false }, { to: 'all' });
    if (inst.actors.length > 0 && def.phase !== 'launch' && def.phase !== 'return' && def.id !== 'vote') {
      emit(s, at, out, 'wake', { key: inst.key, label: inst.label }, { to: 'players', ids: inst.actors });
    }

    if (def.id === 'dawn') startDawn(s, ctx);
    def.onStart?.(s, ctx, data);
    return true;
  }

  /** Fin de la sous-étape en cours (deadline atteinte, choix validé, ou MJ qui passe). */
  function endSub(s: GameState, at: number, out: GameEvent[]) {
    const st = s.step;
    if (!st) return;
    if (st.sub === 'act' && st.returnDuration > 0) {
      st.sub = 'return';
      s.deadline = at + st.returnDuration * 1000;
      emit(s, at, out, 'timer', { key: st.key, deadline: s.deadline, paused: false, sub: 'return' }, { to: 'all' });
      if (st.defId === 'vote') emit(s, at, out, 'ballot.open', { key: st.key, seconds: st.returnDuration }, { to: 'all' });
      return;
    }
    finishStep(s, at, out);
  }

  function finishStep(s: GameState, at: number, out: GameEvent[]) {
    const st = s.step;
    if (!st) return;
    const { def } = stepEntry(st.defId);
    const ctx = makeCtx(s, at, out);
    s.step = null;
    s.deadline = null;
    emit(s, at, out, 'step.end', { key: st.key }, { to: 'all' });
    // Étapes système à fin particulière
    if (st.defId === 'vote') endVote(s, ctx);
    else if (st.defId === 'tie') endTieWithoutDecision(s, st, ctx);
    else if (st.defId === 'reveal') endReveal(s, st, ctx);
    def.onEnd?.(s, ctx, st.data);
  }

  // --- Vote ----------------------------------------------------------------

  function endVote(s: GameState, ctx: EngineCtx) {
    const v = s.vote!;
    const counts = new Map<PlayerId, number>();
    for (const [voter, target] of Object.entries(v.ballots)) {
      const vp = s.playersById[voter];
      if (!vp?.alive || !vp.canVote || target === null) continue;
      if (!player(s, target).alive) continue;
      counts.set(target, (counts.get(target) ?? 0) + 1);
    }
    const tally = Object.fromEntries(counts);
    (s.voteLog ??= []).push({ day: v.day, round: v.round, ballots: { ...v.ballots }, counts: tally });
    ctx.emit('vote.tally', { day: v.day, round: v.round, ballots: v.ballots, counts: tally }, { to: 'all' });
    if (counts.size === 0) {
      ctx.emit('vote.result', { eliminated: null }, { to: 'all' });
      return;
    }
    const max = Math.max(...counts.values());
    const tied = [...counts.entries()].filter(([, c]) => c === max).map(([id]) => id);
    if (tied.length === 1) {
      eliminateByVote(s, tied[0]!, ctx);
      return;
    }
    // Égalité : un rôle peut s'en charger (Bouc émissaire), sinon le MJ décide.
    for (const p of alivePlayers(s)) {
      const hook = roleOfPlayer(p)?.hooks?.onVoteTie;
      if (hook && !s.flags.villagePowersLost && hook(s, p.id, tied, ctx)) {
        ctx.emit('vote.tie', { tied, handledBy: p.roleId }, { to: 'all' });
        return;
      }
    }
    ctx.emit('vote.tie', { tied, round: v.round }, { to: 'all' });
    ctx.pushStep({ defId: 'tie', data: { tied, final: v.round === 2 } }, 'next');
  }

  function endTieWithoutDecision(s: GameState, st: StepInstance, ctx: EngineCtx) {
    if (st.data.decided) return;
    // Sans décision du MJ : au premier tour on relance le vote, au second personne n'est éliminé.
    if (!st.data.final) ctx.pushStep({ defId: 'vote', data: { round: 2, candidates: st.data.tied } }, 'next');
    else ctx.emit('vote.result', { eliminated: null }, { to: 'all' });
  }

  function eliminateByVote(s: GameState, id: PlayerId, ctx: EngineCtx) {
    const p = player(s, id);
    const hook = roleOfPlayer(p)?.hooks?.onVoteElimination;
    if (hook && !hook(s, id, ctx)) {
      ctx.emit('vote.result', { eliminated: null, spared: id }, { to: 'all' });
      return;
    }
    ctx.emit('vote.result', { eliminated: id }, { to: 'all' });
    ctx.pushStep({ defId: 'reveal', data: { target: id } }, 'next');
  }

  function endReveal(s: GameState, st: StepInstance, ctx: EngineCtx) {
    kill(s, st.data.target as string, 'vote', ctx, Boolean(st.data.hideRole));
  }

  // --- Boucle de temps -----------------------------------------------------

  function nextIsReaction(s: GameState): boolean {
    const next = s.agenda[0];
    return next !== undefined && stepEntry(next.defId).def.phase === 'reaction';
  }

  function startNext(s: GameState, at: number, out: GameEvent[]) {
    for (let guard = 0; guard < 500; guard++) {
      if (s.status !== 'running') return;
      if (!nextIsReaction(s)) {
        const w = computeWinner(s);
        if (w) return gameOver(s, at, out, w);
      }
      const item = s.agenda.shift();
      if (!item) {
        switch (s.phase) {
          case 'launch':
          case 'return':
            startNight(s, at, out);
            break;
          case 'night':
            s.phase = 'dawn';
            s.agenda = [{ defId: 'dawn' }];
            break;
          case 'dawn':
            s.phase = 'vote';
            s.agenda = [{ defId: 'vote', data: { round: 1 } }];
            break;
          default:
            s.phase = 'return';
            s.vote = null;
            s.agenda = [{ defId: 'return' }];
        }
        continue;
      }
      if (startStep(s, item, at, out)) return;
    }
    throw new Error('Boucle infinie dans la génération des étapes');
  }

  /** Fait avancer la partie : enchaîne les étapes dont la deadline est passée. */
  function run(s: GameState, now: number, out: GameEvent[]) {
    // `cursor` = heure à laquelle la dernière sous-étape s'est terminée : les étapes
    // suivantes démarrent à cette heure absolue, même si le serveur rattrape du retard.
    let cursor = now;
    for (let guard = 0; guard < 10_000; guard++) {
      if (s.status !== 'running' || s.pausedRemaining !== null) return;
      if (!s.step) {
        startNext(s, cursor, out);
        if (!s.step) return;
        continue;
      }
      if (s.deadline !== null && now >= s.deadline) {
        cursor = s.deadline;
        endSub(s, cursor, out);
        continue;
      }
      return;
    }
    throw new Error('Boucle infinie dans run()');
  }

  // --- Actions -------------------------------------------------------------

  function targetsFor(s: GameState, actor: PlayerId | 'mj', type: string): string[] {
    if (!s.step) return [];
    const { def } = stepEntry(s.step.defId);
    if (def.id === 'reveal') return [s.step.data.target as string];
    return def.targets ? def.targets(s, actor, type, s.step.data) : [];
  }

  function actionTypesOf(s: GameState): string[] {
    if (!s.step) return [];
    const { def } = stepEntry(s.step.defId);
    if (def.id === 'reveal') {
      const a = s.step.actors[0];
      const w = a ? roleOfPlayer(player(s, a))?.revealWindow : undefined;
      return w ? [w.actionType] : [];
    }
    return def.actionTypes ?? (def.input === 'none' ? [] : ['choose']);
  }

  function availableActionTypes(s: GameState, actor: PlayerId | 'mj'): string[] {
    if (!s.step || s.step.sub !== 'act') return [];
    return actionTypesOf(s).filter((t) => !s.step!.done.includes(t) && targetsFor(s, actor, t).length > 0);
  }

  function applyAction(
    s: GameState,
    actor: PlayerId | 'mj',
    type: string,
    targetId: string | undefined,
    targetIds: string[] | undefined,
    at: number,
    out: GameEvent[],
  ) {
    const st = s.step!;
    const { def } = stepEntry(st.defId);
    const ctx = makeCtx(s, at, out);
    if (type === 'done' || type === 'pass') {
      emit(s, at, out, 'step.validated', { key: st.key, by: actor }, { to: 'mj' });
      endSub(s, at, out);
      return;
    }
    if (!actionTypesOf(s).includes(type)) fail('INVALID_ACTION', `Action inconnue pour cette étape : ${type}`);
    if (st.done.includes(type)) fail('ALREADY_DONE', 'Action déjà utilisée pendant cette étape');
    const valid = new Set(targetsFor(s, actor, type));
    const count = def.targetCount ?? 1;
    if (count === 1) {
      if (!targetId || !valid.has(targetId)) fail('INVALID_TARGET', 'Cible invalide');
    } else {
      const ids = targetIds ?? [];
      if (new Set(ids).size !== ids.length) fail('INVALID_TARGET', 'Cibles en double');
      if (count !== 'any' && ids.length !== count) fail('INVALID_TARGET', `Il faut ${count} cibles`);
      if (!ids.every((i) => valid.has(i))) fail('INVALID_TARGET', 'Cible invalide');
    }
    const action: Action = { stepKey: st.key, actorId: actor, type, at };
    if (targetId !== undefined) action.targetId = targetId;
    if (targetIds !== undefined) action.targetIds = [...targetIds];
    st.actions.push(action);
    st.done.push(type);
    emit(s, at, out, 'action', { ...action }, { to: 'mj' });

    if (st.defId === 'reveal') {
      const w = roleOfPlayer(player(s, actor as string))?.revealWindow;
      if (w) st.data.hideRole = w.apply(s, actor as string, targetId!, ctx).hideRole;
    } else {
      def.resolve?.(s, action, ctx, st.data);
    }
    if (s.status !== 'running' || s.step !== st) return;
    const endsWhen = def.endsWhen ?? 'allTypes';
    if (endsWhen === 'allTypes' && availableActionTypes(s, actor).length === 0) endSub(s, at, out);
  }

  // --- Configuration -------------------------------------------------------

  function validateConfig(s: GameState): string[] {
    const errors: string[] = [];
    const n = s.players.length;
    const c = s.config;
    if (n < MIN_PLAYERS || n > MAX_PLAYERS) errors.push(`Il faut entre ${MIN_PLAYERS} et ${MAX_PLAYERS} joueurs (actuellement ${n}).`);
    const lobbies = c.rooms.filter((r) => r.isLobby);
    if (lobbies.length !== 1) errors.push('Il faut exactement un lieu de réunion.');
    const rooms = c.rooms.filter((r) => !r.isLobby);
    if (rooms.length < n) errors.push(`Il faut au moins une chambre par joueur (${rooms.length} chambres pour ${n} joueurs).`);
    if (new Set(c.rooms.map((r) => r.id)).size !== c.rooms.length) errors.push('Deux pièces ont le même identifiant.');
    if (new Set(rooms.map((r) => r.number)).size !== rooms.length) errors.push('Deux chambres ont le même numéro.');
    let total = 0;
    for (const [id, count] of Object.entries(c.roleCounts)) {
      if (!Number.isInteger(count) || count < 0) errors.push(`Nombre invalide pour ${id}.`);
      const role = registry.roles.get(id);
      if (!role) {
        errors.push(`Rôle inconnu : ${id}.`);
        continue;
      }
      if (role.exactCount && count > 0 && count !== role.exactCount)
        errors.push(`${role.name} : il en faut exactement ${role.exactCount}.`);
      total += count;
    }
    if (total !== n) errors.push(`La composition compte ${total} rôles pour ${n} joueurs.`);
    const wolves = Object.entries(c.roleCounts)
      .filter(([id]) => registry.roles.get(id)?.team === 'wolves')
      .reduce((a, [, k]) => a + k, 0);
    if (wolves < 1) errors.push('Il faut au moins un loup-garou.');
    if (wolves >= n - wolves && n > 0) errors.push('Trop de loups : ils doivent être moins nombreux que les autres joueurs.');
    for (const [k, v] of Object.entries(c.durations)) {
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) errors.push(`Durée invalide : ${k}.`);
    }
    return errors;
  }

  // --- Commandes -------------------------------------------------------------

  function requireRunning(s: GameState) {
    if (s.status !== 'running') fail('NOT_RUNNING', "La partie n'est pas en cours");
  }
  function requireLobby(s: GameState) {
    if (s.status !== 'lobby') fail('NOT_IN_LOBBY', 'Possible uniquement au lobby');
  }
  function requireStep(s: GameState): StepInstance {
    requireRunning(s);
    if (!s.step) fail('NO_STEP', 'Aucune étape en cours');
    if (s.pausedRemaining !== null) fail('PAUSED', 'La partie est en pause');
    return s.step!;
  }
  const getPlayer = (s: GameState, id: PlayerId) => s.playersById[id] ?? fail('UNKNOWN_PLAYER', 'Joueur inconnu');

  function apply(s: GameState, cmd: Command, at: number, out: GameEvent[]) {
    switch (cmd.type) {
      case 'player.join': {
        requireLobby(s);
        const pseudo = cmd.pseudo.trim();
        if (!pseudo || pseudo.length > 20) fail('INVALID_ACTION', 'Pseudo de 1 à 20 caractères');
        if (s.playersById[cmd.playerId]) fail('PLAYER_EXISTS', 'Joueur déjà inscrit');
        if (s.players.length >= MAX_PLAYERS) fail('GAME_FULL', 'La partie est complète');
        if (allPlayers(s).some((p) => p.pseudo.toLowerCase() === pseudo.toLowerCase()))
          fail('PSEUDO_TAKEN', 'Ce pseudo est déjà pris');
        s.players.push(cmd.playerId);
        s.playersById[cmd.playerId] = {
          id: cmd.playerId,
          pseudo,
          photoUrl: cmd.photoUrl ?? null,
          roomId: null,
          roleId: null,
          alive: true,
          connected: true,
          canVote: true,
          revealed: false,
          revealedRole: null,
          loverId: null,
          publicTag: null,
          roleState: {},
          ...(cmd.bot ? { bot: true } : {}),
        };
        emit(s, at, out, 'player.joined', { playerId: cmd.playerId, pseudo }, { to: 'all' });
        return;
      }
      case 'player.leave':
      case 'mj.kick': {
        requireLobby(s);
        getPlayer(s, cmd.playerId);
        s.players = s.players.filter((p) => p !== cmd.playerId);
        delete s.playersById[cmd.playerId];
        emit(s, at, out, 'player.left', { playerId: cmd.playerId }, { to: 'all' });
        return;
      }
      case 'player.connection': {
        getPlayer(s, cmd.playerId).connected = cmd.connected;
        emit(s, at, out, 'player.connection', { playerId: cmd.playerId, connected: cmd.connected }, { to: 'mj' });
        return;
      }
      case 'mj.config': {
        requireLobby(s);
        const c = cmd.config;
        if (c.rooms) s.config.rooms = c.rooms.map((r) => ({ ...r }));
        if (c.roleCounts) s.config.roleCounts = { ...c.roleCounts };
        if (c.durations) s.config.durations = { ...s.config.durations, ...c.durations };
        if (c.secretVote !== undefined) s.config.secretVote = Boolean(c.secretVote);
        emit(s, at, out, 'config', { config: s.config }, { to: 'all' });
        return;
      }
      case 'mj.master': {
        const m = cmd.master;
        if (m && !String(m.name ?? '').trim()) fail('BAD_MASTER', 'Prénom du maître du jeu manquant');
        s.config.master = m
          ? { name: String(m.name).trim().slice(0, 40), photoUrl: typeof m.photoUrl === 'string' && m.photoUrl.startsWith('/api/') ? m.photoUrl : null, accountId: m.accountId ?? null }
          : null;
        emit(s, at, out, 'master', { master: s.config.master }, { to: 'all' });
        return;
      }
      case 'mj.start': {
        requireLobby(s);
        const errors = validateConfig(s);
        if (errors.length) fail('INVALID_CONFIG', errors.join(' '));
        s.rngState = cmd.seed | 0;
        const ctx = makeCtx(s, at, out);
        const shuffle = <T>(arr: T[]): T[] => {
          const a = arr.slice();
          for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(ctx.random() * (i + 1));
            [a[i], a[j]] = [a[j]!, a[i]!];
          }
          return a;
        };
        const roles = shuffle(Object.entries(s.config.roleCounts).flatMap(([id, n]) => Array<string>(n).fill(id)));
        const rooms = shuffle(bedrooms(s)).slice(0, s.players.length);
        s.players.forEach((id, i) => {
          const p = player(s, id);
          p.roleId = roles[i]!;
          p.roomId = rooms[i]!.id;
          emit(s, at, out, 'role.assigned', { roleId: p.roleId, roomId: p.roomId }, { to: 'players', ids: [id] });
        });
        s.status = 'running';
        s.phase = 'launch';
        s.agenda = [{ defId: 'launch' }];
        emit(s, at, out, 'game.started', {}, { to: 'all' });
        return;
      }
      case 'player.action': {
        const st = requireStep(s);
        if (st.input !== 'player' || st.defId === 'vote') fail('WRONG_INPUT', "Cette étape n'attend pas de choix du joueur");
        if (st.sub !== 'act') fail('INVALID_ACTION', "Le temps d'agir est écoulé");
        if (!st.actors.includes(cmd.playerId)) fail('NOT_ACTOR', "Tu n'es pas concerné par cette étape");
        applyAction(s, cmd.playerId, cmd.actionType, cmd.targetId, cmd.targetIds, at, out);
        return;
      }
      case 'mj.action': {
        const st = requireStep(s);
        if (st.input !== 'mj' || st.defId === 'tie') fail('WRONG_INPUT', "Cette étape n'attend pas de saisie du MJ");
        if (st.sub !== 'act') fail('INVALID_ACTION', "Le temps d'agir est écoulé");
        applyAction(s, 'mj', cmd.actionType, cmd.targetId, cmd.targetIds, at, out);
        return;
      }
      case 'player.vote': {
        requireRunning(s);
        const st = s.step;
        if (s.pausedRemaining !== null && st?.defId === 'vote') fail('PAUSED', 'La partie est en pause');
        if (!st || st.defId !== 'vote' || s.deadline === null || at >= s.deadline) fail('VOTE_CLOSED', 'Le vote est clos');
        if (st.sub !== (st.returnDuration > 0 ? 'return' : 'act'))
          fail('VOTE_CLOSED', st.sub === 'act' ? 'Le vote secret ouvre à la fin du débat' : 'Le vote est clos');
        const v = s.vote!;
        const voter = getPlayer(s, cmd.playerId);
        if (!voter.alive || !voter.canVote || !v.voters.includes(voter.id)) fail('CANNOT_VOTE', 'Tu ne peux pas voter');
        if (cmd.targetId !== null && (!v.candidates.includes(cmd.targetId) || !player(s, cmd.targetId).alive))
          fail('INVALID_TARGET', 'Ce joueur ne fait pas partie des candidats');
        v.ballots[voter.id] = cmd.targetId; // le dernier vote remplace le précédent
        emit(s, at, out, 'vote.cast', { voterId: voter.id, targetId: cmd.targetId }, { to: 'mj' });
        // Tout le monde a voté : le timer fond à 15 s (à main levée) ou se termine (vote secret).
        const allIn = v.voters.every((id) => !player(s, id).alive || v.ballots[id] !== undefined);
        const cap = at + (st.sub === 'return' ? 0 : ALL_VOTED_SECONDS * 1000);
        if (allIn && s.deadline > cap) {
          s.deadline = cap;
          emit(s, at, out, 'vote.allIn', { key: st.key }, { to: 'all' });
          emit(s, at, out, 'timer', { key: st.key, deadline: s.deadline, paused: false }, { to: 'all' });
        }
        return;
      }
      case 'mj.tieBreak': {
        const st = requireStep(s);
        if (st.defId !== 'tie') fail('NO_TIE', "Pas d'égalité à trancher");
        const ctx = makeCtx(s, at, out);
        if (cmd.mode === 'revote') {
          if (st.data.final) fail('INVALID_ACTION', 'Second tour déjà joué : le MJ doit trancher');
          st.data.decided = true;
          ctx.pushStep({ defId: 'vote', data: { round: 2, candidates: st.data.tied } }, 'next');
        } else {
          if (!(st.data.tied as string[]).includes(cmd.playerId)) fail('INVALID_TARGET', 'Le joueur doit faire partie des ex aequo');
          st.data.decided = true;
          eliminateByVote(s, cmd.playerId, ctx);
        }
        finishStep(s, at, out);
        return;
      }
      case 'mj.control': {
        requireRunning(s);
        const traceControl = () =>
          emit(s, at, out, 'mj.control', { op: cmd.op, seconds: cmd.op === 'addTime' ? cmd.seconds : undefined, key: s.step?.key }, { to: 'mj' });
        if (cmd.op === 'pause') {
          if (s.pausedRemaining !== null) fail('PAUSED', 'Déjà en pause');
          traceControl();
          s.pausedRemaining = Math.max(0, (s.deadline ?? at) - at);
          s.deadline = null;
          emit(s, at, out, 'timer', { key: s.step?.key, deadline: null, paused: true, remaining: s.pausedRemaining }, { to: 'all' });
        } else if (cmd.op === 'resume') {
          if (s.pausedRemaining === null) fail('NOT_PAUSED', "La partie n'est pas en pause");
          traceControl();
          s.deadline = at + s.pausedRemaining;
          s.pausedRemaining = null;
          emit(s, at, out, 'timer', { key: s.step?.key, deadline: s.deadline, paused: false }, { to: 'all' });
        } else if (cmd.op === 'addTime') {
          const ms = Math.max(0, Number(cmd.seconds) || 0) * 1000;
          if (ms === 0) fail('INVALID_ACTION', 'Durée invalide');
          traceControl();
          if (s.pausedRemaining !== null) s.pausedRemaining += ms;
          else if (s.deadline !== null) s.deadline += ms;
          emit(s, at, out, 'timer', { key: s.step?.key, deadline: s.deadline, paused: s.pausedRemaining !== null }, { to: 'all' });
        } else {
          if (s.pausedRemaining !== null) fail('PAUSED', 'Reprends la partie avant de passer une étape');
          if (!s.step) fail('NO_STEP', 'Aucune étape en cours');
          traceControl();
          endSub(s, at, out);
        }
        return;
      }
      case 'mj.override': {
        requireRunning(s);
        const p = getPlayer(s, cmd.playerId);
        const ctx = makeCtx(s, at, out);
        emit(s, at, out, 'mj.override', { op: cmd.op, playerId: p.id }, { to: 'mj' });
        if (cmd.op === 'kill') {
          if (!p.alive) fail('INVALID_TARGET', 'Ce joueur est déjà mort');
          kill(s, p.id, 'mj', ctx);
          // Étape sans acteur restant : elle se termine.
          const st = s.step;
          if (st && st.phase === 'night' && st.actors.length === 0 && s.status === 'running') finishStep(s, at, out);
          // La victoire est vérifiée après chaque mort, sauf si une réaction (Chasseur...) doit encore avoir lieu.
          if (s.status === 'running' && s.step?.phase !== 'reaction' && !nextIsReaction(s)) {
            const w = computeWinner(s);
            if (w) gameOver(s, at, out, w);
          }
        } else {
          if (p.alive) fail('INVALID_TARGET', 'Ce joueur est déjà vivant');
          p.alive = true;
          // Correction d'une erreur du MJ : le rôle redevient secret sur la TV et les téléphones.
          p.revealed = false;
          p.revealedRole = null;
          emit(s, at, out, 'revive', { playerId: p.id }, { to: 'all' });
        }
        return;
      }
      case 'mj.cue': {
        requireRunning(s);
        const st = s.step;
        if (!st) fail('NO_STEP', 'Aucune étape en cours');
        if (cmd.kind === 'dawn.reveal') {
          if (st.defId !== 'dawn') fail('INVALID_ACTION', "Il n'y a rien à annoncer pour l'instant");
          s.flags.dawnHold = false;
          // Le vote démarre dès la fin de l'animation des morts, sans attente.
          const lastDawn = [...s.log].reverse().find((e) => e.type === 'dawn')?.seq ?? 0;
          const deaths = s.log.filter((e) => e.type === 'death' && e.seq > lastDawn).length;
          const ms = dawnRevealMs(deaths);
          if (s.pausedRemaining !== null) s.pausedRemaining = ms;
          else s.deadline = at + ms;
          emit(s, at, out, 'timer', { key: st.key, deadline: s.deadline, paused: s.pausedRemaining !== null }, { to: 'all' });
        } else if (!stepEntry(st.defId).def.livingInLobby || st.sub !== 'act') {
          fail('INVALID_ACTION', "Cette étape n'a pas d'animation d'arrivée");
        }
        emit(s, at, out, 'cue', { kind: cmd.kind, stepKey: st.key }, { to: 'all' });
        s.cue = { kind: cmd.kind, stepKey: st.key, seq: s.eventSeq, at };
        return;
      }
      case 'dead.chat': {
        requireRunning(s);
        const p = getPlayer(s, cmd.playerId);
        if (p.alive) fail('NOT_DEAD', 'Réservé aux morts');
        if (s.phase !== 'vote') fail('CHAT_CLOSED', 'La discussion des morts est ouverte pendant le vote');
        const text = cmd.text.trim().slice(0, 300);
        if (!text) fail('INVALID_ACTION', 'Message vide');
        emit(s, at, out, 'dead.chat', { playerId: p.id, text }, { to: 'spectators' });
        return;
      }
    }
  }

  function reduce(state: GameState, cmd: Command, at: number): Result {
    const s = structuredClone(state);
    const out: GameEvent[] = [];
    run(s, at, out); // les timers échus passent avant la commande
    try {
      apply(s, cmd, at, out);
    } catch (e) {
      if (e instanceof CommandError) {
        const error: EngineError = { code: e.code, message: e.message };
        // Commande refusée : seul l'avancement des timers est conservé.
        const base = structuredClone(state);
        const out2: GameEvent[] = [];
        run(base, at, out2);
        return { state: base, events: out2, error };
      }
      throw e;
    }
    run(s, at, out);
    return { state: s, events: out };
  }

  function tick(state: GameState, now: number): Result {
    const s = structuredClone(state);
    const out: GameEvent[] = [];
    run(s, now, out);
    return { state: s, events: out };
  }

  return {
    registry,
    reduce,
    tick,
    validateConfig: (s) => validateConfig(s),
    targetsFor,
    availableActionTypes,
    stepDef: (s) => (s.step ? stepEntry(s.step.defId).def : null),
    durationKey: (s) => durationKeyOf(s),
  };
}
