import type { RoleDefinition } from '../definitions.js';
import { player } from '../helpers.js';

export const maid: RoleDefinition = {
  id: 'maid',
  team: 'village',
  name: 'Servante dévouée',
  description:
    "Quand un joueur est éliminé par le vote, tu as quelques secondes avant la révélation pour te dévoiler et prendre son rôle. Son rôle reste alors caché aux autres, et tu reçois son explication.",
  revealWindow: {
    actionType: 'take',
    apply: (s, self, eliminated, ctx) => {
      const role = player(s, eliminated).roleId!;
      ctx.setPublicTag(self, 'maid');
      ctx.changeRole(self, role);
      ctx.emit('maid.took', { playerId: self, eliminatedId: eliminated }, { to: 'all' });
      return { hideRole: true };
    },
  },
};
