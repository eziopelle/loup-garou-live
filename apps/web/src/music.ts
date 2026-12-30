import { useEffect, useRef, useState } from 'react';
import type { MusicNow, MusicState } from './net';
import { CueOnce, SCENES, Shuffle, TRACKS, trackOf, trackUrl, type MusicView, type TrackId } from './playlist';
import { onSound, useSoundState, type SoundName } from './sound';

const TICK_MS = 50;
const FADE_MS = 900;
const RETRY_MS = 30_000;
/** Pendant ces effets sonores, la musique baisse (durée en ms). */
const DUCK: Partial<Record<SoundName, number>> = { drumroll: 4500, sting: 2200, rooster: 2200, wolf: 2600, gong: 2200, voteStart: 1800, potion: 1200, whoosh: 1400 };
const DUCK_LEVEL = 0.3;

/** Un silence très court : le jouer pendant un clic autorise le lecteur à démarrer seul ensuite (exigé par Safari). */
const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQIAAAAAAA==';

interface Voice {
  el: HTMLAudioElement;
  gain: number;
  /** Faux : la voix s'éteint en fondu, ou attend son prochain morceau. */
  lead: boolean;
}

/** Le lecteur de la TV : un morceau à la fois, en fondu enchaîné, et au hasard quand rien n'est prévu. */
class Jukebox {
  private files = new Map<TrackId, Promise<string | null>>();
  private missing = new Set<TrackId>();
  /** Deux lecteurs qui se relaient, créés une fois pour toutes : l'autorisation du navigateur leur reste acquise. */
  private voices: Voice[] = [this.voice(), this.voice()];
  private current: TrackId | null = null;
  private queue: TrackId[] = [];
  private shuffle = new Shuffle();
  /** Change à chaque lancement : un chargement dépassé est abandonné. */
  private turn = 0;
  private on = true;
  private muted = false;
  private blocked = false;
  private volume = 0.6;
  private duckUntil = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private ticker = setInterval(() => this.tick(), TICK_MS);
  private offSound = onSound((name) => {
    this.duckUntil = Math.max(this.duckUntil, Date.now() + (DUCK[name] ?? 0));
  });
  constructor(private report: (now: MusicNow) => void) {
    window.addEventListener('click', this.unlock);
    window.addEventListener('keydown', this.unlock);
    void this.preload();
  }

  destroy() {
    window.removeEventListener('click', this.unlock);
    window.removeEventListener('keydown', this.unlock);
    this.turn++;
    clearInterval(this.ticker);
    clearTimeout(this.retry);
    this.offSound();
    for (const v of this.voices) v.el.pause();
    for (const f of this.files.values()) void f.then((url) => url && URL.revokeObjectURL(url));
  }

  /** Enchaîne ces morceaux, puis reprend au hasard. */
  playList(ids: TrackId[]) {
    if (!this.on) return;
    this.queue = [...ids];
    this.advance();
  }

  /** Morceau suivant : la suite prévue, sinon au hasard. */
  advance() {
    clearTimeout(this.retry);
    const turn = ++this.turn;
    const available = TRACKS.map((t) => t.id).filter((id) => !this.missing.has(id));
    let id = this.queue.shift();
    while (id && this.missing.has(id)) id = this.queue.shift();
    const next = id ?? this.shuffle.next(available, this.current);
    if (!next) {
      this.fadeOut();
      this.current = null;
      this.tell();
      this.retry = setTimeout(() => {
        this.missing.clear();
        this.advance();
      }, RETRY_MS);
      return;
    }
    void this.file(next).then((url) => {
      if (turn !== this.turn) return;
      if (!url) return this.advance();
      this.start(next, url);
    });
  }

  setOn(on: boolean) {
    if (on === this.on) return;
    this.on = on;
    if (on) return this.advance();
    this.turn++;
    clearTimeout(this.retry);
    this.queue = [];
    this.current = null;
    this.fadeOut();
    this.tell();
  }

  /** Ce morceau est-il déjà en cours ? */
  isPlaying(id: TrackId | undefined) {
    return id !== undefined && this.current === id;
  }

  get isOff() {
    return !this.on;
  }

  setVolume(percent: number) {
    // Courbe plus naturelle à l'oreille qu'une échelle linéaire.
    this.volume = (percent / 100) ** 1.5;
  }

  /** Son de la TV coupé ou rétabli. */
  setMuted(muted: boolean) {
    this.muted = muted;
    const v = this.lead();
    if (v) {
      if (muted) v.el.pause();
      else if (v.el.paused && !v.el.ended) this.run(v);
    }
    this.tell();
  }

  tell() {
    const status = !this.on ? 'stopped' : !this.current ? (this.missing.size === TRACKS.length ? 'missing' : 'loading') : this.muted ? 'muted' : this.blocked ? 'blocked' : 'playing';
    this.report({ track: this.current, status, missing: [...this.missing] });
  }

  private voice(): Voice {
    const v: Voice = { el: new Audio(), gain: 0, lead: false };
    v.el.volume = 0;
    v.el.onended = () => {
      if (v.lead) this.advance();
    };
    v.el.onerror = () => {
      if (!v.lead || !this.current) return;
      this.missing.add(this.current);
      this.advance();
    };
    return v;
  }

  /** Un clic ou une touche sur la TV : le navigateur accepte alors de jouer du son. */
  private unlock = () => {
    for (const v of this.voices) {
      if (v.lead) {
        if (!this.muted && v.el.paused) this.run(v);
      } else if (!v.el.src) {
        v.el.src = SILENCE;
        void v.el.play().catch(() => v.el.removeAttribute('src'));
      }
    }
  };

