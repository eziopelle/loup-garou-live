import type { RoleDefinition } from '../definitions.js';
import { alivePlayersWithRole } from '../helpers.js';

export const sister: RoleDefinition = {
  id: 'sister',
  team: 'village',
  name: 'Sœur jumelle',
  description:
    "Tu connais dès le début ta sœur jumelle et sa pièce. Chaque nuit, vous pouvez vous retrouver pendant deux minutes pour vous concerter.",
  nightOrder: 40,
  exactCount: 2,
  steps: [
    {
      id: 'sisters.meet',
      label: 'Les Sœurs jumelles peuvent se retrouver',
      publicLabel: 'Les Sœurs jumelles se réveillent',
      phase: 'night',
      actors: (s) => {
        const alive = alivePlayersWithRole(s, 'sister');
        return alive.length >= 2 ? alive : [];
      },
      act: 'sisters',
      input: 'none',
    },
  ],
};
