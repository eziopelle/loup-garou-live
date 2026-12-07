import { createEngine, createGame, type Command, type GameState, type Result, type Room } from '../src/index.js';

export const engine = createEngine();

export function rooms(n: number): Room[] {
  return [
    { id: 'salon', name: 'Salon', number: 0, isLobby: true },
    ...Array.from({ length: n }, (_, i) => ({ id: `r${i + 1}`, name: `Chambre ${i + 1}`, number: i + 1, isLobby: false })),
  ];
}

/** Petit harnais : garde l'état et l'horloge, applique les commandes. */
export class Game {
  state: GameState;
  now = 1_000_000;
  last: Result | null = null;
  constructor(state: GameState) {
    this.state = state;
  }
  static lobby(nPlayers: number, roleCounts: Record<string, number>, nRooms = nPlayers): Game {
    const g = new Game(createGame({ id: 'g1', code: 'ABCDEF' }));
    for (let i = 0; i < nPlayers; i++) g.ok({ type: 'player.join', playerId: `p${i + 1}`, pseudo: `Joueur${i + 1}` });
    g.ok({ type: 'mj.config', config: { rooms: rooms(nRooms), roleCounts } });
    return g;
  }
  static started(nPlayers: number, roleCounts: Record<string, number>, seed = 42): Game {
    const g = Game.lobby(nPlayers, roleCounts);
    g.ok({ type: 'mj.start', seed });
    return g;
  }
  send(cmd: Command): Result {
    this.last = engine.reduce(this.state, cmd, this.now);
    this.state = this.last.state;
    return this.last;
  }
  ok(cmd: Command): Result {
    const r = this.send(cmd);
    if (r.error) throw new Error(`${cmd.type} refusée : ${r.error.code} ${r.error.message}`);
    return r;
  }
  err(cmd: Command): string {
    const r = this.send(cmd);
    if (!r.error) throw new Error(`${cmd.type} aurait dû être refusée`);
    return r.error.code;
  }
  /** Avance l'horloge de `ms`. */
  wait(ms: number): Result {
    this.now += ms;
    this.last = engine.tick(this.state, this.now);
    this.state = this.last.state;
    return this.last;
  }
  /** Avance jusqu'à la fin de la sous-étape en cours. */
  finishSub(): Result {
    if (this.state.deadline === null) throw new Error('Pas de deadline');
    return this.wait(this.state.deadline - this.now);
  }
  /** Avance jusqu'au début d'une étape donnée (au plus 200 sous-étapes). */
  until(defId: string): void {
    for (let i = 0; i < 200; i++) {
      if (this.state.step?.defId === defId && this.state.step.sub === 'act') return;
      if (this.state.status !== 'running') throw new Error(`Partie finie avant ${defId}`);
      this.finishSub();
    }
    throw new Error(`Étape ${defId} jamais atteinte`);
  }
  get stepId() {
    return this.state.step?.defId ?? null;
  }
  withRole(roleId: string): string[] {
    return this.state.players.filter((id) => this.state.playersById[id]!.roleId === roleId);
  }
  one(roleId: string): string {
    const r = this.withRole(roleId)[0];
    if (!r) throw new Error(`Aucun ${roleId}`);
    return r;
  }
  alive(id: string) {
    return this.state.playersById[id]!.alive;
  }
  others(...exclude: string[]) {
    return this.state.players.filter((id) => !exclude.includes(id) && this.alive(id));
  }
  /** Tout le monde vote pour `target`. */
  everyoneVotes(target: string | null) {
    for (const v of this.state.vote!.voters) this.ok({ type: 'player.vote', playerId: v, targetId: target });
  }
}
