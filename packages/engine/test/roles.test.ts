import { describe, expect, it } from 'vitest';
import { PRE_DAWN_LABEL, planView, playerView } from '../src/index.js';
import { Game, engine } from './helpers.js';

const roomNumber = (g: Game, id: string) =>
  g.state.config.rooms.find((r) => r.id === g.state.playersById[id]!.roomId)!.number;

describe('Cupidon', () => {
  it('lie deux amoureux, le plus petit numéro rejoint l’autre, 20 s de retour en fin de nuit', () => {
    const g = Game.started(8, { werewolf: 2, cupid: 1, seer: 1, villager: 4 });
    const cupid = g.one('cupid');
    g.until('cupid.pair');
    expect(g.state.deadline! - g.now).toBe(60_000);
    const [a, b] = g.others(cupid) as [string, string];
    g.ok({ type: 'player.action', playerId: cupid, actionType: 'pair', targetIds: [a, b] });
    expect(g.stepId).toBe('cupid.meet');
    const mover = roomNumber(g, a) < roomNumber(g, b) ? a : b;
    const host = mover === a ? b : a;
    expect(g.state.locations[mover]).toBe(g.state.playersById[host]!.roomId);
    expect(g.state.deadline! - g.now).toBe(45_000);
    const order: string[] = [];
    while (g.state.phase === 'night') {
      if (g.state.step?.sub === 'act') order.push(g.stepId!);
      g.finishSub();
    }
    expect(order.at(-1)).toBe('cupid.return');
    expect(order).toEqual(['cupid.meet', 'seer.visit', 'wolves.kill', 'cupid.return']);
    expect(g.state.locations[mover]).toBeUndefined();
  });

  it('si un amoureux meurt, l’autre meurt de chagrin', () => {
    const g = Game.started(8, { werewolf: 2, cupid: 1, villager: 5 });
    const [a, b] = g.withRole('villager') as [string, string];
    g.until('cupid.pair');
    g.ok({ type: 'player.action', playerId: g.one('cupid'), actionType: 'pair', targetIds: [a, b] });
    g.until('wolves.kill');
    g.ok({ type: 'mj.action', actionType: 'kill', targetId: a });
    g.until('vote');
    expect(g.alive(a)).toBe(false);
    expect(g.alive(b)).toBe(false);
    expect(g.state.deaths.find((d) => d.playerId === b)!.cause).toBe('love');
  });

  it('un couple loup + villageois gagne s’il reste les deux derniers', () => {
    const g = Game.started(5, { werewolf: 1, cupid: 1, villager: 3 });
    const wolf = g.one('werewolf');
    const vill = g.withRole('villager')[0]!;
    g.until('cupid.pair');
    g.ok({ type: 'player.action', playerId: g.one('cupid'), actionType: 'pair', targetIds: [wolf, vill] });
    for (const id of g.others(wolf, vill).slice(0, -1)) g.ok({ type: 'mj.override', op: 'kill', playerId: id });
    g.until('wolves.kill');
    g.ok({ type: 'mj.action', actionType: 'kill', targetId: g.others(wolf, vill)[0]! });
    g.until('dawn');
    g.finishSub();
    expect(g.state.winner).toBe('lovers');
  });
});

describe('Chasseur', () => {
  it('tué la nuit, il tire à l’aube pendant 30 s', () => {
    const g = Game.started(8, { werewolf: 2, hunter: 1, villager: 5 });
    const hunter = g.one('hunter');
    g.until('wolves.kill');
    g.ok({ type: 'mj.action', actionType: 'kill', targetId: hunter });
    g.until('hunter.shoot');
    expect(g.state.deadline! - g.now).toBe(30_000);
    const target = g.withRole('werewolf')[0]!;
    expect(engine.targetsFor(g.state, hunter, 'shoot')).not.toContain(hunter);
    g.ok({ type: 'player.action', playerId: hunter, actionType: 'shoot', targetId: target });
    expect(g.alive(target)).toBe(false);
    expect(g.stepId).toBe('vote');
  });
});

