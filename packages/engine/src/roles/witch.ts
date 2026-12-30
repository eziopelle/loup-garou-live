import type { RoleDefinition } from '../definitions.js';
import { alivePlayers, alivePlayersWithRole, markedForDeath, roleStateOf, lobbyWords } from '../helpers.js';

type WitchState = { lifeUsed: boolean; deathUsed: boolean };

export const witch: RoleDefinition = {
  id: 'witch',
  team: 'village',
  name: 'Sorcière',
  description:
    'Tu as deux potions, chacune utilisable une fois par partie : la potion de vie sauve la victime des loups, la potion de mort tue le joueur de ton choix. Tu peux utiliser les deux la même nuit. Le MJ te montre la victime au lieu de réunion.',
  nightOrder: 30,
  steps: [
    {
      // Étape maintenue même sans potion (règle de base : elle est réveillée chaque nuit).
      id: 'witch.potions',
      label: 'La Sorcière peut utiliser ses potions',
      publicLabel: 'La Sorcière se réveille',
      phase: 'night',
      livingInLobby: true,
      actors: (s) => alivePlayersWithRole(s, 'witch'),
      act: 'witch',
      ret: 'witchReturn',
      input: 'mj',
      instruction: (s) => `Descends ${lobbyWords(s).at} sans bruit : le MJ te montre la victime des loups et note tes potions.`,
      actionTypes: ['save', 'kill'],
      targets: (s, _actor, type) => {
        const witches = alivePlayersWithRole(s, 'witch');
        const w = witches[0] ? roleStateOf<WitchState>(s, witches[0]) : {};
        if (type === 'save') return w.lifeUsed ? [] : markedForDeath(s, { savableOnly: true });
        if (type === 'kill') return w.deathUsed ? [] : alivePlayers(s).map((p) => p.id);
        return [];
      },
      resolve: (s, a, ctx) => {
        const witchId = alivePlayersWithRole(s, 'witch')[0];
        if (!witchId) return;
        if (a.type === 'save') {
          ctx.save(a.targetId!);
          ctx.setRoleState(witchId, { lifeUsed: true });
        }
        if (a.type === 'kill') {
          ctx.markForDeath(a.targetId!, 'witch');
          ctx.setRoleState(witchId, { deathUsed: true });
        }
      },
    },
  ],
};
