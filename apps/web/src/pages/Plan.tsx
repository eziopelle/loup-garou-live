import type { PlanView } from '@lg/engine';
import { useParams } from 'react-router';
import { DayAnnouncements, GameOver } from '../components';
import { PHASE_LABELS, roleName } from '../labels';
import { fmt, useCountdown, useGame } from '../net';

/** Plan public, affiché sur la TV : pièces, vivants et morts, phase et timer. Aucun secret. */
export function Plan() {
  const code = useParams().code!.toUpperCase();
  const game = useGame<PlanView>(code, 'plan');
  const v = game.view;
  const left = useCountdown(v?.timer.deadline ?? null, v?.timer.paused, v?.timer.remaining ?? null);
  if (!v) return <main><p className="muted">Connexion…</p></main>;
  return (
    <main className="tv">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1>{PHASE_LABELS[v.phase] ?? v.phase}{v.dayNumber ? ` · jour ${v.dayNumber}` : ''}</h1>
        <span className="timer">{fmt(left)}</span>
      </div>
      {v.step && <p>{v.step.label}</p>}
      {v.status === 'over' && <GameOver winner={v.winner} players={v.players} />}
      {['dawn', 'vote'].includes(v.phase) && v.status === 'running' && <DayAnnouncements announcements={v.announcements} players={v.players} />}
      {v.status === 'lobby' && <p className="muted">Rejoignez la partie avec le code <strong className="big">{code}</strong></p>}
      <div className="grid">
        {v.players.map((p) => (
          <div key={p.id} className={`player ${p.alive ? '' : 'dead'}`}>
            {p.photoUrl ? <img src={p.photoUrl} alt="" /> : <div className="avatar" />}
            <div>{p.pseudo}</div>
            <div className="muted">{v.rooms.find((r) => r.id === p.roomId)?.name ?? ''}</div>
            {p.revealedRole !== undefined && <div className="badge">{p.revealedRole ? roleName(p.revealedRole) : 'rôle caché'}</div>}
          </div>
        ))}
      </div>
    </main>
  );
}
