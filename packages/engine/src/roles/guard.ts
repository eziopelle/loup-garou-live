import type { RoleDefinition } from '../definitions.js';
import { alivePlayersWithRole, occupiedRooms, roleStateOf } from '../helpers.js';

type GuardState = { protectedId: string; protectedRoom: string; night: number };

/** Salvateur : protège chaque nuit une pièce contre l'attaque des loups. */
export const guard: RoleDefinition = {
  id: 'guard',
  team: 'village',
  name: 'Salvateur',
  description:
    "Chaque nuit, avant les loups, tu choisis sur ton téléphone une pièce à protéger, sans quitter ta chambre. Si les loups désignent son occupant, il survit. Tu peux protéger ta propre pièce, mais jamais la même pièce deux nuits de suite. Ta protection n'arrête que les loups : pas la potion de la Sorcière.",
  nightOrder: 15,
  steps: [
    {
      id: 'guard.protect',
      label: 'Le Salvateur protège une pièce',
      publicLabel: 'Le Salvateur se réveille',
      phase: 'night',
      actors: (s) => alivePlayersWithRole(s, 'guard'),
      act: 'guard',
      input: 'player',
      instruction: () => 'Choisis la pièce que tu protèges cette nuit. Reste dans ta chambre.',
      actionTypes: ['protect'],
      targetKind: 'room',
      targets: (s, actor) => {
        // Interdit : la pièce protégée la nuit précédente (une nuit sautée lève l'interdiction).
        const st = actor === 'mj' ? {} : roleStateOf<GuardState>(s, actor);
        const last = st.night === s.nightNumber - 1 ? st.protectedRoom : undefined;
        return occupiedRooms(s)
          .map((r) => r.room.id)
          .filter((id) => id !== last);
      },
      resolve: (s, a, ctx) => {
        const occ = occupiedRooms(s).find((r) => r.room.id === a.targetId);
        const guardId = a.actorId === 'mj' ? alivePlayersWithRole(s, 'guard')[0] : a.actorId;
        if (!occ || !guardId) return;
        ctx.setRoleState(guardId, { protectedId: occ.occupant.id, protectedRoom: occ.room.id, night: s.nightNumber });
        ctx.emit('guard.protect', { guardId, playerId: occ.occupant.id, roomId: occ.room.id }, { to: 'mj' });
      },
    },
  ],
  hooks: {
    onAnyNightKill: (s, self, victim, cause, ctx) => {
      if (cause !== 'wolves' || s.flags.villagePowersLost) return false;
      const st = roleStateOf<GuardState>(s, self);
      if (st.night !== s.nightNumber || st.protectedId !== victim) return false;
      ctx.emit('guard.saved', { guardId: self, playerId: victim }, { to: 'mj' });
      return true;
    },
  },
};