describe('Bouc émissaire', () => {
  it('en cas d’égalité c’est lui qui meurt, et il choisit les votants du lendemain', () => {
    const g = Game.started(8, { werewolf: 2, scapegoat: 1, villager: 5 });
    const goat = g.one('scapegoat');
    g.until('vote');
    const [a, b] = g.others(goat) as [string, string];
    g.ok({ type: 'player.vote', playerId: a, targetId: b });
    g.ok({ type: 'player.vote', playerId: b, targetId: a });
    g.finishSub();
    expect(g.alive(goat)).toBe(false);
    expect(g.stepId).toBe('scapegoat.choose');
    g.ok({ type: 'player.action', playerId: goat, actionType: 'allow', targetIds: [a] });
    g.until('vote');
    expect(g.state.vote!.voters).toEqual([a]);
  });

  it('une fois mort, la règle d’égalité normale revient', () => {
    const g = Game.started(8, { werewolf: 2, scapegoat: 1, villager: 5 });
    g.ok({ type: 'mj.override', op: 'kill', playerId: g.one('scapegoat') });
    g.until('vote');
    const [a, b] = g.state.vote!.voters as [string, string];
    g.ok({ type: 'player.vote', playerId: a, targetId: b });
    g.ok({ type: 'player.vote', playerId: b, targetId: a });
    g.finishSub();
    expect(g.stepId).toBe('tie');
  });
});

describe('Idiot du village', () => {
  it('voté par le village : révélé, survit, ne vote plus', () => {
    const g = Game.started(8, { werewolf: 2, idiot: 1, villager: 5 });
    const idiot = g.one('idiot');
    g.until('vote');
    g.everyoneVotes(idiot);
    g.finishSub();
    expect(g.alive(idiot)).toBe(true);
    expect(g.state.playersById[idiot]!.revealedRole).toBe('idiot');
    g.until('vote');
    expect(g.state.vote!.voters).not.toContain(idiot);
  });
});

describe('Vieille branche (Ancien)', () => {
  it('survit à la première attaque des loups, pas à la deuxième', () => {
    const g = Game.started(8, { werewolf: 2, elder: 1, villager: 5 });
    const elder = g.one('elder');
    g.until('wolves.kill');
    g.ok({ type: 'mj.action', actionType: 'kill', targetId: elder });
    g.until('vote');
    expect(g.alive(elder)).toBe(true);
    g.until('wolves.kill');
    g.ok({ type: 'mj.action', actionType: 'kill', targetId: elder });
    g.until('vote');
    expect(g.alive(elder)).toBe(false);
  });

  it('éliminé par le village : les villageois perdent leurs pouvoirs', () => {
    const g = Game.started(8, { werewolf: 2, elder: 1, seer: 1, villager: 4 });
    g.until('vote');
    g.everyoneVotes(g.one('elder'));
    g.finishSub();
    g.finishSub();
    expect(g.state.flags.villagePowersLost).toBe(true);
    g.until('wolves.kill');
    // La Voyante ne s'est réveillée que la première nuit.
    expect(g.state.log.filter((e) => e.type === 'step.start' && e.payload.label === 'La Voyante se réveille')).toHaveLength(1);
  });
});

