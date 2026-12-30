import type { Announcement, PublicPlayer } from '@lg/engine';
import { Bird, Heartbeat, PawPrint, Scales, SunHorizon } from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Avatar } from './brand';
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

const Face = ({ d, className = 'face-xl' }: { d: { id: string; pseudo: string; photoUrl: string | null }; className?: string }) => (
  <Avatar p={d} className={className} />
);
/** Grand pictogramme d'une mise en scène. */
const Big = ({ children, cls = '' }: { children: ReactNode; cls?: string }) => <span className={`emoji-xl icon-xl ${cls}`}>{children}</span>;

// ─────────────────────────── Aube retenue : en attendant le MJ ───────────────────────────

export function DawnWaiting({ compact }: { compact?: boolean }) {
  return (
    <Cine compact={compact} back={<span className="sun" />}>
      <Big><SunHorizon /></Big>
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
          <Big><SunHorizon /></Big>
          <div className="big-text">Le jour se lève…</div>
        </Cine>
      );
    case 'night':
      return (
        <Cine compact={compact} variant="blood" back={<span className="vignette" />}>
          <Big cls="wolf"><PawPrint /></Big>
          <div className="big-text">Cette nuit…</div>
          <div className="sub-text">le village a-t-il été épargné ?</div>
        </Cine>
      );
    case 'nobody':
      return (
        <Cine compact={compact} back={<span className="sun" />}>
          <Big><Bird /></Big>
          <div className="big-text">Personne n’est mort cette nuit</div>
          <div className="sub-text">Les loups ont-ils dormi ? Ou la Sorcière veillait-elle…</div>
        </Cine>
      );
    case 'drum':
      return (
        <Cine compact={compact} variant="blood" back={<span className="vignette" />}>
          <Big cls="beat"><Heartbeat /></Big>
          <div className="big-text">La victime est…</div>
          <div className="sub-text dots"><span>●</span><span>●</span><span>●</span></div>
        </Cine>
      );
    case 'face':
      return (
        <Cine compact={compact} variant="blood" back={<span className="vignette" />}>
          <Face d={d!} className="face-xl dying" />
          <div className="display-name">{d!.pseudo}</div>
          <div className="sub-text">n’a pas survécu à la nuit…</div>
        </Cine>
      );
    case 'role':
      return (
        <Cine compact={compact} variant="blood">
          <div className="display-name sm">{d!.pseudo}</div>
          <div className="roles-row">
            {role ? (
              <FlipCard roleId={role.id} name={role.name} description={role.description} shown={flipped} bare={!compact} />
            ) : (
              <div className="big-text">Son rôle reste secret…</div>
            )}
          </div>
          {!(flipped && role) && <div className="sub-text">Son rôle était…</div>}
        </Cine>
      );
    case 'summary':
      return <DawnSummary deaths={deaths} growl={growl} compact={compact} />;
  }
}

export function DawnSummary({ deaths, growl, compact }: { deaths: Dead[]; growl: boolean; compact?: boolean }) {
  return (
    <Cine compact={compact}>
      <div className="big-text">{deaths.length === 0 ? 'Une nuit paisible' : `Le village pleure ${deaths.length} mort${deaths.length > 1 ? 's' : ''}`}</div>
      {growl && <div className="growl"><PawPrint /> Le MJ grogne ! Un loup est tout près…</div>}
      <div className="summary-row">
        {deaths.map((d) => (
          <div className="sum" key={d.id}>
            <Face d={d} className="" />
            <div>{d.pseudo}</div>
            <div className="badge">{d.role ? `${roleName(d.role)}` : 'rôle caché'}</div>
          </div>
        ))}
      </div>
      <div className="sub-text">Place au débat : qui est le loup parmi vous ?</div>
    </Cine>
  );
}

// ─────────────────────────── Verdict du vote ───────────────────────────

export interface Verdict {
  seq: number;
  kind: 'eliminated' | 'spared' | 'nobody';
  who: Dead | null;
  /** Le rôle ne sera pas dévoilé : la Servante l'a pris (son pseudo, s'il est connu). */
  hidden: boolean;
  maid: string | null;
}

const VERDICT_MS = 13_000;

/**
 * Le résultat du vote qui vient de tomber, le temps de l'animation (puis null). Un résultat déjà connu à
 * l'ouverture de la page ne se rejoue pas.
 */
