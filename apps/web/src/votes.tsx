import type { PublicPlayer, VoteRecord } from '@lg/engine';
import { useEffect, useRef, type ReactNode } from 'react';
import { play } from './sound';

type Ballots = Record<string, string | null>;

const Pic = ({ p, cls = '' }: { p: Pick<PublicPlayer, 'photoUrl' | 'pseudo'>; cls?: string }) =>
  p.photoUrl ? <img className={cls} src={p.photoUrl} alt="" /> : <span className={`${cls} face-ph`} />;

/** Sons du vote : un « toc » à chaque bulletin, un autre quand quelqu'un change d'avis. */
export function useVoteSounds(ballots: Ballots | null | undefined, key: unknown) {
  const last = useRef<{ key: unknown; ballots: Ballots }>({ key: null, ballots: {} });
  useEffect(() => {
    if (!ballots) {
      last.current = { key: null, ballots: {} };
      return;
    }
    if (last.current.key !== key) {
      last.current = { key, ballots: {} };
      play('voteStart');
    }
    const before = last.current.ballots;
    let fresh = 0;
    let changed = 0;
    for (const [voter, target] of Object.entries(ballots)) {
      if (!(voter in before)) fresh++;
      else if (before[voter] !== target) changed++;
    }
    if (changed) play('change');
    else if (fresh) play('vote');
    last.current = { key, ballots: { ...ballots } };
  }, [ballots, key]);
}

/**
 * Vote en direct sur la TV : un portrait par participant, les votants qui s'empilent au-dessus de leur cible,
 * puis une ligne d'état par joueur (vert : a voté, rouge : en attente). Les morts sont grisés.
 */
export function VoteBoard({ players, vote }: {
  players: PublicPlayer[];
  vote: { round: 1 | 2; candidates: string[]; voters: string[]; ballots: Ballots };
}) {
  const by = new Map(players.map((p) => [p.id, p]));
  const votersOf = (id: string) => Object.entries(vote.ballots).filter(([, t]) => t === id).map(([v]) => by.get(v)!).filter(Boolean);
  const blanks = Object.entries(vote.ballots).filter(([, t]) => t === null).map(([v]) => by.get(v)!).filter(Boolean);
  const eligible = players.filter((p) => p.alive && vote.voters.includes(p.id));
  const done = eligible.filter((p) => p.id in vote.ballots).length;
  useVoteSounds(vote.ballots, `${vote.round}:${vote.candidates.join()}`);

  return (
    <section className="voteboard">
      <div className="vb-head">
        <span>{vote.round === 2 ? '⚖️ Second tour' : '🗳️ Vote du village'}</span>
        <span className="vb-progress"><b>{done}</b> / {eligible.length} ont voté</span>
      </div>
      <div className="vb-grid">
        {players.map((p) => {
          const vs = votersOf(p.id);
          const out = !vote.candidates.includes(p.id);
          return (
            <div key={p.id} className={`vb-card ${p.alive ? '' : 'dead'} ${out && p.alive ? 'out' : ''} ${vs.length ? 'has' : ''}`}>
              <div className="vb-voters">
                {vs.map((v) => <Pic key={v.id} p={v} cls="vb-mini" />)}
              </div>
              <div className="vb-count">{vs.length > 0 ? `${vs.length} vote${vs.length > 1 ? 's' : ''}` : ' '}</div>
              <div className="vb-ph"><Pic p={p} cls="vb-photo" /></div>
              <div className="vb-name">{p.alive ? '' : '🪦 '}{p.pseudo}</div>
            </div>
          );
        })}
      </div>
      <ul className="vb-status">
        {eligible.map((p) => {
          const t = vote.ballots[p.id];
          const voted = p.id in vote.ballots;
          return (
            <li key={p.id} className={voted ? 'ok' : 'wait'}>
              <i />
              <b>{p.pseudo}</b>
              <span>{voted ? (t ? `a voté ${by.get(t)?.pseudo ?? '?'}` : 'ne vote contre personne') : 'en attente de vote'}</span>
            </li>
          );
        })}
      </ul>
      {blanks.length > 0 && <div className="vb-blank muted">🤷 Sans vote : {blanks.map((b) => b.pseudo).join(', ')}</div>}
    </section>
  );
}

/** Fenêtre qui monte du bas de l'écran (téléphone). */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="secondary small" onClick={onClose}>✕ Fermer</button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

/** Historique des votes : qui a voté qui, tour par tour (c'est un vote à main levée, donc public). */
export function VoteHistory({ log, players }: { log: VoteRecord[]; players: PublicPlayer[] }) {
  const name = (id: string) => players.find((p) => p.id === id)?.pseudo ?? '?';
  if (!log.length) return <p className="muted">Aucun vote pour l’instant.</p>;
  return (
    <>
      {[...log].reverse().map((r, i) => {
        const entries = Object.entries(r.ballots);
        const counts = Object.entries(r.counts).sort((a, b) => b[1] - a[1]);
        return (
          <article key={i} className="vh-block">
            <h3>Jour {r.day}{r.round === 2 ? ' · second tour' : ''}</h3>
            <div className="vh-counts">
              {counts.length ? counts.map(([id, c]) => <span key={id} className="chip">{name(id)} · {c}</span>) : <span className="muted">Aucune voix</span>}
            </div>
            <ul className="vh-lines">
              {entries.map(([voter, target]) => (
                <li key={voter}><b>{name(voter)}</b><i>→</i><span>{target ? name(target) : 'personne'}</span></li>
              ))}
            </ul>
          </article>
        );
      })}
    </>
  );
}
