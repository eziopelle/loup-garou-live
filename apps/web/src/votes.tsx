import type { LiveVote, PublicPlayer, VoteRecord } from '@lg/engine';
import { Check, EyeSlash, Hourglass, X } from '@phosphor-icons/react';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Avatar } from './brand';
import { play } from './sound';

type Ballots = Record<string, string | null>;

const Pic = ({ p, cls = '', style }: { p: Pick<PublicPlayer, 'photoUrl' | 'pseudo'> & { id?: string }; cls?: string; style?: CSSProperties }) => (
  <Avatar p={p} className={cls} style={style} />
);

/** Grille la plus carrée possible : jusqu'à 5 colonnes, 15 joueurs tiennent sur 3 rangées sans défiler. */
export function gridShape(n: number): { cols: number; rows: number } {
  const rows = n <= 5 ? 1 : n <= 10 ? 2 : 3;
  const cols = Math.min(Math.max(1, Math.ceil(n / rows)), n > 15 ? 6 : 5);
  return { cols, rows: Math.ceil(n / cols) };
}

/**
 * TV pendant le choix des loups : tous les joueurs en grand, les morts grisés, pour que les loups
 * puissent désigner leur victime au MJ du doigt. Aucune information secrète.
 */
export function PlayersBoard({ players }: { players: PublicPlayer[] }) {
  const { cols, rows } = gridShape(players.length);
  return (
    <section className="voteboard playersboard">
      <div className="vb-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
        {players.map((p) => (
          <div key={p.id} className={`vb-card ${p.alive ? '' : 'dead'}`}>
            <div className="vb-ph"><Pic p={p} cls="vb-photo" /></div>
            <div className="vb-name">{p.pseudo}</div>
          </div>
        ))}
      </div>
      <p className="playersboard-hint">Les loups désignent leur victime au MJ, en silence.</p>
    </section>
  );
}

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
    ? `Résultat du vote${record!.round === 2 ? ' · second tour' : ''}`
    : hidden
      ? vote!.open
        ? 'Vote secret : votez maintenant !'
        : 'Débat en cours'
      : vote!.allIn
        ? 'Tout le monde a voté\u00a0!'
        : vote!.round === 2
          ? 'Second tour'
          : 'Qui est le loup\u00a0?';
  const counts = new Map(players.map((p) => [p.id, hidden ? 0 : votersOf(p.id).length]));
  const top = Math.max(0, ...counts.values());
  const { cols, rows } = gridShape(players.length);

  return (
    <section className={`voteboard ${reveal ? 'reveal' : ''} ${hidden ? 'secret' : ''}`}>
      <div className="vb-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
        {players.map((p) => {
          const vs = hidden ? [] : votersOf(p.id);
          const out = vote ? !candidates.includes(p.id) : false;
          const lead = top > 0 && vs.length === top;
          return (
            <div key={p.id} className={`vb-card ${p.alive ? '' : 'dead'} ${out && p.alive ? 'out' : ''} ${vs.length ? 'has' : ''} ${lead ? 'lead' : ''}`}>
              <div className="vb-ph">
                <Pic p={p} cls="vb-photo" />
                {vs.length > 0 && (
                  <span className="vb-big" style={{ animationDelay: reveal ? delay(vs[vs.length - 1]!.id) : undefined }} aria-label={`${vs.length} vote${vs.length > 1 ? 's' : ''}`}>
                    {vs.length}
                  </span>
                )}
                <div className="vb-voters">
                  {vs.map((v) => <Pic key={v.id} p={v} cls="vb-mini" style={{ animationDelay: delay(v.id) }} />)}
                </div>
              </div>
              <div className="vb-name">{p.pseudo}</div>
            </div>
          );
        })}
      </div>
      <aside className="vb-side">
        <h2 className="vb-title">{title}</h2>
        {!(hidden && !vote!.open) && (
          <div className="vb-progress"><b>{done}</b><span>/ {eligible.length}</span><small>{reveal ? 'votants' : 'ont voté'}</small></div>
        )}
        {hidden ? (
          <div className="vb-secret">
            <EyeSlash size="2em" />
            <p>{vote!.open ? 'Personne ne voit les votes avant la fin.' : 'Débattez ! À la fin du timer, chacun aura quelques secondes pour voter en secret.'}</p>
          </div>
        ) : (
          <ul className="vb-status">
            {eligible.map((p) => {
              const t = ballots[p.id];
              const voted = p.id in ballots;
              return (
                <li key={p.id} className={voted ? 'ok' : 'wait'} style={{ animationDelay: delay(p.id) }}>
                  <i>{voted ? <Check weight="bold" /> : reveal ? <X weight="bold" /> : <Hourglass weight="bold" />}</i>
                  <b>{p.pseudo}</b>
                  <span>{voted ? (t ? <>→ <em>{by.get(t)?.pseudo ?? '?'}</em></> : 'personne') : reveal ? 'n’a pas voté' : 'réfléchit…'}</span>
                </li>
              );
            })}
          </ul>
        )}
        {!hidden && blanks.length > 0 && <div className="vb-blank muted">Sans vote : {blanks.map((b) => b.pseudo).join(', ')}</div>}
      </aside>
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
          <button className="secondary small" onClick={onClose} aria-label="Fermer"><X weight="bold" /> Fermer</button>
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
