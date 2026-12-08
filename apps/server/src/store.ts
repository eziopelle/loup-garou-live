import type { GameEvent, GameState } from '@lg/engine';

/** Persistance d'une partie. Implémentée par SQLite (Durable Object) et en mémoire (tests). */
export interface Store {
  getMeta(key: string): string | null;
  setMeta(key: string, value: string): void;
  loadState(): GameState | null;
  saveState(state: GameState): void;
  appendEvents(events: GameEvent[]): void;
  /** Journal complet de la partie, dans l'ordre. */
  events(): GameEvent[];
  addPlayer(id: string, token: string, photo: string | null): void;
  removePlayer(id: string): void;
  playerByToken(token: string): string | null;
  photo(id: string): string | null;
  deleteAll(): void;
}

export class MemoryStore implements Store {
  meta = new Map<string, string>();
  state: GameState | null = null;
  log: GameEvent[] = [];
  players = new Map<string, { token: string; photo: string | null }>();
  getMeta(k: string) {
    return this.meta.get(k) ?? null;
  }
  setMeta(k: string, v: string) {
    this.meta.set(k, v);
  }
  loadState() {
    return this.state ? structuredClone(this.state) : null;
  }
  saveState(s: GameState) {
    this.state = structuredClone(s);
  }
  appendEvents(e: GameEvent[]) {
    this.log.push(...structuredClone(e));
  }
  events() {
    return structuredClone(this.log);
  }
  addPlayer(id: string, token: string, photo: string | null) {
    this.players.set(id, { token, photo });
  }
  removePlayer(id: string) {
    this.players.delete(id);
  }
  playerByToken(token: string) {
    for (const [id, p] of this.players) if (p.token === token) return id;
    return null;
  }
  photo(id: string) {
    return this.players.get(id)?.photo ?? null;
  }
  deleteAll() {
    this.meta.clear();
    this.state = null;
    this.log = [];
    this.players.clear();
  }
}

/** Stockage SQLite intégré au Durable Object (une base par partie). */
export class SqlStore implements Store {
  constructor(private sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
    sql.exec(
      `CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY, type TEXT NOT NULL, payload TEXT NOT NULL, at INTEGER NOT NULL, visibility TEXT NOT NULL)`,
    );
    sql.exec(`CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, photo TEXT)`);
  }
  getMeta(key: string) {
    const rows = this.sql.exec<{ value: string }>('SELECT value FROM meta WHERE key = ?', key).toArray();
    return rows[0]?.value ?? null;
  }
  setMeta(key: string, value: string) {
    this.sql.exec('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);
  }
  loadState() {
    const raw = this.getMeta('state');
    return raw ? (JSON.parse(raw) as GameState) : null;
  }
  saveState(state: GameState) {
    this.setMeta('state', JSON.stringify(state));
  }
  appendEvents(events: GameEvent[]) {
    for (const e of events) {
      this.sql.exec(
        'INSERT OR REPLACE INTO events (seq, type, payload, at, visibility) VALUES (?, ?, ?, ?, ?)',
        e.seq,
        e.type,
        JSON.stringify(e.payload),
        e.at,
        JSON.stringify(e.visibility),
      );
    }
  }
  events() {
    return this.sql
      .exec<{ seq: number; type: string; payload: string; at: number; visibility: string }>(
        'SELECT seq, type, payload, at, visibility FROM events ORDER BY seq',
      )
      .toArray()
      .map((r) => ({ seq: r.seq, type: r.type, payload: JSON.parse(r.payload), at: r.at, visibility: JSON.parse(r.visibility) }));
  }
  addPlayer(id: string, token: string, photo: string | null) {
    this.sql.exec('INSERT INTO players (id, token, photo) VALUES (?, ?, ?)', id, token, photo);
  }
  removePlayer(id: string) {
    this.sql.exec('DELETE FROM players WHERE id = ?', id);
  }
  playerByToken(token: string) {
    const rows = this.sql.exec<{ id: string }>('SELECT id FROM players WHERE token = ?', token).toArray();
    return rows[0]?.id ?? null;
  }
  photo(id: string) {
    const rows = this.sql.exec<{ photo: string | null }>('SELECT photo FROM players WHERE id = ?', id).toArray();
    return rows[0]?.photo ?? null;
  }
  deleteAll() {
    this.sql.exec('DELETE FROM meta');
    this.sql.exec('DELETE FROM events');
    this.sql.exec('DELETE FROM players');
  }
}
