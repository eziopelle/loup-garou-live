import type { RoleDefinition } from '../definitions.js';

export const villager: RoleDefinition = {
  id: 'villager',
  team: 'village',
  name: 'Villageois',
  description:
    "Tu n'as aucun pouvoir particulier. Le jour, discute avec les autres et vote pour éliminer celui que tu soupçonnes d'être un loup-garou.",
};
