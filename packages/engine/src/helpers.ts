import type { GameState, Player, PlayerId, Room, RoomId } from './types.js';

export const allPlayers = (s: GameState): Player[] => s.players.map((id) => s.playersById[id]!);
export const alivePlayers = (s: GameState): Player[] => allPlayers(s).filter((p) => p.alive);
export const alivePlayersWithRole = (s: GameState, roleId: string): PlayerId[] =>
  alivePlayers(s)
    .filter((p) => p.roleId === roleId)
    .map((p) => p.id);
export const player = (s: GameState, id: PlayerId): Player => {
  const p = s.playersById[id];
  if (!p) throw new Error(`Joueur inconnu : ${id}`);
  return p;
};
export const isWolf = (p: Player): boolean => p.roleId === 'werewolf';

export const bedrooms = (s: GameState): Room[] =>
  s.config.rooms.filter((r) => !r.isLobby).sort((a, b) => a.number - b.number);
export const lobbyRoom = (s: GameState): Room | undefined => s.config.rooms.find((r) => r.isLobby);

const FEMININE = /^(biblioth[èe]que|salle|cuisine|chambre|cave|v[ée]randa|souillarde|fromagerie|pi[èe]ce|terrasse|grange|cour|buanderie|mezzanine|maison)$/i;
const MASCULINE = /^(salon|bureau|boudoir|grenier|s[ée]jour|jardin|garage|palier|couloir|hall|sous-sol|dressing|placard)$/i;
/**
 * Le lieu de réunion dans une phrase : « à la bibliothèque », « de la bibliothèque », « la bibliothèque ».
 * Un nom dont on ne connaît pas le genre donne « au lieu de réunion (Nom) », toujours correct.
 */
export function placeWords(name = 'Salon'): { at: string; of: string; the: string } {
  const n = name.trim();
  const first = n.split(/\s+/)[0] ?? '';
  const low = n.charAt(0).toLowerCase() + n.slice(1);
  if (FEMININE.test(first)) return { at: `à la ${low}`, of: `de la ${low}`, the: `la ${low}` };
  if (MASCULINE.test(first)) return { at: `au ${low}`, of: `du ${low}`, the: `le ${low}` };
  return { at: `au lieu de réunion (${n})`, of: `du lieu de réunion (${n})`, the: `le lieu de réunion (${n})` };
}
export const lobbyWords = (s: GameState) => placeWords(lobbyRoom(s)?.name);
export const roomOf = (s: GameState, id: RoomId): Room | undefined => s.config.rooms.find((r) => r.id === id);

/** Chambres occupées par un joueur vivant, triées par numéro. */
export const occupiedRooms = (s: GameState): { room: Room; occupant: Player }[] =>
  bedrooms(s)
    .map((room) => ({ room, occupant: alivePlayers(s).find((p) => p.roomId === room.id) }))
    .filter((x): x is { room: Room; occupant: Player } => x.occupant !== undefined);

export const markedForDeath = (s: GameState, opts: { savableOnly?: boolean } = {}): PlayerId[] =>
  s.pendingDeaths.filter((d) => !opts.savableOnly || !d.final).map((d) => d.playerId);

export const roleStateOf = <T extends Record<string, unknown>>(s: GameState, id: PlayerId): Partial<T> =>
  player(s, id).roleState as Partial<T>;

/**
 * Pièces consécutives autour d'une chambre occupée : celle d'avant, elle-même et celle d'après, dans
 * l'ordre des numéros. Les pièces vides sont sautées et la dernière pièce est voisine de la première.
 */
export const roomsAround = (s: GameState, roomId: RoomId): { room: Room; occupant: Player }[] => {
  const rooms = occupiedRooms(s);
  const i = rooms.findIndex((r) => r.room.id === roomId);
  if (i < 0) return [];
  const n = rooms.length;
  const picked = [rooms[(i - 1 + n) % n]!, rooms[i]!, rooms[(i + 1) % n]!];
  return picked.filter((r, k) => picked.findIndex((x) => x.room.id === r.room.id) === k);
};
