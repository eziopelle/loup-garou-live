import type { RoleDefinition } from '../definitions.js';
import { alivePlayers, alivePlayersWithRole, isWolf, lobbyWords } from '../helpers.js';

export const werewolf: RoleDefinition = {
  id: 'werewolf',
  team: 'wolves',
  name: 'Loup-garou',
  description:
    'Chaque nuit, avec les autres loups, rejoins le lieu de réunion et désigne au MJ un villageois à dévorer. Le jour, cache ton identité.',
  nightOrder: 20,
  steps: [
    {
      id: 'wolves.kill',
      label: 'Les loups choisissent leur victime',
      publicLabel: 'Les loups-garous se réveillent',
      phase: 'night',
      livingInLobby: true,
      actors: (s) => alivePlayersWithRole(s, 'werewolf'),
      act: 'wolves',
      ret: 'wolvesReturn',
      input: 'mj',
      instruction: (s) => `Descends ${lobbyWords(s).at} sans bruit et désigne ta victime au MJ, avec les autres loups.`,
      actionTypes: ['kill'],
      targets: (s) => alivePlayers(s).filter((p) => !isWolf(p)).map((p) => p.id),
      resolve: (_s, a, ctx) => ctx.markForDeath(a.targetId!, 'wolves'),
    },
  ],
};