describe('Costaud (Colosse)', () => {
  it('désigné par les loups, il entre dans la pièce d’un loup : ce loup meurt ; la Sorcière ne peut pas le sauver', () => {
    const g = Game.started(10, { werewolf: 3, colossus: 1, witch: 1, villager: 5 });
    const colossus = g.one('colossus');
    g.until('wolves.kill');
    g.ok({ type: 'mj.action', actionType: 'kill', targetId: colossus });
    g.until('colossus.strike');
    expect(g.state.deadline! - g.now).toBe(60_000);
    const wolfRooms = engine.targetsFor(g.state, colossus, 'strike');
    expect(wolfRooms).toHaveLength(3);
    const wolf = g.withRole('werewolf').find((w) => g.state.playersById[w]!.roomId === wolfRooms[0])!;
    g.ok({ type: 'player.action', playerId: colossus, actionType: 'strike', targetId: wolfRooms[0]! });
    expect(g.state.step!.sub).toBe('return');
    expect(g.state.deadline! - g.now).toBe(20_000);
    g.until('witch.potions');
    expect(engine.targetsFor(g.state, 'mj', 'save')).toEqual([]);
    g.until('vote');
    expect(g.alive(colossus)).toBe(false);
    expect(g.alive(wolf)).toBe(false);
  });

  it('le plan public ne trahit pas l’étape du Costaud', () => {
    const g = Game.started(8, { werewolf: 2, colossus: 1, villager: 5 });
    g.until('wolves.kill');
    g.ok({ type: 'mj.action', actionType: 'kill', targetId: g.one('colossus') });
    g.until('colossus.strike');
    expect(g.state.step!.publicLabel).toBe('La nuit continue');
  });
});

describe("Montreur d'ours", () => {
  it('grogne si un voisin (numéro de pièce, avec boucle) est un loup', () => {
    // On force les pièces : montreur en 1, loup en 5 (dernière pièce) => voisins par la boucle.
    const g = Game.started(5, { werewolf: 1, 'bear-tamer': 1, villager: 3 });
    const bear = g.one('bear-tamer');
    const wolf = g.one('werewolf');
    const vills = g.withRole('villager');
    const assign: [string, string][] = [[bear, 'r1'], [vills[0]!, 'r2'], [vills[1]!, 'r3'], [vills[2]!, 'r4'], [wolf, 'r5']];
    for (const [id, room] of assign) g.state.playersById[id]!.roomId = room;
    g.until('vote');
    expect(g.state.log.some((e) => e.type === 'bear.growl' && e.visibility.to === 'all')).toBe(true);
  });

  it('ne grogne pas si aucun voisin n’est un loup', () => {
    const g = Game.started(6, { werewolf: 1, 'bear-tamer': 1, villager: 4 });
    const bear = g.one('bear-tamer');
    const wolf = g.one('werewolf');
    const vills = g.withRole('villager');
    const assign: [string, string][] = [[bear, 'r1'], [vills[0]!, 'r2'], [wolf, 'r3'], [vills[1]!, 'r4'], [vills[2]!, 'r5'], [vills[3]!, 'r6']];
    for (const [id, room] of assign) g.state.playersById[id]!.roomId = room;
    g.until('vote');
    expect(g.state.log.some((e) => e.type === 'bear.growl')).toBe(false);
  });
});

describe('Ange', () => {
  it('éliminé au premier vote : il gagne et la partie s’arrête', () => {
    const g = Game.started(8, { werewolf: 2, angel: 1, villager: 5 });
    g.until('vote');
    g.everyoneVotes(g.one('angel'));
    g.finishSub();
    g.finishSub();
    expect(g.state.status).toBe('over');
    expect(g.state.winner).toBe('angel');
  });

  it('éliminé plus tard : simple villageois', () => {
    const g = Game.started(10, { werewolf: 2, angel: 1, villager: 7 });
    g.until('vote');
    g.finishSub();
    g.until('vote');
    g.everyoneVotes(g.one('angel'));
    g.finishSub();
    g.finishSub();
    expect(g.state.winner).toBeNull();
  });
});

