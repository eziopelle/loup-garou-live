import type { PlanView, PublicPlayer } from '@lg/engine';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { DayAnnouncements, GameOver } from '../components';
import { PHASE_LABELS, roleName } from '../labels';
import { fmt, useCountdown, useGame } from '../net';
import { useWakeLock } from '../wakelock';

const DARK_PHASES = new Set(['launch', 'night', 'return']);

/**
 * Plan public, affiché sur la TV : les pièces et leur occupant, vivants et morts, phase et timer.
 * Aucun secret : ni rôle d'un vivant, ni déplacement de la Voyante (la vue serveur ne les contient pas).
 */
export function Plan() {
  const code = useParams().code!.toUpperCase();
  const game = useGame<PlanView>(code, 'plan');
  const v = game.view;
  const left = useCountdown(v?.timer.deadline ?? null, v?.timer.paused, v?.timer.remaining ?? null);
  useWakeLock(true);
  const [full, setFull] = useState(Boolean(document.fullscreenElement));
  useEffect(() => {
    const on = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  if (!v) return <main className="tv"><p className="muted">Connexion…</p></main>;
  const dark = DARK_PHASES.has(v.phase) && v.status === 'running';
  const title = `${PHASE_LABELS[v.phase] ?? v.phase}${v.phase === 'night' || v.phase === 'launch' ? (v.nightNumber ? ` ${v.nightNumber}` : '') : v.dayNumber ? ` · jour ${v.dayNumber}` : ''}`;

  return (
    <main className={`tv plan ${dark ? 'night' : 'day'}`}>
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ marginBottom: 4 }}>{v.phase === 'night' ? '🌙 ' : v.phase === 'dawn' ? '🌅 ' : v.phase === 'vote' ? '☀️ ' : ''}{title}</h1>
          {v.step && <div className="step-label">{v.step.label}{v.step.sub === 'return' ? ' · retour' : ''}</div>}
        </div>
        <div style={{ textAlign: 'right' }}>
          {v.status === 'running' && <div className={`timer big-timer ${v.timer.paused ? 'is-paused' : ''}`}>{fmt(left)}</div>}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <span className="muted small"><span className={`dot ${game.connected ? '' : 'off'}`} />{game.connected ? 'en direct' : 'reconnexion…'}</span>
            {!full && document.fullscreenEnabled && (
              <button className="secondary small" onClick={() => void document.documentElement.requestFullscreen()}>Plein écran</button>
            )}
          </div>
        </div>
      </header>

      {v.timer.paused && v.status === 'running' && <div className="pause-banner big">⏸ Pause</div>}

      {v.status === 'lobby' && <LobbyBoard code={code} players={v.players} />}
      {v.status === 'over' && <GameOver winner={v.winner} players={v.players} />}
      {['dawn', 'vote', 'tie', 'reveal', 'reaction'].includes(v.phase) && v.status === 'running' && (
        <DayAnnouncements announcements={v.announcements} players={v.players} />
      )}
      {v.status !== 'lobby' && <RoomBoard v={v} />}
    </main>
  );
}

/** Au lobby, la TV sert d'affiche : QR code géant et joueurs qui arrivent. */
function LobbyBoard({ code, players }: { code: string; players: PublicPlayer[] }) {
  const [qr, setQr] = useState('');
  const url = `${location.origin}/join/${code}`;
  useEffect(() => {
    void QRCode.toDataURL(url, { margin: 1, width: 360 }).then(setQr);
  }, [url]);
  return (
    <>
      <div className="card row" style={{ justifyContent: 'center', gap: 32 }}>
        {qr && <img src={qr} alt="QR code pour rejoindre" width={260} height={260} style={{ borderRadius: 12 }} />}
        <div>
          <p>Scannez le QR code, ou allez sur <strong>{location.host}/join</strong></p>
          <p>Code de la partie : <strong className="big">{code}</strong></p>
          <p className="muted">{players.length} joueur{players.length > 1 ? 's' : ''} {players.length > 1 ? 'ont' : 'a'} rejoint</p>
        </div>
      </div>
      <div className="grid">
        {players.map((p) => (
          <div key={p.id} className="player arrive">
            {p.photoUrl ? <img src={p.photoUrl} alt="" /> : <div className="avatar" />}
            <div>{p.pseudo}</div>
          </div>
        ))}
      </div>
    </>
  );
}

/** Les pièces, dans l'ordre de leur numéro, avec leur occupant ; le salon accueille les morts. */
function RoomBoard({ v }: { v: PlanView }) {
  const rooms = [...v.rooms].sort((a, b) => a.number - b.number);
  const lobby = rooms.find((r) => r.isLobby);
  const dead = v.players.filter((p) => !p.alive);
  const alive = v.players.filter((p) => p.alive).length;
  return (
    <>
      <p className="muted">{alive} vivant{alive > 1 ? 's' : ''} · {dead.length} mort{dead.length > 1 ? 's' : ''}</p>
      <div className="rooms">
        {rooms
          .filter((r) => !r.isLobby)
          .map((r) => {
            const occupant = v.players.find((p) => p.roomId === r.id);
            return (
              <div key={r.id} className={`room ${occupant ? (occupant.alive ? 'alive' : 'dead') : 'empty'}`}>
                <div className="room-name"><span className="muted">{r.number}</span> {r.name}</div>
                {occupant ? <Occupant p={occupant} /> : <div className="muted">vide</div>}
              </div>
            );
          })}
        {lobby && (
          <div className="room lobby">
            <div className="room-name">{lobby.name}</div>
            {dead.length === 0 ? (
              <div className="muted">Aucun mort pour l’instant</div>
            ) : (
              <div className="row" style={{ justifyContent: 'center' }}>
                {dead.map((p) => (
                  <div key={p.id} className="mini dead">
                    {p.photoUrl ? <img src={p.photoUrl} alt="" /> : <div className="avatar" />}
                    <div>{p.pseudo}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}

function Occupant({ p }: { p: PublicPlayer }) {
  return (
    <div className={`player bare ${p.alive ? '' : 'dead'}`}>
      {p.photoUrl ? <img src={p.photoUrl} alt="" /> : <div className="avatar" />}
      <div className="pseudo">{p.alive ? '' : '✝ '}{p.pseudo}</div>
      {p.revealedRole !== undefined && <div className="badge">{p.revealedRole ? roleName(p.revealedRole) : 'rôle caché'}</div>}
      {p.tag === 'maid' && <div className="badge">Servante</div>}
    </div>
  );
}
