import {
  BOT_NAMES,
  botMove,
  createEngine,
  createGame,
  isDawnHeld,
  mjView,
  planView,
  playerView,
  spectatorView,
  type Command,
  type GameEvent,
  type GameState,
  type Result,
} from '@lg/engine';
import { MAX_PHOTO_CHARS, type ClientMessage, type Identity, type MusicNow, type MusicState, type ServerMessage } from './protocol.js';
import type { Store } from './store.js';

/** Une connexion WebSocket, quelle que soit la plateforme (Durable Object ou tests). */
export interface Socket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  identity(): Identity | null;
  setIdentity(identity: Identity): void;
}

export interface HostEnv {
  now(): number;
  sockets(): Socket[];
  store: Store;
  /** Programme le prochain réveil (fin de timer ou nettoyage). */
  setAlarm(at: number | null): void;
  randomToken(): string;
  randomId(): string;
  randomSeed(): number;
}

const engine = createEngine();
const isTrackId = (t: unknown): t is string => typeof t === 'string' && /^[\w-]{1,60}$/.test(t);

/** Données d'une partie effacées 2 jours après la dernière activité. */
export const EXPIRY_MS = 2 * 24 * 3600 * 1000;

/**
 * Le serveur qui fait autorité pour une partie : reçoit les messages des écrans,
 * les passe au moteur, enregistre état et journal, puis envoie à chacun sa vue.
 */
export class GameHost {
  private cached: GameState | null = null;
  /** Vrai pendant que les robots du mode essai jouent (évite de les relancer en boucle). */
  private botting = false;
  constructor(private env: HostEnv) {}

  get code(): string {
    return this.env.store.getMeta('code') ?? '';
  }

  exists(): boolean {
    return this.env.store.getMeta('code') !== null;
  }

  private state(): GameState {
    if (!this.cached) {
      const s = this.env.store.loadState();
      if (!s) throw new Error('Partie inexistante');
      this.cached = s;
    }
    return this.cached;
  }

  /** Crée la partie. Renvoie le jeton du MJ, ou null si le code est déjà pris. */
  create(code: string): string | null {
    if (this.exists()) return null;
    const mjToken = this.env.randomToken();
    const now = this.env.now();
    this.env.store.setMeta('code', code);
    this.env.store.setMeta('mjToken', mjToken);
    this.env.store.setMeta('lastActivity', String(now));
    const s = createGame({ id: code, code });
    this.env.store.saveState(s);
    this.cached = s;
    this.scheduleAlarm();
    return mjToken;
  }

  isMjToken(token: string): boolean {
    return Boolean(token) && token === this.env.store.getMeta('mjToken');
  }

  photo(playerId: string): string | null {
    return this.env.store.photo(playerId);
  }

  // --- Messages ------------------------------------------------------------

