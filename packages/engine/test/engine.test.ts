import { describe, expect, it } from 'vitest';
import { DEFAULT_DURATIONS, dawnRevealMs, createGame, planView, playerView, spectatorView } from '../src/index.js';
import { Game, engine, rooms } from './helpers.js';

const BASIC = { werewolf: 2, seer: 1, witch: 1, villager: 2 };

describe('Lobby', () => {
  it('accepte les joueurs et refuse les pseudos en double', () => {
    const g = new Game(createGame({ id: 'g', code: 'C' }));
    g.ok({ type: 'player.join', playerId: 'a', pseudo: 'Alice' });
    expect(g.err({ type: 'player.join', playerId: 'b', pseudo: 'alice' })).toBe('PSEUDO_TAKEN');
    expect(g.state.players).toEqual(['a']);
  });

  it('refuse plus de 20 joueurs', () => {
    const g = new Game(createGame({ id: 'g', code: 'C' }));
    for (let i = 0; i < 20; i++) g.ok({ type: 'player.join', playerId: `p${i}`, pseudo: `P${i}` });
    expect(g.err({ type: 'player.join', playerId: 'x', pseudo: 'X' })).toBe('GAME_FULL');
  });

  it("ne lance qu'avec une configuration valide", () => {
    const g = Game.lobby(6, { werewolf: 2, villager: 3 }); // 5 rôles pour 6 joueurs
    expect(g.err({ type: 'mj.start', seed: 1 })).toBe('INVALID_CONFIG');
    g.ok({ type: 'mj.config', config: { roleCounts: BASIC, rooms: rooms(5) } }); // 5 chambres
    expect(g.err({ type: 'mj.start', seed: 1 })).toBe('INVALID_CONFIG');
    g.ok({ type: 'mj.config', config: { rooms: rooms(6) } });
    expect(engine.validateConfig(g.state)).toEqual([]);
    g.ok({ type: 'mj.start', seed: 1 });
    expect(g.state.status).toBe('running');
  });

  it('refuse moins de 5 joueurs et trop de loups', () => {
    const g = Game.lobby(4, { werewolf: 1, villager: 3 });
    expect(engine.validateConfig(g.state).join()).toMatch(/entre 5 et 20/);
    const h = Game.lobby(6, { werewolf: 3, villager: 3 });
    expect(engine.validateConfig(h.state).join()).toMatch(/Trop de loups/);
  });

  it('les timers sont réglables au lobby', () => {
    const g = Game.lobby(6, BASIC);
    g.ok({ type: 'mj.config', config: { durations: { ...g.state.config.durations, launch: 10 } } });
    g.ok({ type: 'mj.start', seed: 3 });
    expect(g.state.deadline! - g.now).toBe(10_000);
  });
});

