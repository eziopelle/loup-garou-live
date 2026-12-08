import type { RoleDefinition } from '../definitions.js';
import { alivePlayers, isWolf, occupiedRooms, player, roomsAround } from '../helpers.js';

type FoxState = { lost: boolean; sniff: { night: number; rooms: string[]; found: boolean } };

/** Renard : flaire trois pièces consécutives. S'il ne trouve aucun loup, il perd son flair. */
export const fox: RoleDefinition = {
  id: 'fox',
  team: 'village',
  name: 'Renard',
  description:
    "Chaque nuit, tu choisis sur ton téléphone une pièce, sans quitter ta chambre : tu flaires cette pièce et ses deux voisines (celle de numéro juste avant et juste après, les pièces vides sont sautées, la dernière est voisine de la première). Ton téléphone te dit s'il y a au moins un loup parmi elles, sans dire lequel. Si tu ne flaires aucun loup, tu perds ton flair pour le reste de la partie.",
  nightOrder: 12,
  steps: [
    {
      id: 'fox.sniff',
      label: 'Le Renard flaire trois pièces',
      publicLabel: 'Le Renard se réveille',
      phase: 'night',
      actors: (s) => alivePlayers(s).filter((p) => p.roleId === 'fox' && !p.roleState.lost).map((p) => p.id),
      act: 'fox',
      input: 'player',
      instruction: () => 'Choisis une pièce : tu flaires cette pièce et ses deux voisines. Reste dans ta chambre.',
      actionTypes: ['sniff'],
      // L'étape dure jusqu'au timer : le Renard a le temps de lire son résultat, et sa vitesse ne trahit rien.
      endsWhen: 'deadline',
      targetKind: 'room',
      targets: (s, actor) =>
        occupiedRooms(s)
          .filter((r) => r.occupant.id !== actor)
          .map((r) => r.room.id),
      resolve: (s, a, ctx) => {
        const foxId = a.actorId === 'mj' ? s.step?.actors[0] : a.actorId;
        if (!foxId) return;
        const group = roomsAround(s, a.targetId!);
        const found = group.some((r) => isWolf(r.occupant));
        const patch: Partial<FoxState> = { sniff: { night: s.nightNumber, rooms: group.map((r) => r.room.id), found } };
        if (!found) patch.lost = true;
        ctx.setRoleState(foxId, patch);
        ctx.emit('fox.sniff', { foxId, rooms: group.map((r) => r.room.id), found }, { to: 'mj' });
        if (!found) ctx.emit('fox.lost', { foxId: player(s, foxId).id }, { to: 'mj' });
      },
    },
  ],
};
