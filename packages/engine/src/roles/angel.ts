import type { RoleDefinition } from '../definitions.js';

export const angel: RoleDefinition = {
  id: 'angel',
  team: 'solo',
  name: 'Ange',
  description:
    "Si le village t'élimine au premier vote de la partie, tu gagnes seul et la partie s'arrête. Sinon, tu deviens un simple villageois.",
  hooks: {
    onDeath: (s, _self, cause, ctx) => {
      if (cause === 'vote' && s.dayNumber === 1) ctx.declareWinner('angel');
    },
  },
};
