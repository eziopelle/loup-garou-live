import type { LiveVote, PublicPlayer, VoteRecord } from '@lg/engine';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { play } from './sound';

type Ballots = Record<string, string | null>;

const Pic = ({ p, cls = '', style }: { p: Pick<PublicPlayer, 'photoUrl' | 'pseudo'>; cls?: string; style?: CSSProperties }) =>
  p.photoUrl ? <img className={cls} src={p.photoUrl} alt="" style={style} /> : <span className={`${cls} face-ph`} style={style} />;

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
 * Vote sur la TV : un portrait par participant (morts grisés), les votants empilés au-dessus de leur cible,
 * puis une ligne d'état par joueur (vert : a voté, rouge : en attente).
 *  - vote en direct : tout se voit au fur et à mesure ;
 *  - vote secret : débat, puis fenêtre de vote où l'on ne voit que le nombre de bulletins reçus ;
 *  - résultat (`record`) : dévoilement de tous les bulletins, un par un, avec roulement de tambour.
 */
export function VoteBoard({ players, vote, record }: { players: PublicPlayer[]; vote?: LiveVote | null; record?: VoteRecord }) {
  const by = new Map(players.map((p) => [p.id, p]));
  const reveal = !vote && !!record;
  const ballots: Ballots = vote ? vote.ballots : (record?.ballots ?? {});
  const candidates = vote ? vote.candidates : Object.keys(record?.counts ?? {});
  const voterIds = vote ? vote.voters : Object.keys(record?.ballots ?? {});
  const hidden = !!vote?.secret;
  const order = Object.keys(ballots);
  const delay = (voterId: string) => (reveal ? `${0.8 + order.indexOf(voterId) * 0.55}s` : undefined);
  const votersOf = (id: string) => Object.entries(ballots).filter(([, t]) => t === id).map(([v]) => by.get(v)!).filter(Boolean);
  const blanks = Object.entries(ballots).filter(([, t]) => t === null).map(([v]) => by.get(v)!).filter(Boolean);
  const eligible = players.filter((p) => voterIds.includes(p.id) && (p.alive || reveal));
  const done = vote ? vote.votedCount : order.length;
  useVoteSounds(hidden ? null : vote?.ballots, vote ? `${vote.round}:${vote.candidates.join()}` : null);
  const openKey = vote?.secret ? (vote.open ? 'open' : 'debate') : null;
  useEffect(() => {
    if (openKey === 'open') play('voteStart');
  }, [openKey]);
  useEffect(() => {
    if (!reveal) return;
    play('drumroll');
    play('sting', 1000 + order.length * 550);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reveal, record?.day, record?.round]);

  const title = reveal
    ? `🗳️ Résultat du vote${record!.round === 2 ? ' · second tour' : ''}`
    : hidden
      ? vote!.open
        ? '🤫 Vote secret : votez maintenant !'
        : '🗣️ Débat · le vote secret ouvre à la fin du timer'
      : vote!.round === 2
        ? '⚖️ Second tour'
        : '🗳️ Vote du village';

  return (
    <section className={`voteboard ${reveal ? 'reveal' : ''} ${hidden ? 'secret' : ''}`}>
      <div className="vb-head">
        <span>{title}</span>
        {!(hidden && !vote!.open) && <span className="vb-progress"><b>{done}</b> / {eligible.length} {reveal ? 'votants' : 'ont voté'}</span>}
      </div>
      <div className="vb-grid">
        {players.map((p) => {
          const vs = hidden ? [] : votersOf(p.id);
          const out = vote ? !candidates.includes(p.id) : false;
          return (
            <div key={p.id} className={`vb-card ${p.alive ? '' : 'dead'} ${out && p.alive ? 'out' : ''} ${vs.length ? 'has' : ''}`}>
              <div className="vb-voters">
                {vs.map((v) => <Pic key={v.id} p={v} cls="vb-mini" style={{ animationDelay: delay(v.id) }} />)}
              </div>
              <div className="vb-count" style={{ animationDelay: reveal && vs.length ? delay(vs[vs.length - 1]!.id) : undefined }}>
                {vs.length > 0 ? `${vs.length} vote${vs.length > 1 ? 's' : ''}` : '\u00a0'}
              </div>
              <div className="vb-ph"><Pic p={p} cls="vb-photo" /></div>
              <div className="vb-name">{p.alive ? '' : '🪦 '}{p.pseudo}</div>
            </div>
          );
        })}
      </div>
      {hidden ? (
        <div className="vb-secret">
          {vote!.open ? `🤫 ${done} bulletin${done > 1 ? 's' : ''} reçu${done > 1 ? 's' : ''} sur ${eligible.length} · personne ne voit les votes avant la fin` : '🗣️ Débattez ! Chacun aura quelques secondes pour voter en secret.'}
        </div>
      ) : (
        <ul className="vb-status">
          {eligible.map((p) => {
            const t = ballots[p.id];
            const voted = p.id in ballots;
            return (
              <li key={p.id} className={voted ? 'ok' : 'wait'} style={{ animationDelay: delay(p.id) }}>
                <i />
                <b>{p.pseudo}</b>
                <span>{voted ? (t ? `a voté ${by.get(t)?.pseudo ?? '?'}` : 'ne vote contre personne') : reveal ? 'n’a pas voté' : 'en attente de vote'}</span>
              </li>
            );
          })}
        </ul>
      )}
      {!hidden && blanks.length > 0 && <div className="vb-blank muted">🤷 Sans vote : {blanks.map((b) => b.pseudo).join(', ')}</div>}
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
