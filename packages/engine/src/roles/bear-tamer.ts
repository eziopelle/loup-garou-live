import type { RoleDefinition } from '../definitions.js';
import { isWolf, occupiedRooms, player } from '../helpers.js';

export const bearTamer: RoleDefinition = {
  id: 'bear-tamer',
  team: 'village',
  name: "Montreur d'ours",
  description:
    "Chaque matin, si l'un de tes voisins est un loup-garou, le MJ grogne sur l'écran de la TV. Tes voisins sont les joueurs vivants des pièces de numéro juste avant et juste après le tien (les pièces vides sont sautées, et la dernière pièce est voisine de la première).",
  hooks: {
    onDawn: (s, self, ctx) => {
      if (s.flags.villagePowersLost) return;
      const rooms = occupiedRooms(s);
      const i = rooms.findIndex((r) => r.occupant.id === self);
      if (i < 0 || rooms.length < 2) return;
      const n = rooms.length;
      const neighbours = new Set([rooms[(i - 1 + n) % n]!.occupant, rooms[(i + 1) % n]!.occupant]);
      neighbours.delete(player(s, self));
      const growl = [...neighbours].some(isWolf);
      if (growl) ctx.emit('bear.growl', {}, { to: 'all' });
    },
  },
};
