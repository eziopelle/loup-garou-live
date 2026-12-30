import { useEffect, useRef, useState } from 'react';
import type { MusicNow, MusicState } from '../net';
import { TRACKS, trackOf } from '../playlist';

/** Musique de la TV, toujours sous la main du MJ en bas de son écran : morceau en cours, choix, hasard, volume. */
export function MusicBar({ music, now, cmd }: { music: MusicState | null; now: MusicNow | null; cmd: (c: unknown) => void }) {
  const [open, setOpen] = useState(false);
  const [volume, setVolume] = useState(music?.volume ?? 60);
  const sent = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (music) setVolume(music.volume);
  }, [music?.volume]);
  if (!music) return null;
  const order = (o: object) => cmd({ type: 'mj.music', ...o });
  const changeVolume = (val: number) => {
    setVolume(val);
    clearTimeout(sent.current);
    sent.current = setTimeout(() => order({ op: 'volume', volume: val }), 150);
  };
  const title = trackOf(now?.track)?.title;
  const text = !now
    ? 'Ouvre la 📺 TV pour entendre la musique'
    : now.status === 'blocked'
      ? `Clique une fois sur la TV pour lancer « ${title} »`
      : now.status === 'muted'
        ? 'Le son est coupé sur la TV'
        : now.status === 'stopped'
          ? 'Musique arrêtée'
          : now.status === 'missing'
            ? 'Aucun fichier de musique en ligne'
            : (title ?? 'Chargement…');
  return (
    <aside className="music-bar" aria-label="Musique">
      {open && (
        <div className="music-list">
          {TRACKS.map((t) => {
            const missing = now?.missing.includes(t.id);
            const on = now?.track === t.id;
            return (
              <button key={t.id} className={on ? '' : 'secondary'} disabled={missing} aria-pressed={on} onClick={() => order({ op: 'play', track: t.id })}>
                <b>{t.title}</b>
                <small>{missing ? 'fichier absent' : t.artist}</small>
              </button>
            );
          })}
          <p className="muted small">Le morceau choisi démarre tout de suite sur la TV. Le prochain grand moment de la partie (nuit, Sorcière, fin du vote…) relance sa propre musique.</p>
        </div>
      )}
      <div className="music-main">
        <span className="music-now" aria-live="polite">🎵 {text}</span>
        <button className="small" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Fermer' : 'Choisir un son'}</button>
        <button className="secondary small" onClick={() => order({ op: 'next' })}>{music.on ? '🔀 Au hasard' : '▶ Relancer'}</button>
        {music.on && <button className="secondary small" onClick={() => order({ op: 'stop' })}>⏹ Arrêter</button>}
        <label className="music-vol">Volume <input type="range" min={0} max={100} step={5} value={volume} onChange={(e) => changeVolume(Number(e.target.value))} /></label>
      </div>
    </aside>
  );
}
