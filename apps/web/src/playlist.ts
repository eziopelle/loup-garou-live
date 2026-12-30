import type { PlanView } from '@lg/engine';

/**
 * Les musiques de la partie et le moment où elles se lancent. Aucune dépendance au navigateur : tout se teste.
 * Fichiers : `apps/web/public/music/<id>.mp3` (jamais dans le dépôt, voir LISEZMOI.txt dans ce dossier).
 */
export const TRACKS = [
  { id: 'burlesque', title: 'Burlesque', artist: 'National Sweetheart' },
  { id: 'feeling-blue', title: 'Feeling Blue', artist: 'Caleb Arredondo' },
  { id: 'echo-sax-end', title: 'Echo Sax End', artist: 'Caleb Arredondo' },
  { id: 'tales-from-southern-mexico', title: 'Tales from Southern Mexico', artist: 'Jimena Contreras' },
  { id: 'death-match', title: '데블스 플랜 데스룸', artist: 'musique de fin de vote' },
  { id: 'chubina', title: 'Chubina', artist: 'Slowed' },
  { id: 'stay-the-same', title: 'Stay The Same', artist: 'Instrumental' },
  { id: 'ezra-was-right', title: 'Ezra was Right', artist: 'Grandbrothers' },
  { id: 'dichotomy', title: 'Dichotomy', artist: 'Cospe' },
  { id: 'panorama', title: 'Panorama', artist: 'au hasard' },
] as const satisfies readonly { id: string; title: string; artist: string }[];
export type TrackId = (typeof TRACKS)[number]['id'];
export const trackUrl = (id: TrackId) => `/music/${id}.mp3`;
export const trackOf = (id: string | null | undefined) => TRACKS.find((t) => t.id === id);

export type Scene = 'over' | 'voteEnd' | 'voted' | 'witch' | 'night';
/** Morceaux joués à la suite à chaque moment. Ensuite, et le reste du temps : au hasard dans TRACKS. */
export const SCENES: Record<Scene, TrackId[]> = {
  over: ['feeling-blue'],
  night: ['burlesque'],
  // Le morceau qui suivra Echo Sax End n'est pas encore choisi : l'ajouter à TRACKS, puis ici en deuxième.
  witch: ['echo-sax-end'],
  voteEnd: ['death-match'],
  voted: ['tales-from-southern-mexico'],
};
/** La musique de fin de vote démarre quand il reste ce temps. */
export const VOTE_END_MS = 30_000;

export interface MusicCue {
  scene: Scene;
  /** Unique par moment : chacun ne lance sa musique qu'une fois. */
  key: string;
}
export type MusicView = Pick<PlanView, 'status' | 'phase' | 'nightNumber' | 'dayNumber' | 'vote' | 'voteHistory'> & {
  step: { key: string; sub: 'act' | 'return' } | null;
};

const nightKey = (v: MusicView) => `night:${v.nightNumber}`;
const voteEndKey = (v: MusicView) => `voteEnd:${v.step?.key}`;

/** Le moment musical en cours, ou null. `left` : temps restant de l'étape, en ms. */
export function musicCue(v: MusicView, left: number | null): MusicCue | null {
  if (v.status === 'over') return { scene: 'over', key: 'over' };
  if (v.status !== 'running') return null;
  if (v.vote) {
    // Vote secret : `open` est faux pendant le débat, la fin du vote est la courte fenêtre qui suit.
    return v.vote.open && left !== null && left <= VOTE_END_MS ? { scene: 'voteEnd', key: voteEndKey(v) } : null;
  }
  if (v.phase === 'night') {
    // Retour compris : une Sorcière robot (mode essai) joue si vite que la TV ne verrait pas passer son choix.
    if (v.step?.key.endsWith(':witch.potions')) return { scene: 'witch', key: `witch:${v.nightNumber}` };
    return { scene: 'night', key: nightKey(v) };
  }
  const last = v.voteHistory.at(-1);
  if (last && last.day === v.dayNumber && v.phase !== 'dawn') return { scene: 'voted', key: `voted:${v.voteHistory.length}` };
  return null;
}

/**
 * Retient les moments déjà lancés. La fin du vote se réarme si le MJ ajoute du temps : sa musique
 * reviendra quand la nouvelle fin approchera.
 */
export class CueOnce {
  private fired = new Set<string>();
  /** Le moment à lancer maintenant, ou null s'il n'y en a pas ou s'il l'a déjà été. */
  next(v: MusicView, left: number | null): MusicCue | null {
    if (v.vote && left !== null && left > VOTE_END_MS) this.fired.delete(voteEndKey(v));
    const cue = musicCue(v, left);
    if (!cue || this.fired.has(cue.key)) return null;
    this.fired.add(cue.key);
    // La nuit n'a plus à se lancer après la Sorcière, même si la TV n'en a pas vu le début.
    if (cue.scene === 'witch') this.fired.add(nightKey(v));
    return cue;
  }
}

/** Tirage au hasard : tous les morceaux passent une fois avant qu'un seul ne revienne. */
export class Shuffle {
  private played = new Set<TrackId>();
  constructor(private random: () => number = Math.random) {}
  /** À appeler pour tout morceau lancé, tiré au hasard ou non. */
  mark(id: TrackId) {
    this.played.add(id);
  }
  next(available: TrackId[], current: TrackId | null): TrackId | null {
    let pool = available.filter((id) => !this.played.has(id) && id !== current);
    if (!pool.length) {
      this.played.clear();
      pool = available.filter((id) => id !== current);
      if (!pool.length) pool = available;
    }
    return pool[Math.floor(this.random() * pool.length)] ?? null;
  }
}
