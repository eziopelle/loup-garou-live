import type { RoleDefinition } from '../definitions.js';
import { player } from '../helpers.js';

export const idiot: RoleDefinition = {
  id: 'idiot',
  team: 'village',
  name: 'Idiot du village',
  description:
    "Si le village vote contre toi, ton rôle est révélé et tu survis, mais tu ne votes plus jusqu'à la fin de la partie. Tué par les loups ou la Sorcière, tu meurs normalement.",
  hooks: {
    onVoteElimination: (s, self, ctx) => {
      if (player(s, self).roleState.pardoned) return true;
      ctx.reveal(self);
      ctx.setRoleState(self, { pardoned: true });
      ctx.setCanVote(self, false);
      ctx.emit('idiot.pardoned', { playerId: self }, { to: 'all' });
      return false;
    },
  },
};
