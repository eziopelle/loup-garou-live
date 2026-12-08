import type { PlayerView, SpectatorView, TargetOption } from '@lg/engine';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { DayAnnouncements, GameOver } from '../components';
import { PHASE_LABELS, actionLabel, roleName } from '../labels';
import { fmt, useCountdown, useGame } from '../net';
import { useWakeLock } from '../wakelock';
import { InstallHint } from '../install';

type View = PlayerView & { spectators?: SpectatorView };

export function Play() {
  const code = useParams().code!.toUpperCase();
  const game = useGame<View>(code, 'player');
  const v = game.view;
  const left = useCountdown(v?.timer?.deadline ?? null, v?.timer?.paused, v?.timer?.remaining ?? null);
  useWakeLock(v?.status === 'running');

  if (game.welcome?.role === 'guest' || game.error?.code === 'BYE')
    return (
      <main>
        <p>{game.error?.message ?? 'Tu ne fais pas (ou plus) partie de cette partie.'}</p>
        <Link className="button" to={`/join/${code}`}>Rejoindre</Link>
      </main>
    );
  if (!v || v.kind !== 'player') return <main><p className="muted">Connexion…</p></main>;

  return (
    <main>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span><span className={`dot ${game.connected ? '' : 'off'}`} />{v.me.pseudo}</span>
        <span className="badge">{PHASE_LABELS[v.phase] ?? v.phase}{v.timer.paused ? ' · pause' : ''}</span>
      </div>
      {v.status === 'lobby' ? (
        <Lobby v={v} leave={() => game.cmd({ type: 'player.leave' })} />
      ) : (
        <>
          <p className="timer" style={{ textAlign: 'center' }}>{fmt(left)}</p>
          {game.error && <div className="error">{game.error.message}</div>}
          {v.status === 'over' ? (
            <GameOver winner={v.winner} players={v.players} />
          ) : (
            <>
              {['dawn', 'vote'].includes(v.phase) && <DayAnnouncements announcements={v.announcements} players={v.players} />}
              {!v.me.alive && !v.myStep ? (
                <Dead v={v} cmd={game.cmd} />
              ) : v.myStep ? (
                <MyStep v={v} cmd={game.cmd} />
              ) : v.vote ? (
                <Vote v={v} cmd={game.cmd} />
              ) : (
                <Neutral v={v} />
              )}
            </>
          )}
          <RolePanel v={v} />
        </>
      )}
    </main>
  );
}

function Lobby({ v, leave }: { v: View; leave: () => void }) {
  return (
    <>
      <h1>En attente du MJ…</h1>
      <p className="muted">{v.players.length} joueur(s) inscrit(s)</p>
      <InstallHint />
      <div className="grid">
        {v.players.map((p) => (
          <div className="player" key={p.id}>
            {p.photoUrl ? <img src={p.photoUrl} alt="" /> : <div className="avatar" />}
            {p.pseudo}
          </div>
        ))}
      </div>
      <p>
        <button className="secondary small" onClick={leave}>Quitter la partie</button>
      </p>
    </>
  );
}

/** Écran neutre : rien ne distingue un joueur réveillé d'un autre pour quelqu'un qui regarderait. */
function Neutral({ v }: { v: View }) {
  const night = v.phase === 'night' || v.phase === 'launch' || v.phase === 'return';
  return (
    <div className="card" style={{ textAlign: 'center' }}>
      <p style={{ fontSize: '1.2rem' }}>{night ? '🌙 Reste dans ta pièce, en silence.' : '☀️ Rendez-vous au salon.'}</p>
      {v.step && <p className="muted">{v.step.label}</p>}
    </div>
  );
}

function MyStep({ v, cmd }: { v: View; cmd: (c: unknown) => void }) {
  const st = v.myStep!;
  const [type, setType] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    setType(null);
    setPicked([]);
  }, [st.key]);
  const types = st.input === 'player' ? st.actionTypes : [];
  const current = type ?? types[0] ?? null;
  const targets: TargetOption[] = current ? (st.targets[current] ?? []) : [];
  const need = st.targetCount;
  const toggle = (id: string) => {
    if (need === 1) setPicked([id]);
    else setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : need !== 'any' && p.length >= need ? p : [...p, id]));
  };
  const canSend = current && (need === 'any' ? true : picked.length === need);
  const send = () => {
    if (!current) return;
    cmd(need === 1 ? { type: 'player.action', actionType: current, targetId: picked[0] } : { type: 'player.action', actionType: current, targetIds: picked });
    setPicked([]);
  };
  const stepId = st.key.split(':')[1];

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>{st.sub === 'return' ? 'Retour' : st.label}</h2>
      {st.instruction && st.sub === 'act' && <p style={{ fontSize: '1.1rem' }}>{st.instruction}</p>}
      {st.sub === 'return' && <p style={{ fontSize: '1.1rem' }}>Regagne ta pièce sans bruit.</p>}
      {st.goToLobby && st.sub === 'act' && <p className="badge">Salon</p>}
      {st.input === 'player' && st.sub === 'act' && (
        types.length === 0 ? (
          <p className="muted">Choix enregistré.</p>
        ) : (
          <>
            {types.length > 1 && (
              <div className="row">
                {types.map((t) => (
                  <button key={t} className={t === current ? '' : 'secondary'} onClick={() => { setType(t); setPicked([]); }}>
                    {actionLabel(stepId, t)}
                  </button>
                ))}
              </div>
            )}
            <div className="grid" style={{ marginTop: 10 }}>
              {targets.map((t) => (
                <button key={t.id} className={picked.includes(t.id) ? '' : 'secondary'} onClick={() => toggle(t.id)}>
                  {t.label}
                  {t.occupant && <div className="muted" style={{ fontWeight: 400 }}>{t.occupant}</div>}
                </button>
              ))}
            </div>
            <p className="row">
              <button disabled={!canSend} onClick={send}>
                {current ? actionLabel(stepId, current) : 'Valider'}
                {need === 2 ? ` (${picked.length}/2)` : ''}
              </button>
            </p>
          </>
        )
      )}
    </div>
  );
}