describe('Lancement et nuit', () => {
  it('attribue un rôle et une chambre différente à chacun', () => {
    const g = Game.started(6, BASIC);
    const ps = g.state.players.map((id) => g.state.playersById[id]!);
    expect(new Set(ps.map((p) => p.roomId)).size).toBe(6);
    expect(ps.filter((p) => p.roleId === 'werewolf')).toHaveLength(2);
    expect(g.stepId).toBe('launch');
    expect(g.state.deadline! - g.now).toBe(90_000);
  });

  it('enchaîne Voyante → Loups → Sorcière, puis l’aube et le vote', () => {
    const g = Game.started(6, BASIC);
    const order: string[] = [];
    for (let i = 0; i < 20 && g.state.phase !== 'vote'; i++) {
      if (g.state.step && g.state.step.sub === 'act') order.push(g.state.step.defId);
      g.finishSub();
    }
    expect(order).toEqual(['launch', 'seer.visit', 'wolves.kill', 'witch.potions', 'dawn']);
    expect(g.stepId).toBe('vote');
  });

  it('loups puis Sorcière : la potion de vie sauve la victime', () => {
    const g = Game.started(6, BASIC);
    const victim = g.others(...g.withRole('werewolf'), g.one('witch'))[0]!;
    g.until('wolves.kill');
    g.ok({ type: 'mj.action', actionType: 'kill', targetId: victim });
    expect(g.state.step!.sub).toBe('return'); // validé avant les 3 min : le retour commence
    g.until('witch.potions');
    g.ok({ type: 'mj.action', actionType: 'save', targetId: victim });
    g.until('vote');
    expect(g.alive(victim)).toBe(true);
    expect(g.state.playersById[g.one('witch')]!.roleState.lifeUsed).toBe(true);
  });

  it('la Sorcière peut utiliser ses deux potions la même nuit', () => {
    const g = Game.started(8, { werewolf: 2, witch: 1, villager: 5 });
    const [v1, v2] = g.others(...g.withRole('werewolf'), g.one('witch'));
    g.until('wolves.kill');
    g.ok({ type: 'mj.action', actionType: 'kill', targetId: v1! });
    g.until('witch.potions');
    g.ok({ type: 'mj.action', actionType: 'save', targetId: v1! });
    expect(g.state.step!.sub).toBe('act');
    g.ok({ type: 'mj.action', actionType: 'kill', targetId: v2! });
    expect(g.state.step!.sub).toBe('return');
    g.until('vote');
    expect(g.alive(v1!)).toBe(true);
    expect(g.alive(v2!)).toBe(false);
  });

  it('Sorcière sans potion : son étape a quand même lieu, sans action', () => {
    const g = Game.started(8, { werewolf: 2, witch: 1, villager: 5 });
    const witch = g.one('witch');
    g.state.playersById[witch]!.roleState = { lifeUsed: true, deathUsed: true };
    g.until('witch.potions');
    expect(engine.availableActionTypes(g.state, 'mj')).toEqual([]);
    expect(g.state.deadline! - g.now).toBe(DEFAULT_DURATIONS.witch * 1000);
  });

  it('pas de victime si les loups ne choisissent pas', () => {
    const g = Game.started(6, BASIC);
    g.until('vote');
    expect(g.state.players.every((id) => g.alive(id))).toBe(true);
  });

  it('la Voyante choisit une pièce occupée ; seul le MJ voit son déplacement', () => {
    const g = Game.started(6, BASIC);
    const seer = g.one('seer');
    g.until('seer.visit');
    const targets = engine.targetsFor(g.state, seer, 'visit');
    expect(targets).toHaveLength(5);
    expect(targets).not.toContain(g.state.playersById[seer]!.roomId);
    g.ok({ type: 'player.action', playerId: seer, actionType: 'visit', targetId: targets[0]! });
    expect(g.state.locations[seer]).toBe(targets[0]);
    expect(g.last!.events.some((e) => e.type === 'map.move' && e.visibility.to === 'mj')).toBe(true);
    expect(g.last!.events.some((e) => e.type === 'map.move' && e.visibility.to !== 'mj')).toBe(false);
  });

  it('le signal wake ne part qu’aux acteurs, le timer à tous', () => {
    const g = Game.started(6, BASIC);
    const r = g.finishSub(); // fin du lancement → Voyante
    const wake = r.events.find((e) => e.type === 'wake')!;
    expect(wake.visibility).toEqual({ to: 'players', ids: [g.one('seer')] });
    expect(r.events.find((e) => e.type === 'timer')!.visibility).toEqual({ to: 'all' });
  });

  it('refuse une action d’un joueur qui n’est pas acteur', () => {
    const g = Game.started(6, BASIC);
    g.until('seer.visit');
    const other = g.withRole('villager')[0]!;
    expect(g.err({ type: 'player.action', playerId: other, actionType: 'visit', targetId: 'r1' })).toBe('NOT_ACTOR');
  });
});

