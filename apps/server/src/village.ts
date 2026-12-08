import { MAX_PHOTO_CHARS } from './protocol.js';

/**
 * Le registre du village : les comptes des habitués (prénom + photo), gardés d'une partie à l'autre.
 * Un seul registre pour toute l'app (un Durable Object nommé « village »).
 */
export interface Account {
  id: string;
  name: string;
  photo: string | null;
  createdAt: number;
}

export interface AccountStore {
  list(): Account[];
  get(id: string): Account | null;
  byName(name: string): Account | null;
  put(a: Account): void;
  remove(id: string): void;
}

export class MemoryAccounts implements AccountStore {
  rows = new Map<string, Account>();
  list() {
    return [...this.rows.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }
  get(id: string) {
    return this.rows.get(id) ?? null;
  }
  byName(name: string) {
    return this.list().find((a) => sameName(a.name, name)) ?? null;
  }
  put(a: Account) {
    this.rows.set(a.id, { ...a });
  }
  remove(id: string) {
    this.rows.delete(id);
  }
}

export class SqlAccounts implements AccountStore {
  constructor(private sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, photo TEXT, created_at INTEGER NOT NULL)`);
  }
  private map = (r: { id: string; name: string; photo: string | null; created_at: number }): Account => ({ id: r.id, name: r.name, photo: r.photo, createdAt: r.created_at });
  list() {
    return this.sql
      .exec<{ id: string; name: string; photo: string | null; created_at: number }>('SELECT id, name, photo, created_at FROM accounts')
      .toArray()
      .map(this.map)
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }
  get(id: string) {
    const r = this.sql.exec<{ id: string; name: string; photo: string | null; created_at: number }>('SELECT id, name, photo, created_at FROM accounts WHERE id = ?', id).toArray()[0];
    return r ? this.map(r) : null;
  }
  byName(name: string) {
    return this.list().find((a) => sameName(a.name, name)) ?? null;
  }
  put(a: Account) {
    this.sql.exec(
      'INSERT INTO accounts (id, name, photo, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, photo = excluded.photo',
      a.id,
      a.name,
      a.photo,
      a.createdAt,
    );
  }
  remove(id: string) {
    this.sql.exec('DELETE FROM accounts WHERE id = ?', id);
  }
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
export const sameName = (a: string, b: string) => fold(a) === fold(b);

/** « marie-claire_dupont » → « Marie-Claire Dupont » (prénom tiré d'un nom de fichier). */
export function cleanName(raw: string): string {
  const s = raw.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  return s.replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toUpperCase());
}

export type VillageResult = { status: number; body: unknown };

/**
 * Règles du registre, indépendantes de Cloudflare (testées en mémoire) :
 *  - tout le monde (muni d'un code de partie) voit la liste et peut créer son compte ;
 *  - un prénom déjà pris est refusé, sauf pour le MJ qui remplace alors la photo (import en masse) ;
 *  - seul le MJ supprime un compte.
 */
export class Village {
  constructor(private store: AccountStore, private randomId: () => string, private now: () => number) {}

  list(photoBase: string) {
    return this.store.list().map((a) => ({ id: a.id, name: a.name, photoUrl: a.photo ? `${photoBase}/${a.id}/photo` : null }));
  }

  create(input: { name?: unknown; photo?: unknown }, isMj: boolean): VillageResult {
    const name = cleanName(String(input.name ?? ''));
    if (!name) return { status: 400, body: { error: 'BAD_NAME', message: 'Indique ton prénom' } };
    const photo = input.photo == null ? null : String(input.photo);
    if (photo !== null && (photo.length > MAX_PHOTO_CHARS || !/^data:image\/(jpeg|png|webp);base64,/.test(photo)))
      return { status: 400, body: { error: 'BAD_PHOTO', message: 'Photo trop lourde ou invalide' } };
    const existing = this.store.byName(name);
    if (existing && !isMj) return { status: 409, body: { error: 'NAME_TAKEN', message: `${existing.name} a déjà un compte : choisis-le dans la liste` } };
    const account: Account = existing
      ? { ...existing, name, photo: photo ?? existing.photo }
      : { id: this.randomId(), name, photo, createdAt: this.now() };
    this.store.put(account);
    return { status: existing ? 200 : 201, body: { id: account.id, name: account.name, hasPhoto: account.photo !== null } };
  }

  remove(id: string, isMj: boolean): VillageResult {
    if (!isMj) return { status: 403, body: { error: 'FORBIDDEN', message: 'Seul le MJ peut supprimer un compte' } };
    this.store.remove(id);
    return { status: 200, body: { ok: true } };
  }

  photo(id: string): string | null {
    return this.store.get(id)?.photo ?? null;
  }
}
