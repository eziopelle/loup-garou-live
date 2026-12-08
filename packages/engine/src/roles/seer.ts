import type { RoleDefinition } from '../definitions.js';
import { alivePlayersWithRole, occupiedRooms, player } from '../helpers.js';

export const seer: RoleDefinition = {
  id: 'seer',
  team: 'village',
  name: 'Voyante',
  description:
    'Chaque nuit, tu reçois la liste des pièces occupées et le pseudo de leur occupant. Choisis sur ton téléphone la pièce où tu vas, puis rends-y visite.',
  nightOrder: 10,
  steps: [
    {
      id: 'seer.visit',
      label: 'La Voyante choisit une pièce',
      publicLabel: 'La Voyante se réveille',
      phase: 'night',
      actors: (s) => alivePlayersWithRole(s, 'seer'),
      act: 'seer',
      input: 'player',
      instruction: () => 'Choisis la pièce où tu vas, puis rends-y visite sans bruit.',
      actionTypes: ['visit'],
      // Le choix est définitif, mais l'étape dure jusqu'au timer : elle doit avoir le temps d'y aller.
      endsWhen: 'deadline',
      targetKind: 'room',
      targets: (s, actor) =>
        occupiedRooms(s)
          .filter((r) => r.occupant.id !== actor)
          .map((r) => r.room.id),
      // Carte des lieux du MJ et des spectateurs uniquement, jamais le plan public.
      resolve: (_s, a, ctx) => ctx.setLocation(a.actorId as string, a.targetId!),
      onEnd: (s, ctx) => {
        // Fin de l'étape : la Voyante regagne sa chambre.
        for (const id of alivePlayersWithRole(s, 'seer')) ctx.setLocation(id, player(s, id).roomId!);
      },
    },
  ],
};