function Vote({ v, cmd }: { v: View; cmd: (c: unknown) => void }) {
  const vote = v.vote!;
  const name = (id: string) => v.players.find((p) => p.id === id)?.pseudo ?? '?';
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>{vote.round === 2 ? 'Second tour : départagez les ex aequo' : 'Vote du village'}</h2>
      {!vote.canVote ? (
        <p className="muted">Tu ne peux pas voter aujourd’hui.</p>
      ) : (
        <>
          <p>
            Ton vote : <strong>{vote.myBallot === undefined ? 'aucun' : vote.myBallot === null ? 'je ne vote contre personne' : name(vote.myBallot)}</strong>
            <span className="muted"> (tu peux changer jusqu’à la fin du timer)</span>
          </p>
          <div className="grid">
            {v.players.map((p) => {
              const candidate = vote.candidates.includes(p.id) && p.alive;
              return (
                <button
                  key={p.id}
                  className={`vote-btn ${vote.myBallot === p.id ? '' : 'secondary'}`}
                  disabled={!candidate}
                  style={{ opacity: p.alive ? 1 : 0.35 }}
                  onClick={() => cmd({ type: 'player.vote', targetId: p.id })}
                >
                  {p.photoUrl ? <img src={p.photoUrl} alt="" /> : <span className="avatar" />}
                  {p.pseudo}
                </button>
              );
            })}
          </div>
          <p>
            <button className="secondary small" onClick={() => cmd({ type: 'player.vote', targetId: null })}>Ne voter contre personne</button>
          </p>
        </>
      )}
    </div>
  );
}

function Dead({ v, cmd }: { v: View; cmd: (c: unknown) => void }) {
  const sp = v.spectators;
  const [text, setText] = useState('');
  const name = (id: string) => v.players.find((p) => p.id === id)?.pseudo ?? '?';
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>👻 Tu es mort</h2>
      <p>Rejoins le salon et suis la partie en silence.</p>
      {sp && v.phase === 'vote' && (
        <>
          <h2>Discussion des morts</h2>
          <div className="chat">
            {sp.chat.map((m) => (
              <p key={m.seq}><strong>{name(m.playerId)} :</strong> {m.text}</p>
            ))}
          </div>
          <div className="row">
            <input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} style={{ flex: 1 }} />
            <button
              disabled={!text.trim()}
              onClick={() => {
                cmd({ type: 'dead.chat', text });
                setText('');
              }}
            >
              Envoyer
            </button>
          </div>
        </>
      )}
      {sp && (
        <table>
          <tbody>
            {sp.players.map((p) => (
              <tr key={p.id} style={{ opacity: p.alive ? 1 : 0.45 }}>
                <td>{p.pseudo}</td>
                <td>{roleName(p.roleId)}</td>
                <td className="muted">{sp.rooms.find((r) => r.id === p.locationId)?.name ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** Rôle visible seulement par appui long, au cas où quelqu'un regarde par-dessus l'épaule. */
function RolePanel({ v }: { v: View }) {
  const [shown, setShown] = useState(false);
  const room = v.rooms.find((r) => r.id === v.me.roomId);
  return (
    <div
      className="reveal"
      style={{ marginTop: 16, textAlign: 'center', userSelect: 'none' }}
      onPointerDown={() => setShown(true)}
      onPointerUp={() => setShown(false)}
      onPointerLeave={() => setShown(false)}
      onPointerCancel={() => setShown(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {shown && v.me.role ? (
        <>
          <h2 style={{ marginTop: 0 }}>{v.me.role.name}</h2>
          <p>{v.me.role.description}</p>
          {room && <p>Ta pièce : <strong>{room.name}</strong></p>}
          {v.me.lover && <p>💘 Amoureux de <strong>{v.me.lover.pseudo}</strong> ({v.rooms.find((r) => r.id === v.me.lover!.roomId)?.name})</p>}
          {v.me.sisters.map((s) => (
            <p key={s.id}>Ta sœur : <strong>{s.pseudo}</strong> ({v.rooms.find((r) => r.id === s.roomId)?.name})</p>
          ))}
        </>
      ) : (
        <p className="muted">Garde le doigt appuyé ici pour voir ton rôle</p>
      )}
    </div>
  );
}
