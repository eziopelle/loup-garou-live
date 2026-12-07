import type { RoleDefinition } from '../definitions.js';
import { alivePlayers, alivePlayersWithRole, player, roomOf } from '../helpers.js';

export const cupid: RoleDefinition = {
  id: 'cupid',
  team: 'village',
  name: 'Cupidon',
  description:
    "La première nuit, tu désignes deux joueurs (tu peux te choisir) qui tombent amoureux. Si l'un meurt, l'autre meurt de chagrin. Si les amoureux sont un loup et un villageois, ils gagnent ensemble s'ils sont les deux derniers survivants.",
  nightOrder: 1,
  firstNightOnly: true,
  steps: [
    {
      id: 'cupid.pair',
      label: 'Cupidon désigne les amoureux',
      publicLabel: 'Cupidon se réveille',
      phase: 'night',
      actors: (s) => alivePlayersWithRole(s, 'cupid'),
      act: 'cupid',
      input: 'player',
      actionTypes: ['pair'],
      targetCount: 2,
      targets: (s) => alivePlayers(s).map((p) => p.id),
      resolve: (s, a, ctx) => {
        const [a1, a2] = a.targetIds!;
        ctx.setLovers(a1!, a2!);
        if (a.actorId !== 'mj') ctx.setRoleState(a.actorId, { pair: [a1, a2] });
        // C'est l'amoureux de la pièce au plus petit numéro qui se déplace.
        const n = (id: string) => roomOf(s, player(s, id).roomId!)?.number ?? 0;
        const [mover, host] = n(a1!) <= n(a2!) ? [a1!, a2!] : [a2!, a1!];
        ctx.pushStep({ defId: 'cupid.meet', data: { mover, host } }, 'next');
        ctx.pushStep({ defId: 'cupid.return', data: { mover } }, 'end');
      },
    },
  ],
  reactionSteps: [
    {
      id: 'cupid.meet',
      label: 'Les amoureux se retrouvent',
      phase: 'night',
      actors: (_s, d) => [d.mover as string, d.host as string],
      act: 'loversMeet',
      input: 'none',
      onStart: (s, ctx, d) => ctx.setLocation(d.mover as string, player(s, d.host as string).roomId!),
    },
    {
      id: 'cupid.return',
      label: "L'amoureux regagne sa chambre",
      publicLabel: 'La nuit se termine',
      phase: 'night',
      actors: (_s, d) => [d.mover as string],
      act: 'loversReturn',
      input: 'none',
      onEnd: (s, ctx, d) => ctx.setLocation(d.mover as string, player(s, d.mover as string).roomId!),
    },
  ],
};
