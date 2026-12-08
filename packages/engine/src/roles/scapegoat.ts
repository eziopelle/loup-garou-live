import type { RoleDefinition } from '../definitions.js';
import { alivePlayers } from '../helpers.js';

export const scapegoat: RoleDefinition = {
  id: 'scapegoat',
  team: 'village',
  name: 'Bouc émissaire',
  description:
    "En cas d'égalité au vote, c'est toi qui es éliminé, même si tu n'étais pas parmi les ex aequo. Avant de mourir, tu as une minute pour choisir qui pourra voter le lendemain.",
  hooks: {
    onVoteTie: (_s, self, _tied, ctx) => {
      ctx.killNow(self, 'scapegoat');
      ctx.pushStep({ defId: 'scapegoat.choose', data: { goat: self } }, 'next');
      return true;
    },
  },
  reactionSteps: [
    {
      id: 'scapegoat.choose',
      label: 'Le Bouc émissaire choisit qui votera demain',
      phase: 'reaction',
      actors: (_s, d) => [d.goat as string],
      act: 'scapegoat',
      input: 'player',
      instruction: () => 'Tu es éliminé. Coche les joueurs qui pourront voter demain.',
      actionTypes: ['allow'],
      targetCount: 'any',
      targets: (s) => alivePlayers(s).map((p) => p.id),
      resolve: (_s, a, ctx) => ctx.restrictNextVote(a.targetIds ?? []),
    },
  ],
};