export function useVerdict(announcements: Announcement[], players: PublicPlayer[]): Verdict | null {
  const last = [...announcements].reverse().find((a) => a.type === 'vote.result');
  const baseline = useRef<number | null>(null);
  if (baseline.current === null) baseline.current = last?.seq ?? 0;
  const [active, setActive] = useState<number | null>(null);
  const since = useRef(0);
  const waited = useRef(false);
  const id = last ? ((last.payload.eliminated ?? last.payload.spared ?? null) as string | null) : null;
  const p = id ? players.find((x) => x.id === id) : undefined;
  const death = id && last ? announcements.find((a) => a.type === 'death' && a.seq > last.seq && a.payload.playerId === id) : undefined;
  const role = (death?.payload.role as string | null) ?? p?.revealedRole ?? null;
  // Mort annoncée sans rôle : la Servante l'a pris, il n'y a plus rien à attendre.
  const hidden = Boolean(death) && !role;
  const took = hidden ? announcements.find((a) => a.type === 'maid.took' && a.seq > last!.seq) : undefined;
  const waitingRole = Boolean(last?.payload.eliminated) && !role && !hidden;
  useEffect(() => {
    if (!last || last.seq <= baseline.current!) return;
    baseline.current = last.seq;
    since.current = Date.now();
    setActive(last.seq);
    if ('vibrate' in navigator) navigator.vibrate([300, 150, 300]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last?.seq]);
  // Fin de l'animation : 13 s ; si le rôle est retenu (pause de la Servante), 7 s après sa révélation (40 s au plus).
  // Si la Servante agit tout de suite, l'animation va quand même à son terme.
  useEffect(() => {
    if (active === null) return;
    if (waitingRole) waited.current = true;
    const ms = waitingRole ? 40_000 : waited.current ? Math.max(7_000, VERDICT_MS - (Date.now() - since.current)) : VERDICT_MS;
    const t = setTimeout(() => {
      setActive(null);
      waited.current = false;
    }, ms);
    return () => clearTimeout(t);
  }, [active, waitingRole]);
  if (!last || active !== last.seq) return null;
  return {
    seq: last.seq,
    kind: last.payload.eliminated ? 'eliminated' : last.payload.spared ? 'spared' : 'nobody',
    who: p ? { id: p.id, pseudo: p.pseudo, photoUrl: p.photoUrl, role } : null,
    hidden,
    maid: players.find((x) => x.id === took?.payload.playerId)?.pseudo ?? null,
  };
}

/** « Le village a tranché… » : roulement de tambour, photo du condamné, puis sa carte qui se retourne. */
export function VerdictReveal({ verdict, compact }: { verdict: Verdict; compact?: boolean }) {
  const idx = useBeats([0, 3600, 6800], verdict.seq);
  useEffect(() => {
    play(idx === 0 ? 'drumroll' : idx === 1 ? 'sting' : 'gong');
  }, [idx, verdict.seq]);
  const [flipped, setFlipped] = useState(false);
  useEffect(() => {
    setFlipped(false);
    if (idx !== 2) return;
    const t = setTimeout(() => setFlipped(true), 700);
    return () => clearTimeout(t);
  }, [idx]);
  const w = verdict.who;
  const role = w?.role ? ROLES.find((r) => r.id === w.role) : null;

  if (idx === 0)
    return (
      <Cine variant="blood" compact={compact} back={<div className="vignette" />}>
        <Big><Scales /></Big>
        <div className="big-text">Le village a tranché…</div>
        <div className="sub-text">Les bulletins sont comptés <span className="dots"><span>.</span><span>.</span><span>.</span></span></div>
      </Cine>
    );
  if (verdict.kind === 'nobody' || !w)
    return (
      <Cine compact={compact}>
        <Big><Bird /></Big>
        <div className="big-text">Personne n’est éliminé</div>
        <div className="sub-text">Le village n’a pas réussi à se décider</div>
      </Cine>
    );
  if (verdict.kind === 'spared')
    return (
      <Cine compact={compact}>
        <Face d={w} />
        <div className="display-name">{w.pseudo}</div>
        <div className="big-text">est épargné(e) !</div>
        <div className="sub-text">Le sort en a décidé autrement…</div>
      </Cine>
    );
  if (idx === 1)
    return (
      <Cine variant="blood" compact={compact} back={<div className="vignette" />}>
        <Face d={w} className="face-xl dying" />
        <div className="display-name">{w.pseudo}</div>
        <div className="sub-text">est éliminé(e) par le village…</div>
      </Cine>
    );
  if (verdict.hidden)
    return (
      <Cine variant="blood" compact={compact}>
        <div className="display-name sm">{w.pseudo}</div>
        <div className="big-text">Son rôle reste secret…</div>
        {verdict.maid && <div className="sub-text">{verdict.maid} était la Servante dévouée : elle prend son rôle.</div>}
      </Cine>
    );
  return (
    <Cine variant="blood" compact={compact}>
      <div className="display-name sm">{w.pseudo}</div>
      <FlipCard roleId={role?.id ?? null} name={role?.name ?? ''} description={role?.description ?? ''} shown={flipped && !!role} bare={!compact} />
      {!(role && flipped) && <div className="sub-text">Son rôle était <span className="dots"><span>.</span><span>.</span><span>.</span></span></div>}
    </Cine>
  );
}