describe('Servante dévouée', () => {
  it('prend le rôle de l’éliminé, dont le rôle reste caché', () => {
    const g = Game.started(8, { werewolf: 2, maid: 1, seer: 1, villager: 4 });
    const maid = g.one('maid');
    const seer = g.one('seer');
    g.until('vote');
    g.everyoneVotes(seer);
    g.finishSub();
    expect(g.stepId).toBe('reveal');
    expect(g.state.step!.actors).toEqual([maid]);
    g.ok({ type: 'player.action', playerId: maid, actionType: 'take', targetId: seer });
    g.finishSub();
    expect(g.alive(seer)).toBe(false);
    expect(g.state.playersById[seer]!.revealedRole).toBeNull();
    expect(g.state.playersById[maid]!.roleId).toBe('seer');
    expect(g.state.playersById[maid]!.publicTag).toBe('maid');
    g.until('seer.visit');
    expect(g.state.step!.actors).toEqual([maid]);
  });

  it('la pause de 15 s a lieu même sans Servante', () => {
    const g = Game.started(6, { werewolf: 1, villager: 5 });
    g.until('vote');
    g.everyoneVotes(g.withRole('villager')[0]!);
    g.finishSub();
    expect(g.stepId).toBe('reveal');
    expect(g.state.deadline! - g.now).toBe(15_000);
  });
});

describe('Sœurs jumelles', () => {
  it('se retrouvent 1 min 30 chaque nuit, et connaissent l’autre', () => {
    const g = Game.started(8, { werewolf: 2, sister: 2, villager: 4 });
    g.until('sisters.meet');
    expect(g.state.deadline! - g.now).toBe(90_000);
    expect(g.state.step!.actors.sort()).toEqual(g.withRole('sister').sort());
  });

  it('il en faut exactement deux', () => {
    const g = Game.lobby(8, { werewolf: 2, sister: 1, villager: 5 });
    expect(engine.validateConfig(g.state).join()).toMatch(/exactement 2/);
  });
});

describe('Salvateur', () => {
  it('protège la pièce choisie : la victime des loups survit, et l’Ancien garde son bouclier', () => {
    const g = Game.started(8, { werewolf: 2, guard: 1, elder: 1, witch: 1, villager: 3 });
    const guardId = g.one('guard');
    const elder = g.one('elder');
    g.until('guard.protect');
    expect(g.state.step!.publicLabel).toBe('Le Salvateur se réveille');
    g.ok({ type: 'player.action', playerId: guardId, actionType: 'protect', targetId: g.state.playersById[elder]!.roomId! });
    g.until('wolves.kill');
    g.ok({ type: 'mj.action', actionType: 'kill', targetId: elder });
    g.until('witch.potions');
    // La Sorcière ne voit aucune victime à sauver.
    expect(engine.targetsFor(g.state, 'mj', 'save')).toEqual([]);
    g.until('vote');
    expect(g.alive(elder)).toBe(true);
    expect(g.state.playersById[elder]!.roleState.shieldUsed).toBeUndefined();
    expect(g.state.log.some((e) => e.type === 'guard.saved' && e.visibility.to === 'mj')).toBe(true);
  });

  it('peut se protéger lui-même, mais jamais la même pièce deux nuits de suite', () => {
    const g = Game.started(8, { werewolf: 2, guard: 1, villager: 5 });
    const guardId = g.one('guard');
    const myRoom = g.state.playersById[guardId]!.roomId!;
    g.until('guard.protect');
    expect(engine.targetsFor(g.state, guardId, 'protect')).toContain(myRoom);
    g.ok({ type: 'player.action', playerId: guardId, actionType: 'protect', targetId: myRoom });
    g.until('wolves.kill');
    g.ok({ type: 'mj.action', actionType: 'kill', targetId: guardId });
    g.until('vote');
    expect(g.alive(guardId)).toBe(true);
    g.until('guard.protect');
    expect(engine.targetsFor(g.state, guardId, 'protect')).not.toContain(myRoom);
    expect(playerView(engine, g.state, guardId).myStep!.targets.protect!.length).toBeGreaterThan(0);
  });

  it('n’arrête pas la potion de mort', () => {
    const g = Game.started(8, { werewolf: 2, guard: 1, witch: 1, villager: 4 });
    const guardId = g.one('guard');
    const target = g.withRole('villager')[0]!;
    g.until('guard.protect');
    g.ok({ type: 'player.action', playerId: guardId, actionType: 'protect', targetId: g.state.playersById[target]!.roomId! });
    g.until('witch.potions');
    g.ok({ type: 'mj.action', actionType: 'kill', targetId: target });
    g.until('vote');
    expect(g.alive(target)).toBe(false);
  });
});

