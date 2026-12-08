import type { Announcement, PublicPlayer } from '@lg/engine';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ROLES, roleName } from './labels';
import { FlipCard } from './roles';
import { play } from './sound';

/** Joue une suite de « moments » : renvoie le numéro du moment en cours, relancé quand `key` change. */
export function useBeats(times: number[], key: unknown): number {
  const [i, setI] = useState(0);
  const sig = times.join(',');
  useEffect(() => {
    setI(0);
    const timers = times.map((t, idx) => (idx === 0 ? null : setTimeout(() => setI(idx), t)));
    return () => timers.forEach((t) => t && clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, sig]);
  return i;
}

/** Cadre d'une mise en scène : plein écran sur la TV, intégré sur le téléphone. */
export function Cine({ variant = '', compact, children, back }: { variant?: string; compact?: boolean; children: ReactNode; back?: ReactNode }) {
  return (
    <div className={`cine ${variant} ${compact ? 'compact' : ''}`}>
      {back}
      <div className="stack">{children}</div>
    </div>
  );
}

const Face = ({ url, className = 'face-xl' }: { url: string | null; className?: string }) =>
  url ? <img className={className} src={url} alt="" /> : <span className={`${className} face-ph`} />;

// ─────────────────────────── Aube retenue : en attendant le MJ ───────────────────────────

export function DawnWaiting({ compact }: { compact?: boolean }) {
  return (
    <Cine compact={compact} back={<span className="sun" />}>
      <span className="emoji-xl">🌅</span>
      <div className="big-text">Le village se réveille…</div>
      <div className="sub-text">
        Le MJ s’apprête à annoncer les nouvelles <span className="dots"><span>.</span><span>.</span><span>.</span></span>
      </div>
    </Cine>
  );
}

// ─────────────────────────── Annonce des morts ───────────────────────────

export interface Dead {
  id: string;
  pseudo: string;
  photoUrl: string | null;
  /** null = rôle caché. */
  role: string | null;
}

/** Morts annoncés depuis le dernier lever du jour (et grognement de l'ours). */
export function deathsOfDawn(announcements: Announcement[], players: PublicPlayer[]): { deaths: Dead[]; growl: boolean } {
  const lastDawn = [...announcements].reverse().find((a) => a.type === 'dawn');
  if (!lastDawn) return { deaths: [], growl: false };
  const today = announcements.filter((a) => a.seq >= lastDawn.seq);
  const deaths = today
    .filter((a) => a.type === 'death')
    .map((a) => {
      const p = players.find((x) => x.id === a.payload.playerId);
      return { id: String(a.payload.playerId), pseudo: p?.pseudo ?? '?', photoUrl: p?.photoUrl ?? null, role: (a.payload.role as string | null) ?? null };
    });
  return { deaths, growl: today.some((a) => a.type === 'bear.growl') };
}

type Beat = { at: number; t: 'intro' | 'night' | 'nobody' | 'drum' | 'face' | 'role' | 'summary'; k?: number };
const PER_DEATH = 9800;

/**
 * « Cette nuit… » : suspense, puis la photo du mort en grand, puis sa carte qui se retourne.
 * Lancée par le MJ (signal `cue`). Personne n'est mort : message de soulagement.
 */
export function DeathReveal({ deaths, growl, seq, compact }: { deaths: Dead[]; growl: boolean; seq: number; compact?: boolean }) {
  const beats = useMemo<Beat[]>(() => {
    const b: Beat[] = [{ at: 0, t: 'intro' }, { at: 3200, t: 'night' }];
    if (deaths.length === 0) return [...b, { at: 6600, t: 'nobody' }, { at: 11800, t: 'summary' }];
    deaths.forEach((_, k) => {
      const base = 6600 + k * PER_DEATH;
      b.push({ at: base, t: 'drum', k }, { at: base + 2300, t: 'face', k }, { at: base + 4700, t: 'role', k });
    });
    b.push({ at: 6600 + deaths.length * PER_DEATH, t: 'summary' });
    return b;
  }, [deaths.length]);
  const idx = useBeats(beats.map((b) => b.at), seq);
  const beat = beats[Math.min(idx, beats.length - 1)]!;
  const d = beat.k !== undefined ? deaths[beat.k] : undefined;
  // Bande-son : roulement de tambour, coup, accord menaçant, gong.
  useEffect(() => {
    const s: Partial<Record<Beat['t'], () => void>> = {
      intro: () => play('drumroll'),
      drum: () => play('drum'),
      face: () => play('sting'),
      role: () => play('gong'),
      nobody: () => play('gong'),
    };
    s[beat.t]?.();
  }, [idx, beat.t, seq]);
  const [flipped, setFlipped] = useState(false);
  useEffect(() => {
    setFlipped(false);
    if (beat.t !== 'role') return;
    const t = setTimeout(() => setFlipped(true), 900);
    return () => clearTimeout(t);
  }, [idx, beat.t]);
  const role = d?.role ? ROLES.find((r) => r.id === d.role) : null;

  switch (beat.t) {
    case 'intro':
      return (
        <Cine compact={compact} back={<span className="sun" />}>
          <span className="emoji-xl">🌅</span>
          <div className="big-text">Le jour se lève…</div>
        </Cine>
      );
    case 'night':
      return (
        <Cine compact={compact} variant="blood" back={<span className="vignette" />}>
          <span className="emoji-xl">🐺</span>
          <div className="big-text">Cette nuit…</div>
          <div className="sub-text">le village a-t-il été épargné ?</div>
        </Cine>
      );
    case 'nobody':
      return (
        <Cine compact={compact} back={<div className="confetti">{['🎉', '✨', '🌟', '🎊', '☀️', '🕊️'].map((e, i) => <span key={i} style={{ left: `${8 + i * 17}%`, animationDelay: `${i * 0.7}s` }}>{e}</span>)}</div>}>
          <span className="emoji-xl">😮‍💨</span>
          <div className="big-text">Personne n’est mort cette nuit !</div>
          <div className="sub-text">Les loups ont-ils dormi ? Ou la Sorcière veillait-elle… 🤔</div>
        </Cine>
      );
    case 'drum':
      return (
        <Cine compact={compact} variant="blood" back={<span className="vignette" />}>
          <span className="emoji-xl shake">🥁</span>
          <div className="big-text">La victime est…</div>
          <div className="sub-text dots"><span>●</span><span>●</span><span>●</span></div>
        </Cine>
      );
    case 'face':
      return (
        <Cine compact={compact} variant="blood" back={<span className="vignette" />}>
          <Face url={d!.photoUrl} className="face-xl dying" />
          <div className="big-text">☠️ {d!.pseudo}</div>
          <div className="sub-text">n’a pas survécu à la nuit…</div>
        </Cine>
      );
    case 'role':
      return (
        <Cine compact={compact} variant="blood">
          <div className="big-text" style={{ fontSize: compact ? '1.3rem' : undefined }}>☠️ {d!.pseudo}</div>
          <div className="roles-row">
            {role ? (
              <FlipCard roleId={role.id} name={role.name} description={role.description} shown={flipped} />
            ) : (
              <div className="big-text">🤐 Son rôle reste secret…</div>
            )}
          </div>
          <div className="sub-text">{flipped && role ? `Son rôle était : ${roleName(role.id)} !` : 'Son rôle était…'}</div>
        </Cine>
      );
    case 'summary':
      return <DawnSummary deaths={deaths} growl={growl} compact={compact} />;
  }
}

export function DawnSummary({ deaths, growl, compact }: { deaths: Dead[]; growl: boolean; compact?: boolean }) {
  return (
    <Cine compact={compact}>
      <div className="big-text">{deaths.length === 0 ? '☀️ Une nuit paisible' : `☀️ Le village pleure ${deaths.length} mort${deaths.length > 1 ? 's' : ''}`}</div>
      {growl && <div className="growl">🐻 Le MJ grogne ! Un loup est tout près…</div>}
      <div className="summary-row">
        {deaths.map((d) => (
          <div className="sum" key={d.id}>
            <Face url={d.photoUrl} className="" />
            <div>{d.pseudo}</div>
            <div className="badge">{d.role ? `${roleName(d.role)}` : 'rôle caché'}</div>
          </div>
        ))}
      </div>
      <div className="sub-text">Place au débat : qui est le loup parmi vous ? 🗳️</div>
    </Cine>
  );
}
