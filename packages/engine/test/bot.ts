import {
  planView,
  playerView,
  spectatorView,
  type Command,
  type GameState,
  type Winner,
} from '../src/index.js';
import { Game, engine } from './helpers.js';

/** Générateur déterministe pour le bot. */
export function rng(seed: number) {
  let s = seed | 0;
  const next = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (n: number) => Math.floor(next() * n),
    pick: <T>(arr: readonly T[]): T => arr[Math.floor(next() * arr.length)]!,
    chance: (p: number) => next() < p,
  };
}
export type Rng = ReturnType<typeof rng>;

const SPECIALS = ['seer', 'guard', 'fox', 'witch', 'little-girl', 'cupid', 'hunter', 'scapegoat', 'idiot', 'elder', 'colossus', 'bear-tamer', 'angel', 'maid'];

export function randomComposition(r: Rng, n: number): Record<string, number> {
  const counts: Record<string, number> = {};
  const maxWolves = Math.floor((n - 1) / 2);
  counts.werewolf = 1 + r.int(Math.max(1, Math.min(maxWolves, Math.ceil(n / 4))));
  let left = n - counts.werewolf;
  if (left >= 3 && r.chance(0.3)) {
    counts.sister = 2;
    left -= 2;
  }
  for (const role of SPECIALS) {
    if (left <= 1) break;
    if (r.chance(0.45)) {
      counts[role] = 1;
      left -= 1;
    }
  }
  counts.villager = (counts.villager ?? 0) + left;
  return counts;
}

/** Contrôle qu'aucune vue ne laisse fuir un secret. Renvoie un message d'erreur ou null. */
export function checkViews(s: GameState): string | null {
  if (s.status !== 'running') return null;
  const alive = s.players.map((id) => s.playersById[id]!).filter((p) => p.alive && !p.revealed);
  for (const id of s.players) {
    const v = playerView(engine, s, id);
    for (const q of alive) {
      if (q.id === id) continue;
      const pub = v.players.find((x) => x.id === q.id)!;
      if (pub.revealedRole !== undefined) return `La vue de ${id} contient le rôle de ${q.id}`;
    }
    const json = JSON.stringify({ ...v, me: { ...v.me, role: null, roleState: null } });
    if (json.includes('"roleId"')) return `La vue de ${id} contient un champ roleId`;
    if (v.me.lover && 'roleId' in v.me.lover) return 'Amoureux : rôle divulgué';
  }
  const plan = planView(s);
  const pjson = JSON.stringify(plan);
  if (pjson.includes('"roleId"') || pjson.includes('locations') || pjson.includes('map.move'))
    return 'Le plan public contient un secret';
  for (const q of alive) {
    if (plan.players.find((x) => x.id === q.id)!.revealedRole !== undefined) return 'Le plan montre un rôle vivant';
  }
  const spec = spectatorView(engine, s);
  if (spec.tvAllowed && s.phase !== 'night') return 'La TV montre la vue spectateurs de jour';
  if (spec.tvAllowed && engine.stepDef(s)?.livingInLobby) return 'La TV montre la vue spectateurs avec des vivants au salon';
  return null;
}

/** Vainqueur attendu, recalculé indépendamment du moteur. */
export function expectedWinner(s: GameState): Winner | null {
  const teams: Record<string, string> = Object.fromEntries([...engine.registry.roles.values()].map((r) => [r.id, r.team]));
  const alive = s.players.map((id) => s.playersById[id]!).filter((p) => p.alive);
  if (alive.length === 0) return 'none';
  const wolves = alive.filter((p) => teams[p.roleId!] === 'wolves').length;
  if (alive.length === 2 && alive[0]!.loverId === alive[1]!.id && teams[alive[0]!.roleId!] !== teams[alive[1]!.roleId!])
    return 'lovers';
  if (wolves === 0) return 'village';
  if (wolves >= alive.length - wolves) return 'wolves';
  return null;
}

export interface SimResult {
  winner: Winner | null;
  steps: number;
  nights: number;
  problems: string[];
}