describe('Jour et vote', () => {
  it('élimine le joueur le plus voté après 15 s de révélation', () => {
    const g = Game.started(6, BASIC);
    g.until('vote');
    const target = g.withRole('werewolf')[0]!;
    g.everyoneVotes(target);
    g.finishSub();
    expect(g.stepId).toBe('reveal');
    expect(g.alive(target)).toBe(true);
    g.finishSub();
    expect(g.alive(target)).toBe(false);
    expect(g.state.playersById[target]!.revealedRole).toBe('werewolf');
  });

  it('refuse un vote après la deadline (VOTE_CLOSED)', () => {
    const g = Game.started(6, BASIC);
    g.until('vote');
    const voter = g.state.vote!.voters[0]!;
    g.now = g.state.deadline!;
    expect(g.err({ type: 'player.vote', playerId: voter, targetId: voter })).toBe('VOTE_CLOSED');
  });

  it('le dernier vote remplace le précédent ; un mort ne vote pas', () => {
    const g = Game.started(6, BASIC);
    g.until('vote');
    const [a, b, c] = g.state.vote!.voters as [string, string, string];
    g.ok({ type: 'player.vote', playerId: a, targetId: b });
    g.ok({ type: 'player.vote', playerId: a, targetId: c });
    expect(g.state.vote!.ballots[a]).toBe(c);
    g.ok({ type: 'mj.override', op: 'kill', playerId: a });
    expect(g.err({ type: 'player.vote', playerId: a, targetId: b })).toBe('CANNOT_VOTE');
  });

  it('le vote est visible en direct sur la TV et gardé dans l’historique', () => {
    const g = Game.started(6, BASIC);
    g.until('vote');
    const [a, b, c] = g.state.vote!.voters as [string, string, string];
    expect(planView(g.state).vote!.ballots).toEqual({});
    g.ok({ type: 'player.vote', playerId: a, targetId: b });
    g.ok({ type: 'player.vote', playerId: a, targetId: c }); // changement d'avis
    expect(planView(g.state).vote!.ballots[a]).toBe(c);
    expect(playerView(engine, g.state, b).voteHistory).toEqual([]);
    expect(engine.durationKey(g.state)).toBe('vote');
    g.finishSub();
    const log = playerView(engine, g.state, b).voteHistory;
    expect(log).toHaveLength(1);
    expect(log[0]!.ballots[a]).toBe(c);
    expect(planView(g.state).voteHistory).toHaveLength(1);
  });

  it('vote secret : débat sans vote, courte fenêtre pour voter, puis tout est dévoilé', () => {
    const g = Game.started(6, BASIC);
    g.state.config.secretVote = true; // réglé au lobby en vrai (mj.config)
    g.until('vote');
    const [a, b] = g.state.vote!.voters as [string, string];
    // Pendant le débat, le vote est fermé.
    expect(g.err({ type: 'player.vote', playerId: a, targetId: b })).toBe('VOTE_CLOSED');
    expect(playerView(engine, g.state, a).vote!.open).toBe(false);
    g.finishSub();
    expect(g.state.step!.sub).toBe('return');
    expect(g.state.deadline! - g.now).toBe(20_000);
    expect(engine.durationKey(g.state)).toBe('ballot');
    g.ok({ type: 'player.vote', playerId: a, targetId: b });
    // Personne ne voit le bulletin : ni la TV, ni les spectateurs.
    const live = planView(g.state).vote!;
    expect(live.secret).toBe(true);
    expect(live.ballots).toEqual({});
    expect(live.votedCount).toBe(1);
    expect(spectatorView(engine, g.state).vote!.ballots).toEqual({});
    g.finishSub();
    // Le vote fini, tout est dévoilé dans l'historique.
    expect(planView(g.state).voteHistory.at(-1)!.ballots[a]).toBe(b);
  });

  it('égalité : le MJ relance un second tour limité aux ex aequo, puis tranche', () => {
    const g = Game.started(6, BASIC);
    g.until('vote');
    const [a, b, ...rest] = g.state.vote!.voters as string[];
    g.ok({ type: 'player.vote', playerId: a!, targetId: b! });
    g.ok({ type: 'player.vote', playerId: b!, targetId: a! });
    g.finishSub();
    expect(g.stepId).toBe('tie');
    g.ok({ type: 'mj.tieBreak', mode: 'revote' });
    expect(g.stepId).toBe('vote');
    expect(g.state.vote!.round).toBe(2);
    expect(g.state.vote!.candidates.sort()).toEqual([a, b].sort());
    expect(g.state.deadline! - g.now).toBe(90_000);
    expect(g.err({ type: 'player.vote', playerId: rest[0]!, targetId: rest[1]! })).toBe('INVALID_TARGET');
    g.ok({ type: 'player.vote', playerId: a!, targetId: b! });
    g.ok({ type: 'player.vote', playerId: b!, targetId: a! });
    g.finishSub();
    expect(g.stepId).toBe('tie');
    expect(g.err({ type: 'mj.tieBreak', mode: 'revote' })).toBe('INVALID_ACTION');
    g.ok({ type: 'mj.tieBreak', mode: 'decide', playerId: a! });
    expect(g.stepId).toBe('reveal');
    g.finishSub();
    expect(g.alive(a!)).toBe(false);
  });

  it('quand tout le monde a voté, il ne reste que 15 s ; changer d’avis ne relance pas le timer', () => {
    const g = Game.started(6, BASIC);
    g.until('vote');
    expect(g.state.deadline! - g.now).toBe(180_000);
    const target = g.state.vote!.candidates[0]!;
    const voters = g.state.vote!.voters;
    for (const v of voters.slice(0, -1)) g.ok({ type: 'player.vote', playerId: v, targetId: target });
    expect(g.state.deadline! - g.now).toBe(180_000);
    g.now += 10_000;
    g.ok({ type: 'player.vote', playerId: voters.at(-1)!, targetId: target });
    expect(g.state.deadline! - g.now).toBe(15_000);
    expect(g.last!.events.some((e) => e.type === 'vote.allIn' && e.visibility.to === 'all')).toBe(true);
    g.now += 5_000;
    g.ok({ type: 'player.vote', playerId: voters[0]!, targetId: null });
    expect(g.state.deadline! - g.now).toBe(10_000);
  });

  it('vote secret : dès que tout le monde a voté, le dépouillement commence', () => {
    const g = Game.lobby(6, BASIC);
    g.ok({ type: 'mj.config', config: { secretVote: true } });
    g.ok({ type: 'mj.start', seed: 42 });
    g.until('vote');
    g.finishSub();
    expect(g.state.step!.sub).toBe('return');
    const target = g.state.vote!.candidates[0]!;
    for (const v of g.state.vote!.voters) g.ok({ type: 'player.vote', playerId: v, targetId: target });
    expect(g.stepId).not.toBe('vote');
  });

  it('retour aux chambres puis nouvelle nuit', () => {
    const g = Game.started(6, BASIC);
    g.until('vote');
    g.finishSub();
    expect(g.stepId).toBe('return');
    expect(g.state.deadline! - g.now).toBe(45_000);
    g.finishSub();
    expect(g.state.phase).toBe('night');
    expect(g.state.nightNumber).toBe(2);
  });
});

