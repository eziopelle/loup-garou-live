import { PRE_DAWN_LABEL, type RoleDefinition } from '../definitions.js';
import { alivePlayersWithRole, occupiedRooms, player, roomOf } from '../helpers.js';

export const seer: RoleDefinition = {
  id: 'seer',
  team: 'village',
  name: 'Voyante',
  description:
    'Chaque nuit, tu reçois la liste des pièces occupées et le pseudo de leur occupant. Choisis sur ton téléphone la pièce où tu vas, puis rends-y visite et restes-y. Juste avant le lever du jour, tu as 30 secondes pour regagner ta pièce.',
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
      instruction: () => 'Choisis la pièce où tu vas, puis rends-y visite sans bruit et restes-y : tu regagneras ta pièce juste avant le lever du jour.',
      actionTypes: ['visit'],
      // Le choix est définitif, mais l'étape dure jusqu'au timer : elle doit avoir le temps d'y aller.
      endsWhen: 'deadline',
      targetKind: 'room',
      targets: (s, actor) =>
        occupiedRooms(s)
          .filter((r) => r.occupant.id !== actor)
          .map((r) => r.room.id),
      // Carte des lieux du MJ et des spectateurs uniquement, jamais le plan public.
      resolve: (s, a, ctx) => {
        const seerId = a.actorId === 'mj' ? alivePlayersWithRole(s, 'seer')[0] : a.actorId;
        if (!seerId) return;
        ctx.setLocation(seerId, a.targetId!);
        // Elle reste dans la pièce visitée et la quitte juste avant l'aube (après l'amoureux, la première nuit).
        ctx.pushStep({ defId: 'seer.return', data: { seer: seerId } }, 'end');
      },
    },
  ],
  reactionSteps: [
    {
      id: 'seer.return',
      label: 'La Voyante regagne sa pièce',
      publicLabel: PRE_DAWN_LABEL,
      phase: 'night',
      actors: (_s, d) => [d.seer as string],
      act: 'seerReturn',
      input: 'none',
      instruction: (s, actor) => `Regagne ta pièce sans bruit : ${roomOf(s, player(s, actor).roomId!)?.name ?? ''}.`,
      onEnd: (s, ctx, d) => ctx.setLocation(d.seer as string, player(s, d.seer as string).roomId!),
    },
  ],
};