  private lead() {
    return this.voices.find((v) => v.lead);
  }

  private start(id: TrackId, url: string) {
    const voice = this.voices.find((v) => !v.lead)!;
    this.fadeOut();
    this.current = id;
    this.shuffle.mark(id);
    voice.gain = 0;
    voice.lead = true;
    voice.el.volume = 0;
    voice.el.src = url;
    if (this.muted) this.tell();
    else this.run(voice);
  }

  private run(v: Voice) {
    v.el.play().then(
      () => {
        this.blocked = false;
        this.tell();
      },
      (e: DOMException) => {
        if (e.name !== 'NotAllowedError' || !v.lead) return;
        this.blocked = true;
        this.tell();
      },
    );
  }

  private fadeOut() {
    for (const v of this.voices) v.lead = false;
  }

  private tick() {
    const step = TICK_MS / FADE_MS;
    const level = Date.now() < this.duckUntil ? DUCK_LEVEL : 1;
    for (const v of this.voices) {
      const target = v.lead ? level : 0;
      v.gain = v.gain < target ? Math.min(target, v.gain + step) : Math.max(target, v.gain - step);
      v.el.volume = v.gain * this.volume;
      if (!v.lead && v.gain === 0 && !v.el.paused) v.el.pause();
    }
  }

  /**
   * Morceau entier en mémoire : il démarre pile au bon moment et une coupure du wifi ne l'arrête pas.
   * Renvoie null si le fichier n'est pas déployé (le serveur répond alors la page de l'app).
   */
  private file(id: TrackId): Promise<string | null> {
    let p = this.files.get(id);
    if (!p) {
      p = fetch(trackUrl(id))
        .then(async (r) => (r.ok && (r.headers.get('content-type') ?? '').startsWith('audio') ? URL.createObjectURL(await r.blob()) : null))
        .catch(() => null)
        .then((url) => {
          if (url) this.missing.delete(id);
          else {
            this.missing.add(id);
            this.files.delete(id);
          }
          return url;
        });
      this.files.set(id, p);
    }
    return p;
  }

  private async preload() {
    for (const t of TRACKS) await this.file(t.id);
    this.tell();
  }
}

/**
 * Vrai dans un seul onglet TV à la fois : ouvrir la TV deux fois sur l'ordinateur du MJ ne superpose pas
 * deux musiques. Quand cet onglet se ferme, un autre prend le relais.
 */
function useSoleTv(code: string): boolean {
  const [sole, setSole] = useState(!navigator.locks);
  useEffect(() => {
    if (!navigator.locks) return;
    const waiting = new AbortController();
    let release = () => {};
    navigator.locks
      .request(`lg.music.${code}`, { signal: waiting.signal }, () => {
        setSole(true);
        return new Promise<void>((r) => (release = r));
      })
      .catch(() => {});
    return () => {
      waiting.abort();
      release();
      setSole(false);
    };
  }, [code]);
  return sole;
}

/** Musique de la TV : suit la partie, et obéit au MJ. À monter une seule fois, tant que l'écran est ouvert. */
export function TvMusic({ code, v, music, welcome, report }: { code: string; v: MusicView & { timer: { deadline: number | null; paused: boolean; remaining: number | null } }; music: MusicState | null; welcome: unknown; report: (now: MusicNow) => void }) {
  const box = useRef<Jukebox | null>(null);
  const sound = useSoundState();
  const view = useRef(v);
  view.current = v;
  const seq = useRef<number | null>(null);

  // Le lecteur attend l'état du MJ (volume, musique coupée) avant de démarrer.
  const sole = useSoleTv(code);
  const known = music !== null && sole;
  useEffect(() => {
    if (!known) return;
    const cues = new CueOnce();
    const j = new Jukebox(report);
    box.current = j;
    if (!sound.enabled) j.setMuted(true);
    j.setVolume(music.volume);
    j.setOn(music.on);
    seq.current = music.seq;
    const check = () => {
      const { deadline, paused, remaining } = view.current.timer;
      const left = paused ? remaining : deadline === null ? null : deadline - Date.now();
      const cue = cues.next(view.current, left);
      if (!cue) return false;
      // Temps ajouté pendant la musique de fin de vote : si elle joue encore, elle ne repart pas du début.
      if (cue.scene === 'voteEnd' && j.isPlaying(SCENES.voteEnd[0])) return true;
      j.playList(SCENES[cue.scene]);
      return true;
    };
    if (!check() && music.on) j.advance();
    const t = setInterval(check, 250);
    return () => {
      clearInterval(t);
      j.destroy();
      box.current = null;
    };
  }, [known, report]);

  useEffect(() => {
    const j = box.current;
    if (!j || !music) return;
    j.setVolume(music.volume);
    if (seq.current === music.seq) return;
    seq.current = music.seq;
    const track = trackOf(music.track);
    if (!music.on) j.setOn(false);
    else {
      const wasOff = j.isOff;
      if (wasOff) j.setOn(true);
      if (track) j.playList([track.id]);
      else if (!wasOff) j.playList([]);
    }
  }, [music]);

  useEffect(() => box.current?.setMuted(!sound.enabled), [sound.enabled, sound.ready]);
  // Reconnexion : le serveur a oublié ce que joue la TV.
  useEffect(() => box.current?.tell(), [welcome]);
  return null;
}
