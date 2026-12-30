import { describe, expect, it } from 'vitest';
import { GameHost, type Socket } from '../src/host.js';
import type { Identity, ServerMessage } from '../src/protocol.js';
import { MemoryStore } from '../src/store.js';

class FakeSocket implements Socket {
  id: Identity | null = null;
  inbox: ServerMessage[] = [];
  open = true;
  constructor(private server: FakeServer) {}
  send(d: string) {
    this.inbox.push(JSON.parse(d));
  }
  close() {
    this.open = false;
    this.server.disconnect(this);
  }
  identity() {
    return this.id;
  }
  setIdentity(i: Identity) {
    this.id = i;
  }
  msg(m: unknown) {
    this.server.host.onMessage(this, JSON.stringify(m));
  }
  lastView<T = any>(): T {
    return [...this.inbox].reverse().find((m) => m.t === 'view')!.view as T;
  }
  lastError() {
    return [...this.inbox].reverse().find((m) => m.t === 'error') as Extract<ServerMessage, { t: 'error' }> | undefined;
  }
  welcome() {
    return [...this.inbox].reverse().find((m) => m.t === 'welcome') as Extract<ServerMessage, { t: 'welcome' }>;
  }
}

class FakeServer {
  sockets: FakeSocket[] = [];
  store = new MemoryStore();
  now = 1_000_000;
  alarm: number | null = null;
  n = 0;
  host: GameHost;
  constructor() {
    this.host = this.makeHost();
  }
  makeHost() {
    return new GameHost({
      now: () => this.now,
      sockets: () => this.sockets,
      store: this.store,
      setAlarm: (at) => (this.alarm = at),
      randomToken: () => `tok${++this.n}`,
      randomId: () => `id${++this.n}`,
      randomSeed: () => 1234,
    });
  }
  connect() {
    const s = new FakeSocket(this);
    this.sockets.push(s);
    return s;
  }
  disconnect(s: FakeSocket) {
    this.sockets = this.sockets.filter((x) => x !== s);
    this.host.onClose(s);
  }
  /** Simule un redémarrage du Durable Object : nouvel hôte, même stockage. */
  restart() {
    this.host = this.makeHost();
  }
}

const rooms = (n: number) => [
  { id: 'salon', name: 'Salon', number: 0, isLobby: true },
  ...Array.from({ length: n }, (_, i) => ({ id: `r${i + 1}`, name: `Chambre ${i + 1}`, number: i + 1, isLobby: false })),
];
const PHOTO = 'data:image/jpeg;base64,' + 'A'.repeat(1000);

function setup() {
  const srv = new FakeServer();
  const mjToken = srv.host.create('ABCDEF')!;
  const mj = srv.connect();
  mj.msg({ t: 'hello', role: 'mj', token: mjToken });
  return { srv, mj, mjToken };
}

function joinPlayers(srv: FakeServer, n: number) {
  const phones: { sock: FakeSocket; token: string; id: string }[] = [];
  for (let i = 0; i < n; i++) {
    const sock = srv.connect();
    sock.msg({ t: 'hello', role: 'player' });
    sock.msg({ t: 'join', pseudo: `Joueur ${i + 1}`, photo: PHOTO });
    const w = sock.welcome();
    phones.push({ sock, token: w.token!, id: w.playerId! });
  }
  return phones;
}

