import type { RoleDefinition } from '../definitions.js';
import { alivePlayers } from '../helpers.js';

export const hunter: RoleDefinition = {
  id: 'hunter',
  team: 'village',
  name: 'Chasseur',
  description:
    "Quand tu meurs, tu as une minute pour tirer sur un joueur encore en vie : il meurt avec toi. Si tu meurs la nuit, tu tires à l'aube, juste après l'annonce de ta mort.",
  hooks: {
    onDeath: (s, self, _cause, ctx) => {
      if (s.flags.villagePowersLost) return;
      ctx.pushStep({ defId: 'hunter.shoot', data: { hunter: self } }, 'next');
    },
  },
  reactionSteps: [
    {
      id: 'hunter.shoot',
      label: 'Le Chasseur tire',
      phase: 'reaction',
      actors: (_s, d) => [d.hunter as string],
      act: 'hunter',
      input: 'player',
      instruction: () => 'Tu es mort. Tire sur un joueur encore en vie : il meurt avec toi.',
      actionTypes: ['shoot'],
      targets: (s, actor) => alivePlayers(s).filter((p) => p.id !== actor).map((p) => p.id),
      resolve: (_s, a, ctx) => ctx.killNow(a.targetId!, 'hunter'),
    },
  ],
};
