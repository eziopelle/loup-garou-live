import { DurableObject } from 'cloudflare:workers';
import { GameHost, type Socket } from './host.js';
import type { Identity } from './protocol.js';
import { SqlStore } from './store.js';
import { SqlAccounts, Village } from './village.js';

export interface Env {
  GAME: DurableObjectNamespace<GameRoom>;
  VILLAGE: DurableObjectNamespace<VillageRoom>;
  ASSETS: Fetcher;
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const randomCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
const randomToken = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

/** Une partie = un Durable Object = une base SQLite et un seul fil d'exécution. */
export class GameRoom extends DurableObject<Env> {
  private host: GameHost;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const store = new SqlStore(ctx.storage.sql);
    this.host = new GameHost({
      now: () => Date.now(),
      store,
      sockets: () => ctx.getWebSockets().map((ws) => wrap(ws)),
      setAlarm: (at) => {
        if (at === null) void ctx.storage.deleteAlarm();
        else void ctx.storage.setAlarm(at);
      },
      randomToken,
      randomId: () => crypto.randomUUID(),
      randomSeed: () => crypto.getRandomValues(new Int32Array(1))[0]!,
    });
    // Ping applicatif sans réveiller l'objet.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;
    if (path === '/init' && req.method === 'POST') {
      const code = url.searchParams.get('code') ?? '';
      const mjToken = this.host.create(code);
      return mjToken ? json({ code, mjToken }) : json({ error: 'CODE_TAKEN' }, 409);
    }
    if (!this.host.exists()) return json({ error: 'NO_GAME' }, 404);
    if (path === '/info') return json({ code: this.host.code });
    // Le registre du village demande à la partie si ce jeton est bien celui de son MJ.
    if (path === '/checkmj') return json({ ok: this.host.isMjToken(req.headers.get('x-mj-token') ?? '') });
    if (path === '/ws') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket attendu', { status: 426 });
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    const photo = path.match(/^\/photos\/([\w-]+)$/);
    if (photo) {
      const dataUrl = this.host.photo(photo[1]!);
      if (!dataUrl) return new Response('Pas de photo', { status: 404 });
      return imageResponse(dataUrl);
    }
    return new Response('Introuvable', { status: 404 });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    this.host.onMessage(wrap(ws), typeof message === 'string' ? message : new TextDecoder().decode(message));
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string) {
    this.host.onClose(wrap(ws));
    // Termine la poignée de main de fermeture côté serveur.
    try {
      ws.close(code === 1005 ? 1000 : code, reason);
    } catch {
      // déjà fermé
    }
  }

  async webSocketError(ws: WebSocket) {
    this.host.onClose(wrap(ws));
  }

  async alarm() {
    this.host.onAlarm();
  }
}

/** Le registre du village (comptes des habitués) : un seul objet, nommé « village ». */
export class VillageRoom extends DurableObject<Env> {
  private village: Village;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.village = new Village(new SqlAccounts(ctx.storage.sql), () => crypto.randomUUID(), () => Date.now());
  }
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const base = url.searchParams.get('base') ?? '';
    const isMj = url.searchParams.get('mj') === '1';
    const m = url.pathname.match(/^\/accounts(?:\/([\w-]+))?(\/photo)?$/);
    if (!m) return json({ error: 'NOT_FOUND' }, 404);
    const [, id, photo] = m;
    if (!id && req.method === 'GET') return json(this.village.list(base));
    if (!id && req.method === 'POST') {
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      const r = this.village.create(body, isMj);
      return json(r.body, r.status);
    }
    if (id && photo && req.method === 'GET') {
      const dataUrl = this.village.photo(id);
      if (!dataUrl) return new Response('Pas de photo', { status: 404 });
      return imageResponse(dataUrl);
    }
    if (id && !photo && req.method === 'DELETE') {
      const r = this.village.remove(id, isMj);
      return json(r.body, r.status);
    }
    return json({ error: 'NOT_FOUND' }, 404);
  }
}

function imageResponse(dataUrl: string): Response {
  const [head, b64] = dataUrl.split(',', 2) as [string, string];
  const type = head.slice(5, head.indexOf(';'));
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return new Response(bytes, { headers: { 'content-type': type, 'cache-control': 'private, max-age=3600' } });
}

/** Adapte un WebSocket hibernable : l'identité survit à l'hibernation grâce à l'attachement. */
const wrapped = new WeakMap<WebSocket, Socket>();
function wrap(ws: WebSocket): Socket {
  let s = wrapped.get(ws);
  if (!s) {
    s = {
      send: (d) => ws.send(d),
      close: (c, r) => ws.close(c, r),
      identity: () => (ws.deserializeAttachment() as Identity | null) ?? null,
      setIdentity: (i) => ws.serializeAttachment(i),
    };
    wrapped.set(ws, s);
  }
  return s;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const stub = (code: string) => env.GAME.get(env.GAME.idFromName(code));

    if (url.pathname === '/api/games' && req.method === 'POST') {
      for (let i = 0; i < 5; i++) {
        const code = randomCode();
        const res = await stub(code).fetch(`https://do/init?code=${code}`, { method: 'POST' });
        if (res.status !== 409) return res;
      }
      return json({ error: 'NO_CODE' }, 503);
    }
    // Registre du village : accessible seulement avec le code d'une partie existante
    // (les photos ne sont pas publiques sur Internet).
    const acc = url.pathname.match(/^\/api\/games\/([A-Z0-9]{6})(\/accounts(?:\/[\w-]+)?(?:\/photo)?)$/);
    if (acc) {
      const [, code, rest] = acc;
      const game = stub(code!);
      const info = await game.fetch('https://do/info');
      if (!info.ok) return json({ error: 'NO_GAME', message: 'Partie introuvable' }, 404);
      const token = req.headers.get('x-mj-token');
      let isMj = false;
      if (token) isMj = Boolean(((await (await game.fetch('https://do/checkmj', { headers: { 'x-mj-token': token } })).json()) as { ok: boolean }).ok);
      const village = env.VILLAGE.get(env.VILLAGE.idFromName('village'));
      const q = new URLSearchParams({ base: `/api/games/${code}/accounts`, mj: isMj ? '1' : '0' });
      return village.fetch(new Request(`https://village${rest}?${q}`, { method: req.method, body: req.method === 'POST' ? await req.text() : undefined, headers: { 'content-type': 'application/json' } }));
    }
    const m = url.pathname.match(/^\/api\/games\/([A-Z0-9]{6})(\/.*)?$/);
    if (m) {
      const [, code, rest = '/info'] = m;
      return stub(code!).fetch(new Request(`https://do${rest}`, req));
    }
    // Le reste : la PWA (fichiers statiques, routes gérées côté client).
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