describe('Lobby (M2)', () => {
  it('8 téléphones rejoignent ; le MJ les voit en direct', () => {
    const { srv, mj } = setup();
    const phones = joinPlayers(srv, 8);
    expect(mj.lastView().state.players).toHaveLength(8);
    expect(phones.every((p) => p.sock.welcome().role === 'player')).toBe(true);
    expect(srv.store.photo(phones[0]!.id)).toBe(PHOTO);
    expect(mj.lastView().state.playersById[phones[0]!.id].photoUrl).toBe(`/api/games/ABCDEF/photos/${phones[0]!.id}`);
  });

  it('un rechargement de page ne fait perdre personne', () => {
    const { srv, mj } = setup();
    const phones = joinPlayers(srv, 8);
    for (const p of phones) {
      p.sock.close();
      const again = srv.connect();
      again.msg({ t: 'hello', role: 'player', token: p.token });
      expect(again.welcome().playerId).toBe(p.id);
      expect(again.lastView().me.id).toBe(p.id);
    }
    const st = mj.lastView().state;
    expect(st.players).toHaveLength(8);
    expect(st.players.every((id: string) => st.playersById[id].connected)).toBe(true);
  });

  it('le MJ voit qui est hors ligne', () => {
    const { srv, mj } = setup();
    const [p] = joinPlayers(srv, 1);
    p!.sock.close();
    expect(mj.lastView().state.playersById[p!.id].connected).toBe(false);
  });

  it('le MJ règle salles, composition et timers ; lancement seulement si la config est valide', () => {
    const { srv, mj } = setup();
    joinPlayers(srv, 8);
    mj.msg({ t: 'cmd', cmd: { type: 'mj.config', config: { rooms: rooms(7), roleCounts: { werewolf: 2, villager: 6 } } } });
    expect(mj.lastView().configErrors.join()).toMatch(/une chambre par joueur/);
    mj.msg({ t: 'cmd', cmd: { type: 'mj.start' } });
    expect(mj.lastError()!.code).toBe('INVALID_CONFIG');
    const durations = { ...mj.lastView().state.config.durations, launch: 30, vote: 240 };
    mj.msg({ t: 'cmd', cmd: { type: 'mj.config', config: { rooms: rooms(8), durations } } });
    expect(mj.lastView().configErrors).toEqual([]);
    mj.msg({ t: 'cmd', cmd: { type: 'mj.start' } });
    const st = mj.lastView().state;
    expect(st.status).toBe('running');
    expect(st.config.durations.vote).toBe(240);
    expect(st.deadline - srv.now).toBe(30_000);
    expect(srv.alarm).toBe(st.deadline);
  });

  it('un joueur ne peut pas envoyer de commande MJ ; le plan public ne contient aucun rôle', () => {
    const { srv, mj } = setup();
    const phones = joinPlayers(srv, 6);
    mj.msg({ t: 'cmd', cmd: { type: 'mj.config', config: { rooms: rooms(6), roleCounts: { werewolf: 2, villager: 4 } } } });
    phones[0]!.sock.msg({ t: 'cmd', cmd: { type: 'mj.start' } });
    expect(phones[0]!.sock.lastError()!.code).toBe('FORBIDDEN');
    mj.msg({ t: 'cmd', cmd: { type: 'mj.start' } });
    const plan = srv.connect();
    plan.msg({ t: 'hello', role: 'plan' });
    expect(JSON.stringify(plan.lastView())).not.toMatch(/werewolf|villager/);
    const tv = srv.connect();
    tv.msg({ t: 'hello', role: 'spectators' });
    expect(tv.lastError()!.code).toBe('BAD_TOKEN');
  });

  it('chaque téléphone ne reçoit que son rôle', () => {
    const { srv, mj } = setup();
    const phones = joinPlayers(srv, 6);
    mj.msg({ t: 'cmd', cmd: { type: 'mj.config', config: { rooms: rooms(6), roleCounts: { werewolf: 2, villager: 4 } } } });
    mj.msg({ t: 'cmd', cmd: { type: 'mj.start' } });
    for (const p of phones) {
      const v = p.sock.lastView();
      expect(v.me.role).not.toBeNull();
      expect(v.players.every((q: any) => q.revealedRole === undefined)).toBe(true);
      const roleSignals = p.sock.inbox.filter((m) => m.t === 'signal' && m.type === 'role.assigned');
      expect(roleSignals).toHaveLength(1);
    }
  });

  it('quitter ou être retiré au lobby libère le pseudo', () => {
    const { srv, mj } = setup();
    const [a, b] = joinPlayers(srv, 2);
    a!.sock.msg({ t: 'cmd', cmd: { type: 'player.leave' } });
    mj.msg({ t: 'cmd', cmd: { type: 'mj.kick', playerId: b!.id } });
    expect(mj.lastView().state.players).toHaveLength(0);
    expect(b!.sock.inbox.some((m) => m.t === 'bye')).toBe(true);
    const again = srv.connect();
    again.msg({ t: 'hello', role: 'player', token: b!.token });
    expect(again.welcome().role).toBe('guest');
  });

  it('refuse une photo trop lourde', () => {
    const { srv } = setup();
    const s = srv.connect();
    s.msg({ t: 'hello', role: 'player' });
    s.msg({ t: 'join', pseudo: 'Lourd', photo: 'data:image/jpeg;base64,' + 'A'.repeat(100_000) });
    expect(s.lastError()!.code).toBe('BAD_PHOTO');
  });

  it('redémarrage du serveur : la partie et les timers reprennent depuis le stockage', () => {
    const { srv, mj, mjToken } = setup();
    joinPlayers(srv, 6);
    mj.msg({ t: 'cmd', cmd: { type: 'mj.config', config: { rooms: rooms(6), roleCounts: { werewolf: 2, villager: 4 } } } });
    mj.msg({ t: 'cmd', cmd: { type: 'mj.start' } });
    const deadline = mj.lastView().state.deadline;
    srv.restart();
    srv.now = deadline + 1;
    srv.host.onAlarm();
    const mj2 = srv.connect();
    mj2.msg({ t: 'hello', role: 'mj', token: mjToken });
    expect(mj2.lastView().state.step.defId).not.toBe('launch');
    expect(mj2.lastView().state.players).toHaveLength(6);
  });

  it('une partie abandonnée est effacée après 2 jours', () => {
    const { srv } = setup();
    joinPlayers(srv, 1);
    srv.now += 2 * 24 * 3600 * 1000 + 1;
    srv.host.onAlarm();
    expect(srv.host.exists()).toBe(false);
    expect(srv.store.players.size).toBe(0);
  });

  it('une nuit complète : chaque téléphone ne reçoit que ce qui le concerne', () => {
    const { srv, mj } = setup();
    const phones = joinPlayers(srv, 6);
    mj.msg({ t: 'cmd', cmd: { type: 'mj.config', config: { rooms: rooms(6), roleCounts: { werewolf: 2, seer: 1, witch: 1, villager: 2 } } } });
    mj.msg({ t: 'cmd', cmd: { type: 'mj.start' } });
    const st = () => mj.lastView().state;
    const roleOf = (id: string) => st().playersById[id].roleId as string;
    const advance = () => {
      srv.now = srv.alarm!;
      srv.host.onAlarm();
    };
    advance(); // fin du lancement
    expect(st().step.defId).toBe('seer.visit');
    const seer = phones.find((p) => roleOf(p.id) === 'seer')!;
    const sv = seer.sock.lastView();
    expect(sv.myStep.targets.visit).toHaveLength(5);
    expect(sv.myStep.targets.visit[0].occupant).toBeTruthy();
    seer.sock.msg({ t: 'cmd', cmd: { type: 'player.action', actionType: 'visit', targetId: sv.myStep.targets.visit[0].id } });
    expect(mj.lastView().map[seer.id]).toBe(sv.myStep.targets.visit[0].id);
    advance();
    expect(st().step.defId).toBe('wolves.kill');
    const victim = phones.find((p) => roleOf(p.id) === 'villager')!;
    mj.msg({ t: 'cmd', cmd: { type: 'mj.action', actionType: 'kill', targetId: victim.id } });
    advance(); // retour des loups
    expect(st().step.defId).toBe('witch.potions');
    mj.msg({ t: 'cmd', cmd: { type: 'mj.action', actionType: 'done' } });
    advance(); // retour de la Sorcière
    expect(st().step.defId).toBe('seer.return');
    expect(phones.find((p) => roleOf(p.id) === 'villager')!.sock.lastView().step.label).toBe('Le jour va bientôt se lever');
    advance(); // la Voyante regagne sa pièce
    expect(st().phase).toBe('dawn');

    for (const p of phones) {
      const role = roleOf(p.id);
      const signals = p.sock.inbox.filter((m) => m.t === 'signal') as any[];
      const wakes = signals.filter((m) => m.type === 'wake').map((m) => m.payload.label);
      const expected: Record<string, string[]> = {
        seer: ['La Voyante choisit une pièce', 'La Voyante regagne sa pièce'],
        werewolf: ['Les loups choisissent leur victime'],
        witch: ['La Sorcière peut utiliser ses potions'],
        villager: [],
      };
      expect(wakes, role).toEqual(expected[role]);
      // Jamais de signal réservé au MJ ni le rôle d'un autre
      expect(signals.some((m) => ['map.move', 'night.marked', 'death.cause', 'step.detail', 'action'].includes(m.type))).toBe(false);
      expect(signals.filter((m) => m.type === 'role.assigned')).toHaveLength(1);
      for (const m of p.sock.inbox.filter((x) => x.t === 'view') as any[]) {
        for (const q of m.view.players ?? []) {
          if (q.id !== p.id && q.alive) expect(q.revealedRole).toBeUndefined();
        }
      }
    }
    // Aube retenue : ni la vue ni les signaux ne disent encore qui est mort.
    expect(victim.sock.lastView().me.alive).toBe(true);
    const publicSignals = (p: { sock: FakeSocket }) => p.sock.inbox.filter((m) => m.t === 'signal') as any[];
    expect(phones.some((p) => publicSignals(p).some((m) => m.type === 'death'))).toBe(false);
    const dawnSignal = publicSignals(phones[0]!).find((m) => m.type === 'dawn');
    expect(dawnSignal.payload.deaths).toEqual([]);
    // Le MJ lance l'annonce : la mort apparaît partout.
    mj.msg({ t: 'cmd', cmd: { type: 'mj.cue', kind: 'dawn.reveal' } });
    expect(victim.sock.lastView().me.alive).toBe(false);
    expect(publicSignals(phones[0]!).some((m) => m.type === 'cue')).toBe(true);
  });

  it('une partie complète jusqu’à la victoire d’un camp, avec égalité et second tour', () => {
    const { srv, mj } = setup();
    const phones = joinPlayers(srv, 7);
    mj.msg({ t: 'cmd', cmd: { type: 'mj.config', config: { rooms: rooms(7), roleCounts: { werewolf: 2, seer: 1, witch: 1, villager: 3 } } } });
    mj.msg({ t: 'cmd', cmd: { type: 'mj.start' } });
    const st = () => mj.lastView().state;
    const role = (id: string) => st().playersById[id].roleId as string;
    const alive = (id: string) => st().playersById[id].alive as boolean;
    const phone = (id: string) => phones.find((p) => p.id === id)!.sock;
    let tieSeen = false;
    for (let i = 0; i < 200 && st().status === 'running'; i++) {
      const step = st().step;
      if (step?.sub === 'act' && step.defId === 'wolves.kill') {
        const victim = phones.find((p) => alive(p.id) && role(p.id) === 'villager');
        if (victim) mj.msg({ t: 'cmd', cmd: { type: 'mj.action', actionType: 'kill', targetId: victim.id } });
      }
      if (step?.sub === 'act' && step.defId === 'vote') {
        const voters = st().vote.voters as string[];
        const wolves = phones.filter((p) => alive(p.id) && role(p.id) === 'werewolf').map((p) => p.id);
        if (!tieSeen && st().vote.round === 1 && wolves.length === 2) {
          // premier jour : égalité entre les deux loups
          voters.forEach((v, k) => phone(v).msg({ t: 'cmd', cmd: { type: 'player.vote', targetId: wolves[k % 2] } }));
        } else {
          for (const v of voters) phone(v).msg({ t: 'cmd', cmd: { type: 'player.vote', targetId: st().vote.candidates.find((c: string) => role(c) === 'werewolf') } });
        }
      }
      if (step?.defId === 'tie') {
        tieSeen = true;
        mj.msg({ t: 'cmd', cmd: { type: 'mj.tieBreak', mode: 'revote' } });
        expect(st().vote.round).toBe(2);
        continue;
      }
      if (srv.alarm === null) break;
      srv.now = srv.alarm;
      srv.host.onAlarm();
    }
    expect(tieSeen).toBe(true);
    expect(st().status).toBe('over');
    expect(st().winner).toBe('village');
    for (const p of phones) {
      const v = p.sock.lastView();
      expect(v.status).toBe('over');
      expect(v.players.every((q: any) => typeof q.revealedRole === 'string')).toBe(true);
      expect(p.sock.inbox.some((m) => m.t === 'signal' && m.type === 'game.over')).toBe(true);
    }
  });
});