/** Joue une partie complète avec des actions aléatoires. */
export function simulate(seed: number, nPlayers: number, opts: { checkViewsEvery?: number } = {}): SimResult {
  const r = rng(seed);
  const comp = randomComposition(r, nPlayers);
  const g = Game.lobby(nPlayers, comp, nPlayers + r.int(3));
  if (r.chance(0.5)) {
    // timers courts, comme le mode bac à sable
    const d = { ...g.state.config.durations };
    for (const k of Object.keys(d) as (keyof typeof d)[]) d[k] = Math.max(1, Math.round(d[k] / 10));
    g.ok({ type: 'mj.config', config: { durations: d } });
  }
  g.ok({ type: 'mj.start', seed });
  const problems: string[] = [];
  let revives = 0;
  let steps = 0;
  const send = (cmd: Command) => g.send(cmd);
  const checkEvery = opts.checkViewsEvery ?? 3;

  for (; steps < 3000 && g.state.status === 'running'; steps++) {
    const s = g.state;
    const st = s.step;
    // Pouvoirs du MJ, de temps en temps
    if (r.chance(0.02)) {
      send({ type: 'mj.control', op: 'pause' });
      g.wait(r.int(100_000));
      send({ type: 'mj.control', op: 'addTime', seconds: r.int(20) });
      send({ type: 'mj.control', op: 'resume' });
    }
    if (r.chance(0.01)) {
      const alive = s.players.filter((id) => s.playersById[id]!.alive);
      if (alive.length) send({ type: 'mj.override', op: 'kill', playerId: r.pick(alive) });
    }
    if (revives < 2 && r.chance(0.005)) {
      const dead = s.players.filter((id) => !s.playersById[id]!.alive);
      if (dead.length) {
        revives++;
        send({ type: 'mj.override', op: 'revive', playerId: r.pick(dead) });
      }
    }
    if (g.state.status !== 'running') break;
    if (r.chance(0.02) && g.state.step) {
      send({ type: 'mj.control', op: 'skipStep' });
      continue;
    }

    const cur = g.state.step;
    if (cur && cur.sub === 'act' && g.state.pausedRemaining === null) {
      if (cur.defId === 'vote') {
        const v = g.state.vote!;
        for (const voter of v.voters) {
          if (r.chance(0.85)) send({ type: 'player.vote', playerId: voter, targetId: r.chance(0.05) ? null : r.pick(v.candidates) });
        }
        // Un mort qui tente de voter doit être refusé
        const dead = g.state.players.filter((id) => !g.state.playersById[id]!.alive);
        if (dead.length && r.chance(0.3)) {
          const res = send({ type: 'player.vote', playerId: r.pick(dead), targetId: r.pick(v.candidates) });
          if (!res.error) problems.push('Un mort a pu voter');
          const deadId = r.pick(dead);
          send({ type: 'dead.chat', playerId: deadId, text: 'Je le savais !' });
        }
      } else if (cur.defId === 'tie') {
        const tied = cur.data.tied as string[];
        if (!cur.data.final && r.chance(0.5)) send({ type: 'mj.tieBreak', mode: 'revote' });
        else if (r.chance(0.9)) send({ type: 'mj.tieBreak', mode: 'decide', playerId: r.pick(tied) });
      } else if (cur.input === 'mj') {
        for (const t of engine.availableActionTypes(g.state, 'mj')) {
          if (!r.chance(0.8)) continue;
          const targets = engine.targetsFor(g.state, 'mj', t);
          if (targets.length) send({ type: 'mj.action', actionType: t, targetId: r.pick(targets) });
        }
        if (g.state.step === cur && r.chance(0.3)) send({ type: 'mj.action', actionType: 'done' });
      } else if (cur.input === 'player') {
        const def = engine.stepDef(g.state)!;
        for (const actor of cur.actors) {
          for (const t of engine.availableActionTypes(g.state, actor)) {
            if (!r.chance(0.8)) continue;
            const targets = engine.targetsFor(g.state, actor, t);
            const count = def.targetCount ?? 1;
            if (count === 1) send({ type: 'player.action', playerId: actor, actionType: t, targetId: r.pick(targets) });
            else {
              const shuffled = [...targets].sort(() => r.next() - 0.5);
              const k = count === 'any' ? r.int(targets.length + 1) : count;
              if (shuffled.length >= k) send({ type: 'player.action', playerId: actor, actionType: t, targetIds: shuffled.slice(0, k) });
            }
          }
        }
      }
    }
    if (checkEvery && steps % checkEvery === 0) {
      const p = checkViews(g.state);
      if (p) problems.push(p);
    }
    if (g.state.status !== 'running') break;
    if (g.state.pausedRemaining !== null) send({ type: 'mj.control', op: 'resume' });
    if (g.state.deadline === null) continue;
    // Fin de la sous-étape ; un vote envoyé pile à la deadline doit être refusé.
    const wasVote = g.state.step?.defId === 'vote' && g.state.step.sub === 'act';
    const voter = wasVote ? g.state.vote!.voters.find((id) => g.state.playersById[id]!.alive) : undefined;
    g.now = g.state.deadline;
    if (voter) {
      const res = send({ type: 'player.vote', playerId: voter, targetId: voter });
      if (!res.error || !['VOTE_CLOSED', 'NOT_RUNNING'].includes(res.error.code)) problems.push(`Vote tardif accepté (${res.error?.code ?? 'ok'})`);
    }
    g.wait(0);
  }

  if (g.state.status !== 'over') problems.push(`Partie non terminée après ${steps} étapes`);
  else {
    const w = g.state.winner;
    if (w === 'angel') {
      const angelDeath = g.state.deaths.find((d) => g.state.playersById[d.playerId]!.roleId === 'angel' && d.cause === 'vote');
      if (!angelDeath || angelDeath.day !== 1) problems.push("Victoire de l'Ange incohérente");
    } else if (w !== expectedWinner(g.state)) {
      problems.push(`Vainqueur incohérent : ${w} au lieu de ${expectedWinner(g.state)}`);
    }
  }
  return { winner: g.state.winner, steps, nights: g.state.nightNumber, problems };
}