describe('Renard', () => {
  const place = (g: Game, order: string[]) => order.forEach((id, i) => (g.state.playersById[id]!.roomId = `r${i + 1}`));

  it('flaire la pièce choisie et ses deux voisines (avec boucle) : loup trouvé, il garde son flair', () => {
    const g = Game.started(6, { werewolf: 1, fox: 1, villager: 4 });
    const foxId = g.one('fox');
    const wolf = g.one('werewolf');
    const v = g.withRole('villager');
    // Renard en 3, loup en 6 ; il flaire autour de la pièce 1 : 6, 1, 2.
    place(g, [v[0]!, v[1]!, foxId, v[2]!, v[3]!, wolf]);
    g.until('fox.sniff');
    expect(g.state.step!.publicLabel).toBe('Le Renard se réveille');
    expect(engine.targetsFor(g.state, foxId, 'sniff')).not.toContain('r3');
    g.ok({ type: 'player.action', playerId: foxId, actionType: 'sniff', targetId: 'r1' });
    const st = g.state.playersById[foxId]!.roleState as { sniff: { rooms: string[]; found: boolean }; lost?: boolean };
    expect(st.sniff.rooms).toEqual(['r6', 'r1', 'r2']);
    expect(st.sniff.found).toBe(true);
    expect(st.lost).toBeUndefined();
    // L'étape dure jusqu'au timer.
    expect(g.state.step!.defId).toBe('fox.sniff');
    expect(playerView(engine, g.state, foxId).me.roleState.sniff).toBeDefined();
  });

  it('aucun loup flairé : il perd son flair et ne se réveille plus', () => {
    const g = Game.started(6, { werewolf: 1, fox: 1, villager: 4 });
    const foxId = g.one('fox');
    const wolf = g.one('werewolf');
    const v = g.withRole('villager');
    place(g, [foxId, v[0]!, v[1]!, v[2]!, wolf, v[3]!]);
    g.until('fox.sniff');
    g.ok({ type: 'player.action', playerId: foxId, actionType: 'sniff', targetId: 'r3' });
    expect(g.state.playersById[foxId]!.roleState.lost).toBe(true);
    g.until('vote');
    g.everyoneVotes(null);
    g.until('wolves.kill');
    expect(g.state.log.filter((e) => e.type === 'step.start' && e.payload.label === 'Le Renard se réveille')).toHaveLength(1);
  });

  it('les pièces vides sont sautées', () => {
    const g = Game.lobby(5, { werewolf: 1, fox: 1, villager: 3 }, 7);
    g.ok({ type: 'mj.start', seed: 7 });
    const foxId = g.one('fox');
    const wolf = g.one('werewolf');
    const v = g.withRole('villager');
    // Pièces 1, 3, 5, 6 et 7 occupées : autour de la 3 => 1, 3, 5.
    const set: [string, string][] = [[v[0]!, 'r1'], [v[1]!, 'r3'], [wolf, 'r5'], [foxId, 'r6'], [v[2]!, 'r7']];
    for (const [id, room] of set) g.state.playersById[id]!.roomId = room;
    g.until('fox.sniff');
    g.ok({ type: 'player.action', playerId: foxId, actionType: 'sniff', targetId: 'r3' });
    const st = g.state.playersById[foxId]!.roleState as { sniff: { rooms: string[]; found: boolean } };
    expect(st.sniff.rooms).toEqual(['r1', 'r3', 'r5']);
    expect(st.sniff.found).toBe(true);
  });
});