describe('Plan et pouvoirs du MJ (M5)', () => {
  function started() {
    const { srv, mj, mjToken } = setup();
    const phones = joinPlayers(srv, 6);
    mj.msg({ t: 'cmd', cmd: { type: 'mj.config', config: { rooms: rooms(6), roleCounts: { werewolf: 2, seer: 1, witch: 1, villager: 2 } } } });
    mj.msg({ t: 'cmd', cmd: { type: 'mj.start' } });
    const advance = () => {
      srv.now = srv.alarm!;
      srv.host.onAlarm();
    };
    return { srv, mj, mjToken, phones, advance };
  }

  it('le MJ reçoit le journal complet à la connexion, même après un redémarrage', () => {
    const { srv, mjToken, advance } = started();
    for (let i = 0; i < 40 && srv.store.events().length <= 130; i++) advance();
    const total = srv.store.events().length;
    expect(total).toBeGreaterThan(120); // plus que la fenêtre gardée dans l'état
    srv.restart();
    const mj2 = srv.connect();
    mj2.msg({ t: 'hello', role: 'mj', token: mjToken });
    const journal = mj2.inbox.find((m) => m.t === 'journal') as Extract<ServerMessage, { t: 'journal' }>;
    expect(journal.events).toHaveLength(total);
    expect(journal.events.map((e) => e.seq)).toEqual([...journal.events.map((e) => e.seq)].sort((a, b) => a - b));
  });

  it('le journal et les signaux du MJ ne partent jamais vers le plan ni les joueurs', () => {
    const { srv, phones, advance } = started();
    const plan = srv.connect();
    plan.msg({ t: 'hello', role: 'plan' });
    advance();
    expect(plan.inbox.some((m) => m.t === 'journal')).toBe(false);
    expect(phones.some((p) => p.sock.inbox.some((m) => m.t === 'journal'))).toBe(false);
    const secret = ['step.detail', 'map.move', 'mj.override', 'death.cause', 'action', 'vote.cast'];
    expect(plan.inbox.some((m) => m.t === 'signal' && secret.includes(m.type))).toBe(false);
  });

  it('pause, ajout de temps, passer, tuer et ressusciter depuis l’écran du MJ ; le plan suit', () => {
    const { srv, mj, phones, advance } = started();
    const plan = srv.connect();
    plan.msg({ t: 'hello', role: 'plan' });
    advance(); // Voyante
    mj.msg({ t: 'cmd', cmd: { type: 'mj.control', op: 'pause' } });
    expect(plan.lastView().timer.paused).toBe(true);
    mj.msg({ t: 'cmd', cmd: { type: 'mj.control', op: 'addTime', seconds: 60 } });
    const remaining = plan.lastView().timer.remaining;
    mj.msg({ t: 'cmd', cmd: { type: 'mj.control', op: 'resume' } });
    expect(plan.lastView().timer.deadline - srv.now).toBe(remaining);
    mj.msg({ t: 'cmd', cmd: { type: 'mj.control', op: 'skipStep' } });
    expect(mj.lastView().state.step.defId).toBe('wolves.kill');

    const victim = phones.find((p) => mj.lastView().state.playersById[p.id].roleId === 'villager')!;
    mj.msg({ t: 'cmd', cmd: { type: 'mj.override', op: 'kill', playerId: victim.id } });
    const onPlan = () => plan.lastView().players.find((p: { id: string }) => p.id === victim.id);
    expect(onPlan().alive).toBe(false);
    expect(onPlan().revealedRole).toBe('villager');
    expect(victim.sock.lastView().me.alive).toBe(false);
    mj.msg({ t: 'cmd', cmd: { type: 'mj.override', op: 'revive', playerId: victim.id } });
    expect(onPlan().alive).toBe(true);
    expect(victim.sock.lastView().me.alive).toBe(true);
    expect(srv.store.events().filter((e) => e.type === 'mj.override')).toHaveLength(2);
    // Un joueur ne peut pas utiliser les pouvoirs du MJ.
    victim.sock.msg({ t: 'cmd', cmd: { type: 'mj.control', op: 'pause' } });
    expect(victim.sock.lastError()!.code).toBe('FORBIDDEN');
  });
});

