import type { Engine } from './engine.js';
import type { Command, GameState, PlayerId } from './types.js';

/** Prénoms des joueurs fictifs du mode essai. */
export const BOT_NAMES = ['Ada', 'Basile', 'Capucine', 'Désiré', 'Eugénie', 'Fernand', 'Gaston', 'Hortense', 'Isidore', 'Joséphine', 'Léon', 'Mireille', 'Népomucène', 'Odette', 'Prosper', 'Rosalie', 'Sidonie', 'Théodule', 'Ursule', 'Victorin'];

/**
 * Mode essai : la prochaine commande qu'un joueur fictif doit jouer maintenant, ou null.
 * Les robots votent et agissent au hasard, tout de suite. Les étapes « MJ » (loups, Sorcière)
 * ne sont jouées par les robots que si tous les acteurs sont des robots ; sinon le MJ saisit.
 * Fonction pure : le hasard vient de `random`.
 */
export function botMove(engine: Engine, s: GameState, random: () => number): Command | null {
  if (s.status !== 'running' || s.pausedRemaining !== null || !s.step) return null;
  const st = s.step;
  const isBot = (id: PlayerId) => s.playersById[id]?.bot === true;
  const pick = <T>(arr: T[]): T => arr[Math.floor(random() * arr.length)]!;
  const shuffled = <T>(arr: T[]): T[] => arr.map((x) => ({ x, k: random() })).sort((a, b) => a.k - b.k).map((o) => o.x);

  if (st.defId === 'vote') {
    const v = s.vote;
    const open = st.sub === (st.returnDuration > 0 ? 'return' : 'act');
    if (!v || !open) return null;
    for (const id of v.voters) {
      const p = s.playersById[id];
      if (!p || !isBot(id) || !p.alive || !p.canVote || v.ballots[id] !== undefined) continue;
      const choices = v.candidates.filter((c) => c !== id && s.playersById[c]?.alive);
      return { type: 'player.vote', playerId: id, targetId: choices.length ? pick(choices) : null };
    }
    return null;
  }
  if (st.sub !== 'act') return null;
  const def = engine.stepDef(s);
  const count = def?.targetCount ?? 1;

  if (st.input === 'player') {
    for (const actor of st.actors) {
      if (!isBot(actor) || !s.playersById[actor]) continue;
      // La Servante robot ne prend jamais le rôle de l'éliminé (trop déroutant en essai).
      const types = engine.availableActionTypes(s, actor).filter((t) => t !== 'take');
      const type = types[0];
      if (!type) continue;
      const targets = engine.targetsFor(s, actor, type);
      if (count === 1) return { type: 'player.action', playerId: actor, actionType: type, targetId: pick(targets) };
      const n = count === 'any' ? 1 + Math.floor(random() * targets.length) : count;
      if (targets.length < n) continue;
      return { type: 'player.action', playerId: actor, actionType: type, targetIds: shuffled(targets).slice(0, n) };
    }
    return null;
  }

  if (st.input === 'mj' && st.actors.length > 0 && st.actors.every(isBot)) {
    const types = engine.availableActionTypes(s, 'mj');
    if (st.defId === 'witch.potions') {
      // Sorcière robot : une chance sur trois d'utiliser chaque potion, puis elle termine.
      for (const t of types) if (random() < 1 / 3) return { type: 'mj.action', actionType: t, targetId: pick(engine.targetsFor(s, 'mj', t)) };
      return { type: 'mj.action', actionType: 'done' };
    }
    const type = types[0];
    if (!type) return { type: 'mj.action', actionType: 'done' };
    return { type: 'mj.action', actionType: type, targetId: pick(engine.targetsFor(s, 'mj', type)) };
  }
  return null;
}
