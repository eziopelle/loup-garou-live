import type { SpectatorView } from '@lg/engine';
import { useParams } from 'react-router';
import { Plan } from './Plan';
import { roleName } from '../labels';
import { fmt, tokens, useCountdown, useGame } from '../net';

/**
 * Vue spectateurs pour la TV, ouverte depuis l'ordinateur du MJ.
 * Repasse automatiquement au plan public dès que des vivants sont au salon.
 */
export function Spectators() {
  const code = useParams().code!.toUpperCase();
  const game = useGame<SpectatorView>(code, 'spectators');
  const v = game.view;
  const left = useCountdown(v?.timer.deadline ?? null, v?.timer.paused, v?.timer.remaining ?? null);
  if (!tokens.get('mj', code)) return <main><div className="error">À ouvrir depuis l’ordinateur du MJ.</div></main>;
  if (!v) return <main><p className="muted">Connexion…</p></main>;
  if (!v.tvAllowed) return <Plan />;
  const roomName = (id: string | null) => v.rooms.find((r) => r.id === id)?.name ?? '—';
  return (
    <main className="tv">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1>👻 Spectateurs</h1>
        <span className="timer">{fmt(left)}</span>
      </div>
      {v.step && <p>{v.step.label}</p>}
      <div className="grid">
        {v.players.map((p) => (
          <div key={p.id} className={`player ${p.alive ? '' : 'dead'}`}>
            {p.photoUrl ? <img src={p.photoUrl} alt="" /> : <div className="avatar" />}
            <div>{p.pseudo}</div>
            <div className="badge">{roleName(p.roleId)}</div>
            <div className="muted">{roomName(p.locationId)}</div>
          </div>
        ))}
      </div>
    </main>
  );
}
