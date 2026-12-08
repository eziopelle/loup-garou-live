import type { RoleDefinition } from '../definitions.js';
import { angel } from './angel.js';
import { bearTamer } from './bear-tamer.js';
import { colossus } from './colossus.js';
import { cupid } from './cupid.js';
import { elder } from './elder.js';
import { fox } from './fox.js';
import { guard } from './guard.js';
import { hunter } from './hunter.js';
import { idiot } from './idiot.js';
import { littleGirl } from './little-girl.js';
import { maid } from './maid.js';
import { scapegoat } from './scapegoat.js';
import { seer } from './seer.js';
import { sister } from './sister.js';
import { villager } from './villager.js';
import { werewolf } from './werewolf.js';
import { witch } from './witch.js';

/** Ajouter un rôle = ajouter un fichier et l'inscrire ici. */
export const ALL_ROLES: RoleDefinition[] = [
  villager,
  werewolf,
  seer,
  witch,
  littleGirl,
  cupid,
  hunter,
  scapegoat,
  idiot,
  elder,
  colossus,
  bearTamer,
  angel,
  maid,
  sister,
  guard,
  fox,
];

export { angel, bearTamer, colossus, cupid, elder, fox, guard, hunter, idiot, littleGirl, maid, scapegoat, seer, sister, villager, werewolf, witch };