describe('Mise en production (M6)', () => {
  it('après un redémarrage, la partie avance dès qu’un écran se reconnecte, même sans alarme', () => {
    const { srv, mj, mjToken } = setup();
    joinPlayers(srv, 6);
    mj.msg({ t: 'cmd', cmd: { type: 'mj.config', config: { rooms: rooms(6), roleCounts: { werewolf: 2, seer: 1, witch: 1, villager: 2 } } } });
    mj.msg({ t: 'cmd', cmd: { type: 'mj.start' } });
    const deadline = mj.lastView().state.deadline;
    srv.restart();
    srv.now = deadline + 5_000; // l'alarme n'a pas sonné
    const mj2 = srv.connect();
    mj2.msg({ t: 'hello', role: 'mj', token: mjToken });
    const st = mj2.lastView().state;
    expect(st.step.defId).toBe('seer.visit');
    // La nouvelle étape démarre à l'heure prévue (deadline absolue), pas à l'heure de reconnexion.
    expect(st.deadline).toBe(deadline + st.config.durations.seer * 1000);
  });
});

describe('Mode essai', () => {
  it('le MJ ajoute des robots qui jouent tout seuls avec un humain, puis les retire', () => {
    const { srv, mj } = setup();
    const [human] = joinPlayers(srv, 1);
    mj.msg({ t: 'cmd', cmd: { type: 'mj.addBots', count: 5 } });
    const st = () => mj.lastView().state;
    const bots = st().players.filter((id: string) => st().playersById[id].bot);
    expect(bots).toHaveLength(5);
    expect(st().playersById[bots[0]].pseudo).toBe('Ada');
    // Un joueur n'a pas le droit d'ajouter des robots.
    human!.sock.msg({ t: 'cmd', cmd: { type: 'mj.addBots', count: 5 } });
    expect(st().players).toHaveLength(6);

    mj.msg({ t: 'cmd', cmd: { type: 'mj.config', config: { rooms: rooms(6), roleCounts: { werewolf: 1, seer: 1, villager: 4 } } } });
    mj.msg({ t: 'cmd', cmd: { type: 'mj.start' } });
    for (let i = 0; i < 30 && st().step?.defId !== 'vote'; i++) {
      srv.now = srv.alarm!;
      srv.host.onAlarm();
    }
    expect(st().step.defId).toBe('vote');
    // Les robots vivants ont déjà voté ; seul l'humain manque.
    const missing = st().vote.voters.filter((id: string) => st().playersById[id].alive && st().vote.ballots[id] === undefined);
    expect(missing).toEqual(st().playersById[human!.id].alive ? [human!.id] : []);
  });

  it('retirer les robots au lobby', () => {
    const { mj } = setup();
    mj.msg({ t: 'cmd', cmd: { type: 'mj.addBots', count: 3 } });
    expect(mj.lastView().state.players).toHaveLength(3);
    mj.msg({ t: 'cmd', cmd: { type: 'mj.removeBots' } });
    expect(mj.lastView().state.players).toHaveLength(0);
  });
});

