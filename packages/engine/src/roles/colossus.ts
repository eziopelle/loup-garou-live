import type { RoleDefinition } from '../definitions.js';
import { alivePlayers, isWolf, lobbyWords } from '../helpers.js';

/** « Costaud » : le Colosse, adapté à la maison. */
export const colossus: RoleDefinition = {
  id: 'colossus',
  team: 'village',
  name: 'Costaud',
  description:
    "Si les loups-garous te tuent, tu l'apprends à la fin de leur tour. Ton téléphone te montre les pièces des loups encore en vie : tu as une minute pour en choisir une et y entrer. Le loup de cette pièce meurt avec toi. Vous descendez ensuite tous les deux au lieu de réunion.",
  hooks: {
    onNightKill: (s, self, cause, ctx) => {
      if (cause !== 'wolves' || s.flags.villagePowersLost) return 'keep';
      ctx.pushStep({ defId: 'colossus.strike', data: { colossus: self } }, 'next');
      return 'final';
    },
  },
  reactionSteps: [
    {
      id: 'colossus.strike',
      label: 'Le Costaud emporte un loup',
      publicLabel: 'La nuit continue',
      phase: 'night',
      livingInLobby: true,
      actors: (_s, d) => [d.colossus as string],
      act: 'colossus',
      ret: 'colossusReturn',
      input: 'player',
      instruction: (s) => `Les loups t’ont tué. Choisis la pièce d’un loup et entres-y : il meurt avec toi. Vous descendrez ensuite tous les deux ${lobbyWords(s).at}.`,
      actionTypes: ['strike'],
      targetKind: 'room',
      targets: (s) => [...new Set(alivePlayers(s).filter(isWolf).map((p) => p.roomId!))],
      resolve: (s, a, ctx, d) => {
        const wolf = alivePlayers(s).find((p) => isWolf(p) && p.roomId === a.targetId);
        ctx.setLocation(d.colossus as string, a.targetId!);
        if (wolf) {
          ctx.markForDeath(wolf.id, 'colossus', { final: true });
          d.victim = wolf.id;
        }
      },
      onEnd: (s, ctx, d) => {
        // Les deux morts descendent au salon.
        const salon = s.config.rooms.find((r) => r.isLobby);
        if (!salon) return;
        ctx.setLocation(d.colossus as string, salon.id);
        if (d.victim) ctx.setLocation(d.victim as string, salon.id);
      },
    },
  ],
};
