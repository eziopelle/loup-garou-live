import type { PlanView, SpectatorView } from '@lg/engine';
import { useParams } from 'react-router';
import { Logo, Signature } from '../brand';
import { HouseMap } from '../housemap';
import { PHASE_LABELS, roleName } from '../labels';
import { fmt, tokens, useCountdown, useGame } from '../net';
import { roleEmoji } from '../roles';
import { SalonStage } from '../salon';
import { PlanScreen, TvFrame } from './Plan';

/** La vue spectateurs réduite à ce que le plan public a le droit d'afficher (aucun rôle, aucune position cachée). */
const toPlan = (v: SpectatorView): PlanView => ({
  kind: 'plan',
  status: v.status,
  phase: v.phase,
  dayNumber: v.dayNumber,
  nightNumber: v.nightNumber,
  step: v.step ? { key: v.step.key, label: v.step.publicLabel, phase: v.step.phase, sub: v.step.sub } : null,
  timer: v.timer,
  rooms: v.rooms,
  players: v.players.map(({ id, pseudo, photoUrl, roomId, alive, connected, revealedRole, tag }) => ({ id, pseudo, photoUrl, roomId, alive, connected, revealedRole, tag })),
  announcements: v.announcements,
  vote: v.vote && v.step?.key.endsWith(':vote') ? { round: v.vote.round, candidates: v.vote.candidates, voters: v.vote.voters, ballots: v.vote.ballots } : null,
  voteHistory: v.voteHistory,
  dawnHeld: v.dawnHeld,
  cue: v.cue,
  winner: v.winner,
});

/**
 * Écran de TV complet, ouvert depuis l'ordinateur du MJ (il demande son jeton) :
 *  - plan public le jour et dès que des vivants peuvent regarder ;
 *  - écran du salon (loups, Sorcière) avec les animations lancées par le MJ ;
 *  - vue spectateurs (rôles et positions en direct) quand seuls les morts sont au salon.
 */
export function Spectators() {
  const code = useParams().code!.toUpperCase();
  const game = useGame<SpectatorView>(code, 'spectators');
  const v = game.view;
  const left = useCountdown(v?.timer.deadline ?? null, v?.timer.paused, v?.timer.remaining ?? null);
  if (!tokens.get('mj', code)) return <main><div className="error">À ouvrir depuis l’ordinateur du MJ.</div></main>;
  if (!v) return <main className="tv"><p className="muted">Connexion…</p></main>;

  if (v.salon)
    return (
      <TvFrame v={v} connected={game.connected} overlay>
        <SalonStage salon={v.salon} />
      </TvFrame>
    );
  if (!v.tvAllowed) return <PlanScreen v={toPlan(v)} code={code} connected={game.connected} />;

  return (
    <TvFrame v={v} connected={game.connected}>
      <main className="tv plan night">
        <header className="tv-head">
          <Logo size={64} glow />
          <div style={{ flex: 1 }}>
            <h1>👻 Spectateurs · {PHASE_LABELS[v.phase] ?? v.phase}</h1>
            {v.step && <div className="step-label">{v.step.label}</div>}
          </div>
          <div className={`timer big-timer ${v.timer.paused ? 'is-paused' : ''}`}>{fmt(left)}</div>
        </header>
        <HouseMap
          rooms={v.rooms}
          mode="spectator"
          players={v.players.map((p) => ({ id: p.id, pseudo: p.pseudo, photoUrl: p.photoUrl, alive: p.alive, roomId: p.locationId }))}
          badge={(mp) => {
            const p = v.players.find((x) => x.id === mp.id);
            return p ? `${roleEmoji(p.roleId)} ${roleName(p.roleId)}` : null;
          }}
        />
        <Signature />
      </main>
    </TvFrame>
  );
}