describe('Victoire', () => {
  it('le village gagne quand il n’y a plus de loup', () => {
    const g = Game.started(6, { werewolf: 1, villager: 5 });
    g.until('vote');
    g.everyoneVotes(g.one('werewolf'));
    g.finishSub();
    g.finishSub();
    expect(g.state.status).toBe('over');
    expect(g.state.winner).toBe('village');
  });

  it('les loups gagnent dès l’aube quand ils sont aussi nombreux', () => {
    const g = Game.started(5, { werewolf: 2, villager: 3 });
    const victim = g.withRole('villager')[0]!;
    g.until('wolves.kill');
    g.ok({ type: 'mj.action', actionType: 'kill', targetId: victim });
    g.until('dawn');
    g.finishSub();
    expect(g.state.winner).toBe('wolves');
  });
});

describe('Pouvoirs du MJ', () => {
  it('pause, reprise, ajout de temps et passer une étape', () => {
    const g = Game.started(6, BASIC);
    g.wait(20_000);
    g.ok({ type: 'mj.control', op: 'pause' });
    expect(g.state.pausedRemaining).toBe(70_000);
    g.wait(500_000);
    expect(g.stepId).toBe('launch'); // le temps est figé
    g.ok({ type: 'mj.control', op: 'addTime', seconds: 30 });
    g.ok({ type: 'mj.control', op: 'resume' });
    expect(g.state.deadline! - g.now).toBe(100_000);
    g.ok({ type: 'mj.control', op: 'skipStep' });
    expect(g.stepId).toBe('seer.visit');
  });

  it('tuer et ressusciter sont tracés dans le journal', () => {
    const g = Game.started(8, { werewolf: 2, villager: 6 });
    const v = g.withRole('villager')[0]!;
    g.ok({ type: 'mj.override', op: 'kill', playerId: v });
    expect(g.alive(v)).toBe(false);
    g.ok({ type: 'mj.override', op: 'revive', playerId: v });
    expect(g.alive(v)).toBe(true);
    expect(g.state.log.filter((e) => e.type === 'mj.override')).toHaveLength(2);
  });

  it('passer une étape à saisie MJ lance le retour, puis l’étape suivante', () => {
    const g = Game.started(6, BASIC);
    g.until('wolves.kill');
    g.ok({ type: 'mj.control', op: 'skipStep' });
    expect(g.stepId).toBe('wolves.kill');
    expect(g.state.step!.sub).toBe('return');
    g.ok({ type: 'mj.control', op: 'skipStep' });
    expect(g.stepId).toBe('witch.potions');
    expect(g.state.pendingDeaths).toHaveLength(0);
  });

  it('pause pendant le vote : les votes sont refusés, le timer reprend où il en était', () => {
    const g = Game.started(6, BASIC);
    g.until('vote');
    g.wait(60_000);
    g.ok({ type: 'mj.control', op: 'pause' });
    const voter = g.state.vote!.voters[0]!;
    expect(g.err({ type: 'player.vote', playerId: voter, targetId: g.state.vote!.voters[1]! })).toBe('PAUSED');
    g.wait(3_600_000);
    expect(g.stepId).toBe('vote');
    g.ok({ type: 'mj.control', op: 'resume' });
    expect(g.state.deadline! - g.now).toBe(120_000);
  });

  it('tuer le dernier loup donne la victoire au village immédiatement', () => {
    const g = Game.started(6, { werewolf: 1, seer: 1, villager: 4 });
    g.until('seer.visit');
    g.ok({ type: 'mj.override', op: 'kill', playerId: g.one('werewolf') });
    expect(g.state.status).toBe('over');
    expect(g.state.winner).toBe('village');
  });

  it('tuer le Chasseur : il tire avant que la victoire soit vérifiée', () => {
    const g = Game.started(6, { werewolf: 1, hunter: 1, villager: 4 });
    g.until('vote');
    const hunter = g.one('hunter');
    g.ok({ type: 'mj.override', op: 'kill', playerId: hunter });
    expect(g.state.status).toBe('running');
    g.finishSub(); // fin du vote, sans voix
    expect(g.stepId).toBe('hunter.shoot');
    g.ok({ type: 'player.action', playerId: hunter, actionType: 'shoot', targetId: g.one('werewolf') });
    expect(g.state.winner).toBe('village');
  });

  it('un joueur ressuscité retrouve le vote ; l’annonce est publique', () => {
    const g = Game.started(6, BASIC);
    g.until('vote');
    const v = g.withRole('villager')[0]!;
    g.ok({ type: 'mj.override', op: 'kill', playerId: v });
    expect(g.err({ type: 'player.vote', playerId: v, targetId: null })).toBe('CANNOT_VOTE');
    const r = g.ok({ type: 'mj.override', op: 'revive', playerId: v });
    expect(r.events.find((e) => e.type === 'revive')!.visibility).toEqual({ to: 'all' });
    g.ok({ type: 'player.vote', playerId: v, targetId: null });
    expect(g.err({ type: 'mj.override', op: 'revive', playerId: v })).toBe('INVALID_TARGET');
  });

  it('après « Ressusciter », le rôle redevient secret et la mort n’est plus annoncée', () => {
    const g = Game.started(6, BASIC);
    g.until('vote');
    const v = g.withRole('villager')[0]!;
    g.ok({ type: 'mj.override', op: 'kill', playerId: v });
    expect(planView(g.state).players.find((p) => p.id === v)!.revealedRole).toBe('villager');
    g.ok({ type: 'mj.override', op: 'revive', playerId: v });
    const plan = planView(g.state);
    expect(plan.players.find((p) => p.id === v)!.revealedRole).toBeUndefined();
    expect(plan.announcements.some((a) => a.type === 'death' && a.payload.playerId === v)).toBe(false);
    expect(JSON.stringify(plan)).not.toContain('"villager"');
    const other = g.others(v)[0]!;
    expect(JSON.stringify(playerView(engine, g.state, other).players)).not.toContain('"villager"');
    // S'il meurt à nouveau, sa mort est annoncée normalement.
    g.ok({ type: 'mj.override', op: 'kill', playerId: v });
    expect(planView(g.state).announcements.filter((a) => a.type === 'death' && a.payload.playerId === v)).toHaveLength(1);
  });

  it('un acteur tué en pleine étape est retiré ; sans acteur l’étape se termine', () => {
    const g = Game.started(6, BASIC);
    g.until('seer.visit');
    g.ok({ type: 'mj.override', op: 'kill', playerId: g.one('seer') });
    expect(g.stepId).toBe('wolves.kill');
  });

  it('le moteur est pur : l’état d’entrée n’est jamais modifié', () => {
    const g = Game.started(6, BASIC);
    const before = JSON.stringify(g.state);
    engine.tick(g.state, g.now + 10_000_000);
    engine.reduce(g.state, { type: 'mj.control', op: 'pause' }, g.now);
    expect(JSON.stringify(g.state)).toBe(before);
  });

  it('une partie est rejouable : même graine et mêmes commandes, même état', () => {
    const a = Game.started(10, { werewolf: 3, seer: 1, witch: 1, villager: 5 }, 7);
    const b = Game.started(10, { werewolf: 3, seer: 1, witch: 1, villager: 5 }, 7);
    a.until('vote');
    b.until('vote');
    expect(JSON.stringify(a.state)).toBe(JSON.stringify(b.state));
  });

  it('reprise après redémarrage : un tick tardif rattrape les deadlines absolues', () => {
    const g = Game.started(6, BASIC);
    const d = DEFAULT_DURATIONS;
    const late = engine.tick(g.state, g.now + (d.launch + d.seer) * 1000 + 5_000).state;
    // lancement puis Voyante écoulés : on est aux loups, démarrés à l'heure prévue
    expect(late.step!.defId).toBe('wolves.kill');
    expect(late.deadline).toBe(g.now + (d.launch + d.seer + d.wolves) * 1000);
  });
});

