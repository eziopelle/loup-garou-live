import { describe, expect, it } from 'vitest';
import { SCENES, Shuffle, TRACKS, musicCue, trackOf, type MusicView } from '../src/playlist';

const view = (p: Partial<MusicView> = {}): MusicView => ({ status: 'running', phase: 'night', nightNumber: 1, dayNumber: 0, vote: null, voteHistory: [], step: { key: '3:seer.visit', sub: 'act' }, ...p });
const vote = (open: boolean) => ({ round: 1 as const, candidates: [], voters: [], ballots: {}, secret: !open, open, votedCount: 0, allIn: false });
const record = { day: 1, round: 1 as const, ballots: {}, counts: {} };

describe('Moments musicaux', () => {
  it('rien de prévu au lobby, au lancement et à l’aube', () => {
    expect(musicCue(view({ status: 'lobby', phase: 'lobby' }), null)).toBeNull();
    expect(musicCue(view({ phase: 'launch' }), 1000)).toBeNull();
    expect(musicCue(view({ phase: 'dawn', dayNumber: 2, voteHistory: [record] }), 1000)).toBeNull();
  });
  it('nuit, Sorcière, puis la même nuit (donc pas de second lancement)', () => {
    const night = musicCue(view(), 9e4);
    expect(night?.scene).toBe('night');
    expect(musicCue(view({ step: { key: '6:witch.potions', sub: 'act' } }), 9e4)?.scene).toBe('witch');
    expect(musicCue(view({ step: { key: '6:witch.potions', sub: 'return' } }), 9e4)).toEqual(night);
    expect(musicCue(view({ nightNumber: 2 }), 9e4)?.key).not.toBe(night?.key);
  });
  it('fin du vote : 30 s avant la fin, jamais pendant le débat d’un vote secret', () => {
    const v = view({ phase: 'vote', dayNumber: 1, vote: vote(true), step: { key: '9:vote', sub: 'act' } });
    expect(musicCue(v, 30_001)).toBeNull();
    expect(musicCue(v, 30_000)?.scene).toBe('voteEnd');
    expect(musicCue({ ...v, vote: vote(false) }, 5_000)).toBeNull();
  });
  it('vote validé, y compris au second tour, mais pas le lendemain', () => {
    const v = view({ phase: 'tie', dayNumber: 1, voteHistory: [record] });
    const first = musicCue(v, 1);
    expect(first?.scene).toBe('voted');
    expect(musicCue({ ...v, phase: 'return' }, 1)).toEqual(first);
    expect(musicCue({ ...v, phase: 'reveal', voteHistory: [record, { ...record, round: 2 }] }, 1)?.key).not.toBe(first?.key);
    expect(musicCue({ ...v, phase: 'reaction', dayNumber: 2 }, 1)).toBeNull();
  });
  it('la fin de partie l’emporte sur tout', () => {
    expect(musicCue(view({ status: 'over', phase: 'over', dayNumber: 1, voteHistory: [record] }), null)?.scene).toBe('over');
  });
  it('chaque moment ne cite que des morceaux connus', () => {
    for (const id of Object.values(SCENES).flat()) expect(trackOf(id)).toBeDefined();
  });
});

describe('Hasard', () => {
  it('passe tous les morceaux avant d’en rejouer un, sans doublon à la jointure', () => {
    const all = TRACKS.map((t) => t.id);
    const s = new Shuffle();
    const out: (typeof all)[number][] = [];
    for (let i = 0; i < all.length * 20; i++) {
      const id = s.next(all, out.at(-1) ?? null)!;
      s.mark(id);
      out.push(id);
    }
    expect(new Set(out.slice(0, all.length)).size).toBe(all.length);
    expect(out.every((id, i) => id !== out[i - 1])).toBe(true);
  });
  it('un seul fichier : il tourne en boucle ; aucun : silence', () => {
    const s = new Shuffle();
    s.mark('chubina');
    expect(s.next(['chubina'], 'chubina')).toBe('chubina');
    expect(s.next([], null)).toBeNull();
  });
});