describe('Retours avant l’aube', () => {
  it('la Voyante reste dans la pièce visitée, puis a 20 s pour rentrer, après l’amoureux ; le public ne voit qu’un message vague', () => {
    const g = Game.started(8, { werewolf: 2, cupid: 1, seer: 1, villager: 4 });
    const cupid = g.one('cupid');
    const seer = g.one('seer');
    g.until('cupid.pair');
    const [a, b] = g.others(cupid, seer) as [string, string];
    g.ok({ type: 'player.action', playerId: cupid, actionType: 'pair', targetIds: [a, b] });
    g.until('seer.visit');
    const room = engine.targetsFor(g.state, seer, 'visit')[0]!;
    g.ok({ type: 'player.action', playerId: seer, actionType: 'visit', targetId: room });
    g.until('wolves.kill');
    expect(g.state.locations[seer]).toBe(room);
    const order: string[] = [];
    while (g.state.phase === 'night') {
      if (g.state.step?.sub === 'act') {
        order.push(g.stepId!);
        if (g.stepId!.endsWith('.return')) {
          expect(g.state.deadline! - g.now).toBe(20_000);
          expect(g.state.step.publicLabel).toBe(PRE_DAWN_LABEL);
          expect(planView(g.state).step?.label).toBe(PRE_DAWN_LABEL);
        }
      }
      g.finishSub();
    }
    expect(order.slice(-2)).toEqual(['cupid.return', 'seer.return']);
    expect(g.state.locations[seer]).toBeUndefined();
  });

  it('sans visite, pas de retour pour la Voyante', () => {
    const g = Game.started(6, { werewolf: 2, seer: 1, villager: 3 });
    const order: string[] = [];
    g.until('seer.visit');
    while (g.state.phase === 'night') {
      if (g.state.step?.sub === 'act') order.push(g.stepId!);
      g.finishSub();
    }
    expect(order).not.toContain('seer.return');
  });
});

describe('Surprise de Cupidon', () => {
  it('les amoureux ne savent qui ils aiment qu’une fois réunis ; celui qui bouge n’a que la pièce', () => {
    const g = Game.started(8, { werewolf: 2, cupid: 1, villager: 5 });
    const cupid = g.one('cupid');
    g.until('cupid.pair');
    const [a, b] = g.others(cupid) as [string, string];
    g.ok({ type: 'player.action', playerId: cupid, actionType: 'pair', targetIds: [a, b] });
    expect(g.last!.events.find((e) => e.type === 'lovers')!.visibility).toEqual({ to: 'mj' });
    const mover = roomNumber(g, a) < roomNumber(g, b) ? a : b;
    const host = mover === a ? b : a;
    const mv = playerView(engine, g.state, mover);
    const hv = playerView(engine, g.state, host);
    expect(mv.me.lover).toBeNull();
    expect(hv.me.lover).toBeNull();
    const roomName = g.state.config.rooms.find((r) => r.id === g.state.playersById[host]!.roomId)!.name;
    expect(mv.myStep!.instruction).toContain(roomName);
    expect(mv.myStep!.instruction).not.toContain(g.state.playersById[host]!.pseudo);
    expect(hv.myStep!.instruction).not.toContain(g.state.playersById[mover]!.pseudo);
    g.finishSub();
    expect(playerView(engine, g.state, mover).me.lover!.id).toBe(host);
  });
});

describe('Étape publique', () => {
  it('la clé publique ne trahit pas l’étape d’un rôle ; la TV sait quand les loups choisissent', () => {
    const g = Game.started(8, { werewolf: 2, colossus: 1, villager: 5 });
    g.until('wolves.kill');
    expect(planView(g.state).step!.scene).toBe('wolves');
    g.ok({ type: 'mj.action', actionType: 'kill', targetId: g.one('colossus') });
    expect(planView(g.state).step!.scene).toBeUndefined();
    g.until('colossus.strike');
    expect(planView(g.state).step!.key).toMatch(/:night$/);
    expect(JSON.stringify(planView(g.state))).not.toContain('colossus');
    g.until('vote');
    expect(planView(g.state).step!.key).toMatch(/:vote$/);
  });
});