describe('Discussion des morts', () => {
  it('ouverte aux seuls morts, pendant le vote', () => {
    const g = Game.started(8, { werewolf: 2, villager: 6 });
    const v = g.withRole('villager')[0]!;
    const w = g.one('werewolf');
    g.ok({ type: 'mj.override', op: 'kill', playerId: v });
    expect(g.err({ type: 'dead.chat', playerId: v, text: 'coucou' })).toBe('CHAT_CLOSED');
    g.until('vote');
    expect(g.err({ type: 'dead.chat', playerId: w, text: 'je suis vivant' })).toBe('NOT_DEAD');
    const r = g.ok({ type: 'dead.chat', playerId: v, text: 'coucou' });
    expect(r.events.find((e) => e.type === 'dead.chat')!.visibility).toEqual({ to: 'spectators' });
  });
});

describe('Mise en scène du MJ', () => {
  /** Nuit où les loups tuent un villageois, jusqu'à l'aube. */
  function dawnWithVictim() {
    const g = Game.started(6, BASIC);
    const victim = g.others(...g.withRole('werewolf'), g.one('witch'), g.one('seer'))[0]!;
    g.until('wolves.kill');
    g.ok({ type: 'mj.action', actionType: 'kill', targetId: victim });
    g.until('dawn');
    return { g, victim };
  }

  it('à l’aube, les morts restent cachés partout tant que le MJ n’a pas lancé l’annonce', () => {
    const { g, victim } = dawnWithVictim();
    expect(g.state.flags.dawnHold).toBe(true);
    const plan = planView(g.state);
    expect(plan.dawnHeld).toBe(true);
    const p = plan.players.find((x) => x.id === victim)!;
    expect(p.alive).toBe(true);
    expect(p.revealedRole).toBeUndefined();
    expect(plan.announcements.some((a) => a.type === 'death')).toBe(false);
    expect(plan.announcements.find((a) => a.type === 'dawn')!.payload.deaths).toEqual([]);
    // Le téléphone de la victime ne dit pas encore « tu es mort ».
    expect(playerView(engine, g.state, victim).me.alive).toBe(true);
    // Le MJ, lui, voit tout.
    expect(g.state.playersById[victim]!.alive).toBe(false);
  });

  it('mj.cue révèle les morts, déclenche l’animation, puis le vote démarre dès qu’elle est finie', () => {
    const { g, victim } = dawnWithVictim();
    g.wait(5_000);
    g.ok({ type: 'mj.cue', kind: 'dawn.reveal' });
    expect(g.state.flags.dawnHold).toBe(false);
    // Un mort : 6,6 s d'intro + 9,8 s + 3 s de bilan, au lieu des 55 s restantes.
    expect(g.state.deadline! - g.now).toBe(dawnRevealMs(1));
    const plan = planView(g.state);
    expect(plan.cue?.kind).toBe('dawn.reveal');
    expect(plan.players.find((x) => x.id === victim)!.alive).toBe(false);
    expect(plan.announcements.some((a) => a.type === 'death' && a.payload.playerId === victim)).toBe(true);
    // Le MJ peut rejouer l'animation : le numéro change, et le vote attend la fin de la nouvelle animation.
    const first = g.state.cue!.seq;
    g.wait(4_000);
    g.ok({ type: 'mj.cue', kind: 'dawn.reveal' });
    expect(g.state.cue!.seq).toBeGreaterThan(first);
    expect(g.state.deadline! - g.now).toBe(dawnRevealMs(1));
    g.wait(dawnRevealMs(1));
    expect(g.stepId).toBe('vote');
    expect(g.err({ type: 'mj.cue', kind: 'dawn.reveal' })).toBe('INVALID_ACTION'); // plus d'aube
  });

  it('si le MJ oublie, le vote démarre et les morts sont annoncés quand même', () => {
    const { g, victim } = dawnWithVictim();
    g.until('vote');
    const plan = planView(g.state);
    expect(plan.dawnHeld).toBe(false);
    expect(plan.cue).toBeNull();
    expect(plan.players.find((x) => x.id === victim)!.alive).toBe(false);
  });

  it('animation d’arrivée : seulement dans une étape où des vivants descendent au salon', () => {
    const g = Game.started(6, BASIC);
    g.until('seer.visit');
    expect(g.err({ type: 'mj.cue', kind: 'arrive' })).toBe('INVALID_ACTION');
    g.until('wolves.kill');
    g.ok({ type: 'mj.cue', kind: 'arrive' });
    const spec = spectatorView(engine, g.state);
    expect(spec.salon?.defId).toBe('wolves.kill');
    expect(spec.salon?.cue?.kind).toBe('arrive');
    expect(spec.salon?.targets.kill!.length).toBeGreaterThan(0);
    // L'animation s'éteint avec l'étape.
    g.until('witch.potions');
    expect(spectatorView(engine, g.state).salon?.cue).toBeNull();
  });

  it('l’écran du salon donne à la Sorcière la victime et ses potions', () => {
    const g = Game.started(6, BASIC);
    const victim = g.others(...g.withRole('werewolf'), g.one('witch'))[0]!;
    g.until('wolves.kill');
    g.ok({ type: 'mj.action', actionType: 'kill', targetId: victim });
    g.until('witch.potions');
    const salon = spectatorView(engine, g.state).salon!;
    expect(salon.victims.map((v) => v.id)).toEqual([victim]);
    expect(salon.actorStates[g.one('witch')]).toEqual({});
    g.ok({ type: 'mj.action', actionType: 'save', targetId: victim });
    expect(spectatorView(engine, g.state).salon!.actions).toEqual([{ type: 'save', targetId: victim }]);
    // Rien de tout cela n'est dans le plan public.
    expect(JSON.stringify(planView(g.state))).not.toContain('actorStates');
  });
});

describe('maître du jeu', () => {
  it('le MJ choisit qui anime : visible par tous, modifiable à tout moment', () => {
    const e = engine;
    let s = createGame({ id: 'g', code: 'ABCDEF' });
    s = e.reduce(s, { type: 'mj.master', master: { name: 'Victor', photoUrl: '/api/games/ABCDEF/accounts/a1/photo', accountId: 'a1' } }, 0).state;
    expect(s.config.master).toEqual({ name: 'Victor', photoUrl: '/api/games/ABCDEF/accounts/a1/photo', accountId: 'a1' });
    expect(planView(s).master?.name).toBe('Victor');
    // Une adresse de photo externe est refusée (rien ne sort de l'app).
    s = e.reduce(s, { type: 'mj.master', master: { name: 'Paul', photoUrl: 'https://ailleurs.example/x.jpg' } }, 0).state;
    expect(s.config.master?.photoUrl).toBeNull();
    expect(e.reduce(s, { type: 'mj.master', master: { name: '  ', photoUrl: null } }, 0).error?.code).toBe('BAD_MASTER');
  });
});