describe('Musique', () => {
  const last = (s: FakeSocket, t: string) => [...s.inbox].reverse().find((m) => m.t === t) as any;
  it('le MJ commande la TV, qui lui dit ce qu’elle joue ; la partie n’en sait rien', () => {
    const { srv, mj, mjToken } = setup();
    const [phone] = joinPlayers(srv, 1);
    const tv = srv.connect();
    tv.msg({ t: 'hello', role: 'spectators', token: mjToken });
    expect(last(tv, 'music').music).toEqual({ seq: 0, on: true, volume: 60, track: null });
    expect(last(mj, 'music.now').now).toBeNull();

    mj.msg({ t: 'cmd', cmd: { type: 'mj.music', op: 'play', track: 'chubina' } });
    mj.msg({ t: 'cmd', cmd: { type: 'mj.music', op: 'volume', volume: 250 } });
    expect(last(tv, 'music').music).toEqual({ seq: 1, on: true, volume: 100, track: 'chubina' });
    mj.msg({ t: 'cmd', cmd: { type: 'mj.music', op: 'stop' } });
    expect(last(tv, 'music').music).toMatchObject({ seq: 2, on: false, track: null });
    mj.msg({ t: 'cmd', cmd: { type: 'mj.music', op: 'play', track: '../x' } });
    expect(mj.lastError()?.code).toBe('BAD_MUSIC');

    tv.msg({ t: 'music.now', now: { track: 'chubina', status: 'playing', missing: ['burlesque', 3] } });
    expect(last(mj, 'music.now').now).toEqual({ track: 'chubina', status: 'playing', missing: ['burlesque'] });
    // Réglage gardé après un redémarrage du serveur.
    srv.restart();
    const mj2 = srv.connect();
    mj2.msg({ t: 'hello', role: 'mj', token: mjToken });
    expect(last(mj2, 'music').music).toMatchObject({ seq: 2, volume: 100 });
    expect(last(mj2, 'music.now').now.track).toBe('chubina');

    // Un joueur ne commande rien et ne reçoit rien.
    phone!.sock.msg({ t: 'cmd', cmd: { type: 'mj.music', op: 'stop' } });
    expect(phone!.sock.lastError()?.code).toBe('FORBIDDEN');
    phone!.sock.msg({ t: 'music.now', now: { track: 'chubina', status: 'playing', missing: [] } });
    expect(phone!.sock.lastError()?.code).toBe('FORBIDDEN');
    expect(phone!.sock.inbox.some((m) => m.t.startsWith('music'))).toBe(false);

    tv.close();
    expect(last(mj2, 'music.now').now).toBeNull();
  });
});
