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
