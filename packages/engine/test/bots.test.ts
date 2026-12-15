import { describe, expect, it } from 'vitest';
import { BOT_NAMES, botMove, createGame } from '../src/index.js';
import { Game, engine, rooms } from './helpers.js';
import { rng } from './bot.js';

/** Une partie où tous les joueurs sont des robots, sauf `humans`. */
function botGame(n: number, roleCounts: Record<string, number>, seed: number) {
  const g = new Game(createGame({ id: 'g1', code: 'ABCDEF' }));
  for (let i = 0; i < n; i++) g.ok({ type: 'player.join', playerId: `b${i + 1}`, pseudo: BOT_NAMES[i]!, bot: true });
  g.ok({ type: 'mj.config', config: { rooms: rooms(n), roleCounts } });
  g.ok({ type: 'mj.start', seed });
  return g;
}
const playBots = (g: Game, random: () => number) => {
  for (let i = 0; i < 100; i++) {
    const cmd = botMove(engine, g.state, random);
    if (!cmd) return;
    g.ok(cmd);
  }
  throw new Error('Les robots tournent en rond');
};

describe('Mode essai : robots', () => {
  it('le joueur fictif est marqué comme robot', () => {
    const g = botGame(6, { werewolf: 1, seer: 1, villager: 4 }, 1);
    expect(g.state.playersById.b1!.bot).toBe(true);
  });

  it('les robots votent tous dès l’ouverture du vote : il ne reste que 15 s', () => {
    const g = botGame(6, { werewolf: 1, seer: 1, villager: 4 }, 3);
    g.until('vote');
    playBots(g, rng(5).next);
    const v = g.state.vote;
    if (g.stepId === 'vote') {
      expect(Object.keys(v!.ballots)).toHaveLength(v!.voters.length);
      expect(g.state.deadline! - g.now).toBe(15_000);
    }
  });

  it('des parties entièrement jouées par des robots vont jusqu’au bout, sans commande refusée', () => {
    const comps: Record<string, number>[] = [
      { werewolf: 2, seer: 1, witch: 1, hunter: 1, cupid: 1, villager: 2 },
      { werewolf: 2, guard: 1, fox: 1, colossus: 1, scapegoat: 1, villager: 2 },
      { werewolf: 2, sister: 2, maid: 1, idiot: 1, elder: 1, 'bear-tamer': 1, angel: 1, villager: 1 },
    ];
    for (let seed = 1; seed <= 60; seed++) {
      const comp = comps[seed % comps.length]!;
      const n = Object.values(comp).reduce((a, b) => a + b, 0);
      const g = botGame(n, comp, seed);
      const r = rng(seed * 7);
      for (let i = 0; i < 400 && g.state.status === 'running'; i++) {
        playBots(g, r.next);
        if (g.state.status !== 'running') break;
        g.finishSub();
      }
      expect(g.state.status, `graine ${seed}`).toBe('over');
    }
  });
});
