import type { RoleDefinition } from '../definitions.js';
import { player } from '../helpers.js';

/** « Vieille branche » : l'Ancien de la règle de base. */
export const elder: RoleDefinition = {
  id: 'elder',
  team: 'village',
  name: 'Vieille branche',
  description:
    "Tu survis à la première attaque des loups-garous ; la deuxième te tue. Mais si le village t'élimine au vote, tous les villageois perdent leurs pouvoirs jusqu'à la fin de la partie.",
  hooks: {
    onNightKill: (s, self, cause, ctx) => {
      if (cause !== 'wolves' || player(s, self).roleState.shieldUsed) return 'keep';
      ctx.setRoleState(self, { shieldUsed: true });
      ctx.emit('elder.shield', { playerId: self }, { to: 'mj' });
      return 'cancel';
    },
    onDeath: (_s, _self, cause, ctx) => {
      if (cause === 'vote') ctx.loseVillagePowers();
    },
  },
};