  onMessage(sock: Socket, raw: string): void {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
    } catch {
      return this.send(sock, { t: 'error', code: 'BAD_MESSAGE', message: 'Message illisible' });
    }
    if (!this.exists()) return this.send(sock, { t: 'error', code: 'NO_GAME', message: 'Partie introuvable' });
    this.catchUp();
    switch (msg.t) {
      case 'hello':
        return this.hello(sock, msg);
      case 'join':
        return this.join(sock, msg);
      case 'cmd':
        return this.command(sock, msg.cmd as Record<string, unknown>);
      case 'music.now':
        return this.musicReport(sock, msg.now);
      default:
        return this.send(sock, { t: 'error', code: 'BAD_MESSAGE', message: 'Type de message inconnu' });
    }
  }

  private hello(sock: Socket, msg: Extract<ClientMessage, { t: 'hello' }>) {
    const store = this.env.store;
    const code = this.code;
    if (msg.role === 'mj' || msg.role === 'spectators') {
      if (!msg.token || msg.token !== store.getMeta('mjToken'))
        return this.send(sock, { t: 'error', code: 'BAD_TOKEN', message: 'Jeton du MJ invalide' });
      sock.setIdentity({ kind: msg.role });
      this.send(sock, { t: 'welcome', role: msg.role, code });
      this.send(sock, { t: 'music', music: this.music() });
      if (msg.role === 'mj') {
        this.send(sock, { t: 'music.now', now: this.musicNow() });
        this.send(sock, { t: 'journal', events: store.events() });
      }
      return this.sendView(sock);
    }
    if (msg.role === 'plan') {
      sock.setIdentity({ kind: 'plan' });
      this.send(sock, { t: 'welcome', role: 'plan', code });
      return this.sendView(sock);
    }
    // Joueur : reconnexion par jeton, sinon invité qui doit rejoindre.
    const playerId = msg.token ? store.playerByToken(msg.token) : null;
    if (playerId && this.state().playersById[playerId]) {
      sock.setIdentity({ kind: 'player', playerId });
      this.send(sock, { t: 'welcome', role: 'player', playerId, code });
      if (!this.state().playersById[playerId]!.connected) {
        this.apply({ type: 'player.connection', playerId, connected: true }, sock);
      } else this.sendView(sock);
      return;
    }
    sock.setIdentity({ kind: 'guest' });
    this.send(sock, { t: 'welcome', role: 'guest', code });
    this.sendView(sock);
  }

  private join(sock: Socket, msg: Extract<ClientMessage, { t: 'join' }>) {
    if (sock.identity()?.kind !== 'guest')
      return this.send(sock, { t: 'error', code: 'ALREADY_JOINED', message: 'Tu as déjà rejoint la partie' });
    const photo = msg.photo ?? null;
    if (photo !== null && (photo.length > MAX_PHOTO_CHARS || !/^data:image\/(jpeg|png|webp);base64,/.test(photo)))
      return this.send(sock, { t: 'error', code: 'BAD_PHOTO', message: 'Photo trop lourde ou invalide' });
    const playerId = this.env.randomId();
    const token = this.env.randomToken();
    const photoUrl = photo ? `/api/games/${this.code}/photos/${playerId}` : null;
    const ok = this.apply({ type: 'player.join', playerId, pseudo: String(msg.pseudo ?? ''), photoUrl }, sock, () => {
      this.env.store.addPlayer(playerId, token, photo);
      sock.setIdentity({ kind: 'player', playerId });
      this.send(sock, { t: 'welcome', role: 'player', playerId, token, code: this.code });
    });
    void ok;
  }

  private command(sock: Socket, cmd: Record<string, unknown>) {
    const id = sock.identity();
    const type = String(cmd?.type ?? '');
    if (id?.kind === 'mj' && type === 'mj.addBots') return this.addBots(sock, Number(cmd.count ?? 1));
    if (id?.kind === 'mj' && type === 'mj.removeBots') return this.removeBots(sock);
    if (id?.kind === 'mj' && type === 'mj.music') return this.musicCommand(sock, cmd);
    if (id?.kind === 'mj' && type.startsWith('mj.')) {
      const full = (type === 'mj.start' ? { ...cmd, seed: this.env.randomSeed() } : cmd) as Command;
      this.apply(full, sock, () => {
        if (full.type === 'mj.kick') this.forget(full.playerId, 'Le MJ t’a retiré de la partie');
      });
      return;
    }
    if (id?.kind === 'player' && ['player.action', 'player.vote', 'player.leave', 'dead.chat'].includes(type)) {
      const full = { ...cmd, playerId: id.playerId } as Command;
      this.apply(full, sock, () => {
        if (full.type === 'player.leave') this.forget(id.playerId, 'Tu as quitté la partie');
      });
      return;
    }
    this.send(sock, { t: 'error', code: 'FORBIDDEN', message: 'Commande non autorisée' });
  }

  // --- Musique : hors du moteur, elle ne change rien à la partie ------------

  private music(): MusicState {
    const raw = this.env.store.getMeta('music');
    return raw ? (JSON.parse(raw) as MusicState) : { seq: 0, on: true, volume: 60, track: null };
  }

  private musicNow(): MusicNow | null {
    const raw = this.env.store.getMeta('musicNow');
    return raw ? (JSON.parse(raw) as MusicNow | null) : null;
  }

  private musicCommand(sock: Socket, cmd: Record<string, unknown>) {
    const m = this.music();
    if (cmd.op === 'play' && isTrackId(cmd.track)) Object.assign(m, { seq: m.seq + 1, on: true, track: cmd.track });
    else if (cmd.op === 'next' || cmd.op === 'stop') Object.assign(m, { seq: m.seq + 1, on: cmd.op === 'next', track: null });
    else if (cmd.op === 'volume' && Number.isFinite(cmd.volume)) m.volume = Math.max(0, Math.min(100, Math.round(cmd.volume as number)));
    else return this.send(sock, { t: 'error', code: 'BAD_MUSIC', message: 'Ordre musical inconnu' });
    this.env.store.setMeta('music', JSON.stringify(m));
    this.sendTo(['mj', 'spectators'], { t: 'music', music: m });
  }

  /** La TV dit ce qu'elle joue : gardé pour le MJ, même s'il recharge sa page. */
  private musicReport(sock: Socket, now: MusicNow) {
    if (sock.identity()?.kind !== 'spectators')
      return this.send(sock, { t: 'error', code: 'FORBIDDEN', message: 'Commande non autorisée' });
    this.setMusicNow({
      track: isTrackId(now?.track) ? now.track : null,
      status: String(now?.status ?? '').slice(0, 20),
      missing: Array.isArray(now?.missing) ? now.missing.filter(isTrackId).slice(0, 100) : [],
    });
  }

  private setMusicNow(now: MusicNow | null) {
    this.env.store.setMeta('musicNow', JSON.stringify(now));
    this.sendTo(['mj'], { t: 'music.now', now });
  }

  private sendTo(kinds: Identity['kind'][], msg: ServerMessage) {
    for (const s of this.env.sockets()) if (kinds.includes(s.identity()?.kind ?? 'guest')) this.send(s, msg);
  }

  /** Mode essai : ajoute des joueurs fictifs, joués au hasard par le serveur. */
  private addBots(sock: Socket, count: number) {
    const n = Math.max(1, Math.min(20, Math.floor(count) || 1));
    const taken = new Set(Object.values(this.state().playersById).map((p) => p.pseudo.toLowerCase()));
    const names = BOT_NAMES.filter((nm) => !taken.has(nm.toLowerCase()));
    for (let i = 0; i < n; i++) {
      const pseudo = names[i];
      if (!pseudo) return this.send(sock, { t: 'error', code: 'GAME_FULL', message: 'Plus de robot disponible' });
      if (!this.apply({ type: 'player.join', playerId: `bot-${this.env.randomId()}`, pseudo, bot: true }, sock)) return;
    }
  }

  private removeBots(sock: Socket) {
    const s = this.state();
    for (const id of s.players.filter((p) => s.playersById[p]?.bot)) {
      if (!this.apply({ type: 'mj.kick', playerId: id }, sock)) return;
    }
  }

  /** Fait jouer les robots du mode essai tant qu'ils ont quelque chose à faire. */
  private runBots() {
    if (this.botting) return;
    this.botting = true;
    try {
      for (let i = 0; i < 200; i++) {
        const cmd = botMove(engine, this.state(), Math.random);
        if (!cmd) return;
        const r = engine.reduce(this.state(), cmd, this.env.now());
        if (r.error) return;
        this.commit(r);
      }
    } finally {
      this.botting = false;
    }
  }

  /** Oublie un joueur retiré du lobby : jeton supprimé, ses écrans redeviennent invités. */
  private forget(playerId: string, reason: string) {
    this.env.store.removePlayer(playerId);
    for (const s of this.env.sockets()) {
      const i = s.identity();
      if (i?.kind === 'player' && i.playerId === playerId) {
        s.setIdentity({ kind: 'guest' });
        this.send(s, { t: 'bye', reason });
        this.sendView(s);
      }
    }
  }

  onClose(sock: Socket): void {
    const id = sock.identity();
    if (!this.exists()) return;
    if (id?.kind === 'spectators' && !this.env.sockets().some((s) => s !== sock && s.identity()?.kind === 'spectators')) this.setMusicNow(null);
    if (id?.kind !== 'player') return;
    const stillOpen = this.env
      .sockets()
      .some((s) => s !== sock && s.identity()?.kind === 'player' && (s.identity() as { playerId: string }).playerId === id.playerId);
    const p = this.state().playersById[id.playerId];
    if (!stillOpen && p?.connected) this.apply({ type: 'player.connection', playerId: id.playerId, connected: false });
  }

  /** Réveil : fin de timer (ou nettoyage d'une partie abandonnée). */
  onAlarm(): void {
    if (!this.exists()) return;
    const now = this.env.now();
    const last = Number(this.env.store.getMeta('lastActivity') ?? now);
    if (now >= last + EXPIRY_MS) {
      for (const s of this.env.sockets()) s.close(1000, 'Partie expirée');
      this.env.store.deleteAll();
      this.cached = null;
      this.env.setAlarm(null);
      return;
    }
    this.commit(engine.tick(this.state(), now));
  }

  /**
   * Filet de sécurité : si un timer est échu (alarme perdue ou retardée après un redémarrage),
   * la partie avance dès qu'un écran se manifeste, sans attendre l'alarme.
   */
  private catchUp() {
    const s = this.state();
    if (s.status === 'running' && s.deadline !== null && s.pausedRemaining === null && this.env.now() >= s.deadline)
      this.commit(engine.tick(s, this.env.now()));
  }

  // --- Application et diffusion -------------------------------------------

  private apply(cmd: Command, sock?: Socket, onSuccess?: () => void): boolean {
    const r = engine.reduce(this.state(), cmd, this.env.now());
    if (r.error) {
      if (sock) this.send(sock, { t: 'error', code: r.error.code, message: r.error.message });
      // Les timers échus avant la commande ont quand même avancé.
      if (r.events.length) this.commit({ state: r.state, events: r.events });
      return false;
    }
    onSuccess?.();
    this.commit(r);
    return true;
  }

  private commit(r: Result) {
    this.cached = r.state;
    this.env.store.saveState(r.state);
    this.env.store.appendEvents(r.events);
    this.env.store.setMeta('lastActivity', String(this.env.now()));
    this.scheduleAlarm();
    this.dispatchSignals(r.events);
    this.broadcast();
    this.runBots();
  }

  private scheduleAlarm() {
    const s = this.state();
    const last = Number(this.env.store.getMeta('lastActivity') ?? this.env.now());
    const expiry = last + EXPIRY_MS;
    const timer = s.status === 'running' && s.deadline !== null ? s.deadline : null;
    this.env.setAlarm(timer !== null ? Math.min(timer, expiry) : expiry);
  }

  /** Signaux temps réel (vibration, timer, annonces), envoyés aux seuls destinataires prévus. */
  private dispatchSignals(events: GameEvent[]) {
    const s = this.state();
    // Aube retenue : les morts et le grognement n'existent pas encore pour les joueurs et la TV.
    // Ils apparaîtront dans leurs vues quand le MJ lancera l'annonce (le serveur ne les rejoue pas).
    const held = isDawnHeld(s);
    for (const e of events) {
      const secretUntilCue = held && (e.type === 'death' || e.type === 'bear.growl');
      const payload =
        held && e.type === 'dawn' ? { ...e.payload, deaths: [], held: true } : e.payload;
      const msg: ServerMessage = { t: 'signal', seq: e.seq, type: e.type, payload, at: e.at };
      // Le MJ reçoit aussi la visibilité : son journal dit à qui chaque information est allée.
      const forMj: ServerMessage = { ...msg, visibility: e.visibility };
      for (const sock of this.env.sockets()) {
        const id = sock.identity();
        if (!id || !this.canSee(s, id, e)) continue;
        if (id.kind === 'mj') this.send(sock, { ...forMj, payload: e.payload });
        else if (!secretUntilCue) this.send(sock, msg);
      }
    }
  }

  private canSee(s: GameState, id: Identity, e: GameEvent): boolean {
    if (id.kind === 'mj') return true;
    const v = e.visibility;
    switch (v.to) {
      case 'all':
        return true;
      case 'mj':
        return false;
      case 'spectators':
        return id.kind === 'spectators' || (id.kind === 'player' && s.playersById[id.playerId]?.alive === false);
      case 'players':
        return id.kind === 'player' && v.ids.includes(id.playerId);
    }
  }

  private viewFor(id: Identity): unknown {
    const s = this.state();
    switch (id.kind) {
      case 'mj':
        return mjView(engine, s);
      case 'plan':
      case 'guest':
        return planView(s);
      case 'spectators':
        return spectatorView(engine, s);
      case 'player': {
        if (!s.playersById[id.playerId]) return planView(s);
        const v = playerView(engine, s, id.playerId);
        // Un mort reçoit aussi la vue spectateurs (rôles, positions, discussion).
        if (!v.me.alive && s.status === 'running') return { ...v, spectators: spectatorView(engine, s) };
        return v;
      }
    }
  }

  private sendView(sock: Socket) {
    const id = sock.identity();
    if (!id) return;
    this.send(sock, { t: 'view', seq: this.state().eventSeq, view: this.viewFor(id) });
  }

  broadcast() {
    for (const sock of this.env.sockets()) this.sendView(sock);
  }

  private send(sock: Socket, msg: ServerMessage) {
    try {
      sock.send(JSON.stringify(msg));
    } catch {
      // connexion déjà fermée : ignorée
    }
  }
}
