import type { PlayerView } from '@lg/engine';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { PHASE_LABELS } from '../labels';
import { fmt, useCountdown, useGame } from '../net';

export function Play() {
  const code = useParams().code!.toUpperCase();
  const game = useGame<PlayerView & { kind: string }>(code, 'player');
  const v = game.view;
  const left = useCountdown(v?.timer?.deadline ?? null, v?.timer?.paused, v?.timer?.remaining ?? null);
  const [shown, setShown] = useState(false);

  if (game.welcome?.role === 'guest' || game.error?.code === 'BYE')
    return (
      <main>
        <p>{game.error?.message ?? 'Tu ne fais pas (ou plus) partie de cette partie.'}</p>
        <Link className="button" to={`/join/${code}`}>Rejoindre</Link>
      </main>
    );
  if (!v || v.kind !== 'player') return <main><p className="muted">Connexion…</p></main>;

  const room = v.rooms.find((r) => r.id === v.me.roomId);
  return (
    <main>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span><span className={`dot ${game.connected ? '' : 'off'}`} />{v.me.pseudo}</span>
        <span className="badge">{PHASE_LABELS[v.phase] ?? v.phase}</span>
      </div>
      {v.status === 'lobby' ? (
        <>
          <h1>En attente du MJ…</h1>
          <p className="muted">{v.players.length} joueur(s) inscrit(s)</p>
          <div className="grid">
            {v.players.map((p) => (
              <div className="player" key={p.id}>
                {p.photoUrl ? <img src={p.photoUrl} alt="" /> : <div className="avatar" />}
                {p.pseudo}
              </div>
            ))}
          </div>
          <p>
            <button className="secondary small" onClick={() => game.cmd({ type: 'player.leave' })}>Quitter la partie</button>
          </p>
        </>
      ) : (
        <>
          {left !== null && <p className="timer">{fmt(left)}</p>}
          {v.step && <p>{v.step.label}</p>}
          {/* Écran neutre : le rôle ne s'affiche que par appui long. */}
          <div
            className="neutral"
            onPointerDown={() => setShown(true)}
            onPointerUp={() => setShown(false)}
            onPointerLeave={() => setShown(false)}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div className="reveal">
              {shown && v.me.role ? (
                <>
                  <h2>{v.me.role.name}</h2>
                  <p>{v.me.role.description}</p>
                  {room && <p>Ta pièce : <strong>{room.name}</strong></p>}
                </>
              ) : (
                <p className="muted">Garde le doigt appuyé pour voir ton rôle</p>
              )}
            </div>
          </div>
          {!v.me.alive && <p>Tu es mort : rejoins le salon.</p>}
        </>
      )}
    </main>
  );
}
