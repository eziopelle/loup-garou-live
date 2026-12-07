// Essai de bout en bout contre un vrai serveur Cloudflare local :
//   pnpm --filter @lg/web build && pnpm --filter @lg/server dev   (dans un terminal)
//   E2E_URL=http://127.0.0.1:8787 pnpm --filter @lg/server test
import { describe, expect, it } from 'vitest';
import WebSocket from 'ws';

const URL_ = process.env.E2E_URL;
const PHOTO = 'data:image/jpeg;base64,' + Buffer.from('fausse image').toString('base64');

class Client {
  ws!: WebSocket;
  msgs: any[] = [];
  constructor(private base: string, private code: string) {}
  open() {
    return new Promise<void>((resolve, reject) => {
      this.ws = new WebSocket(`${this.base.replace('http', 'ws')}/api/games/${this.code}/ws`);
      this.ws.on('message', (d) => this.msgs.push(JSON.parse(String(d))));
      this.ws.on('open', () => resolve());
      this.ws.on('error', reject);
    });
  }
  send(m: unknown) {
    this.ws.send(JSON.stringify(m));
  }
  async waitFor(pred: (m: any) => boolean, ms = 5000) {
    const t = Date.now();
    while (Date.now() - t < ms) {
      const m = this.msgs.find(pred);
      if (m) return m;
      await new Promise((r) => setTimeout(r, 30));
    }
    throw new Error('Message attendu non reçu');
  }
  lastView() {
    return [...this.msgs].reverse().find((m) => m.t === 'view')?.view;
  }
  close() {
    return new Promise<void>((r) => {
      this.ws.once('close', () => r());
      this.ws.close();
      setTimeout(r, 2000);
    });
  }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe.skipIf(!URL_)('Bout en bout (serveur Cloudflare local)', () => {
  it('8 téléphones rejoignent, rechargent, le MJ règle et lance ; les alarmes font avancer les timers', async () => {
    const base = URL_!;
    const { code, mjToken } = await (await fetch(`${base}/api/games`, { method: 'POST' })).json();
    const mj = new Client(base, code);
    await mj.open();
    mj.send({ t: 'hello', role: 'mj', token: mjToken });
    await mj.waitFor((m) => m.t === 'welcome');

    const phones: { token: string; id: string }[] = [];
    for (let i = 0; i < 8; i++) {
      const c = new Client(base, code);
      await c.open();
      c.send({ t: 'hello', role: 'player' });
      c.send({ t: 'join', pseudo: `Tel ${i + 1}`, photo: PHOTO });
      const w = await c.waitFor((m) => m.t === 'welcome' && m.role === 'player');
      phones.push({ token: w.token, id: w.playerId });
      await c.close(); // « rechargement de page »
    }
    await sleep(300);
    expect(mj.lastView().state.players).toHaveLength(8);
    expect(Object.values(mj.lastView().state.playersById).every((p: any) => !p.connected)).toBe(true);

    for (const p of phones) {
      const c = new Client(base, code);
      await c.open();
      c.send({ t: 'hello', role: 'player', token: p.token });
      const w = await c.waitFor((m) => m.t === 'welcome');
      expect(w.playerId).toBe(p.id);
    }
    await sleep(300);
    expect(Object.values(mj.lastView().state.playersById).every((p: any) => p.connected)).toBe(true);

    const photo = await fetch(`${base}/api/games/${code}/photos/${phones[0]!.id}`);
    expect(photo.status).toBe(200);
    expect(Buffer.from(await photo.arrayBuffer()).toString()).toBe('fausse image');

    const rooms = [
      { id: 'salon', name: 'Salon', number: 0, isLobby: true },
      ...Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, name: `Chambre ${i + 1}`, number: i + 1, isLobby: false })),
    ];
    mj.send({ t: 'cmd', cmd: { type: 'mj.config', config: { rooms, roleCounts: { werewolf: 2, villager: 5 } } } });
    mj.send({ t: 'cmd', cmd: { type: 'mj.start' } });
    expect((await mj.waitFor((m) => m.t === 'error')).code).toBe('INVALID_CONFIG');
    const durations = { ...mj.lastView().state.config.durations, launch: 1, seer: 1 };
    mj.send({ t: 'cmd', cmd: { type: 'mj.config', config: { roleCounts: { werewolf: 2, seer: 1, villager: 5 }, durations } } });
    mj.send({ t: 'cmd', cmd: { type: 'mj.start' } });
    await mj.waitFor((m) => m.t === 'view' && m.view.state.status === 'running');
    // Personne n'agit : l'alarme du Durable Object doit faire passer lancement puis Voyante.
    await mj.waitFor((m) => m.t === 'view' && m.view.state.step?.defId === 'wolves.kill', 8000);
  }, 60_000);
});
