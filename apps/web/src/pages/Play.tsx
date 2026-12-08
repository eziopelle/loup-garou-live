import type { PlayerView, SpectatorView, TargetOption } from '@lg/engine';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Logo, Signature } from '../brand';
import { DawnWaiting, DeathReveal, VerdictReveal, deathsOfDawn, useVerdict } from '../cinema';
import { DayAnnouncements, GameOver } from '../components';
import { HouseMap } from '../housemap';
import { InstallHint } from '../install';
import { PHASE_LABELS, actionLabel, roleName } from '../labels';
import { fmt, useCountdown, useGame } from '../net';
import { FlipCard, roleEmoji } from '../roles';
import { play } from '../sound';
import { Sunrise, useSunrise } from '../sunrise';
import { Sheet, VoteHistory } from '../votes';
import { useWakeLock } from '../wakelock';

type View = PlayerView & { spectators?: SpectatorView };

export function Play() {
  const code = useParams().code!.toUpperCase();
  const game = useGame<View>(code, 'player');
  const v = game.view;
  const left = useCountdown(v?.timer?.deadline ?? null, v?.timer?.paused, v?.timer?.remaining ?? null);
  useWakeLock(v?.status === 'running');
  const sun = useSunrise(v?.phase, v?.status);
  const [sheet, setSheet] = useState<'map' | 'votes' | null>(null);
  const verdict = useVerdict(v?.announcements ?? [], v?.players ?? []);

  if (game.welcome?.role === 'guest' || game.error?.code === 'BYE')
    return (
      <main>
        <p>{game.error?.message ?? 'Tu ne fais pas (ou plus) partie de cette partie.'}</p>
        <Link className="button" to={`/join/${code}`}>Rejoindre</Link>
      </main>
    );
  if (!v || v.kind !== 'player') return <main><p className="muted">Connexion…</p></main>;

  return (
    <main className="phone">
      {sun && <Sunrise />}
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <span className="row" style={{ gap: 8 }}>
          <Logo size={30} />
          <strong><span className={`dot ${game.connected ? '' : 'off'}`} />{v.me.pseudo}</strong>
        </span>
        <span className="badge">{PHASE_LABELS[v.phase] ?? v.phase}{v.timer.paused ? ' · ⏸ pause' : ''}</span>
      </div>
      {v.status === 'running' && v.me.alive && <RoomStrip v={v} />}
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
              {verdict ? <VerdictReveal key={verdict.seq} verdict={verdict} compact /> : <><DawnOrDay v={v} />
              <LastVote v={v} /></>}
              {v.phase === 'launch' && <RolePanel v={v} />}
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
          {v.phase !== 'launch' && <RolePanel v={v} />}
        </>
      )}
      <Signature />
      {v.status === 'running' && (
        <nav className="dock">
          <button className="secondary" onClick={() => setSheet('map')}>🗺️ La carte</button>
          {v.voteHistory.length > 0 && <button className="secondary" onClick={() => setSheet('votes')}>🗳️ Historique des votes</button>}
        </nav>
      )}
      {sheet === 'map' && (
        <Sheet title="🗺️ La maison" onClose={() => setSheet(null)}>
          <PlayerMap v={v} title="" />
          <p className="muted small" style={{ textAlign: 'center' }}>🏗️ Le vrai plan de la maison arrive bientôt.</p>
        </Sheet>
      )}
      {sheet === 'votes' && (
        <Sheet title="🗳️ Historique des votes" onClose={() => setSheet(null)}>
          <VoteHistory log={v.voteHistory} players={v.players} />
        </Sheet>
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
      <span style={{ fontSize: '2.4rem' }}>{night ? '🌙' : '☀️'}</span>
      <p style={{ fontSize: '1.15rem', fontWeight: 700, margin: '4px 0' }}>{night ? 'Reste dans ta pièce, en silence 🤫' : 'Rendez-vous au salon 🛋️'}</p>
      {v.step && <p className="muted" style={{ margin: '0 0 10px' }}>{v.step.label}</p>}
    </div>
  );
}

/** Bandeau permanent : la pièce où l'on est affecté, bien visible. */
function RoomStrip({ v }: { v: View }) {
  const room = v.rooms.find((r) => r.id === v.me.roomId);
  if (!room) return null;
  return (
    <div className="roomstrip">
      <span className="rs-pin">📍</span>
      <span className="rs-label">Ta pièce</span>
      <span className="rs-num">{room.number}</span>
      <span className="rs-name">{room.name}</span>
    </div>
  );
}

/** Grande carte « ta pièce » pour l'étape où l'on rejoint sa chambre. */
function RoomHero({ v }: { v: View }) {
  const room = v.rooms.find((r) => r.id === v.me.roomId);
  if (!room) return null;
  return (
    <div className="roomhero">
      <span className="rh-label">📍 Rejoins ta pièce</span>
      <span className="rh-num">{room.number}</span>
      <span className="rh-name">{room.name}</span>
    </div>
  );
}

/** Aube : attente du MJ, puis animation des morts ; sinon les annonces du jour. */
function DawnOrDay({ v }: { v: View }) {
  if (v.phase === 'dawn' && v.dawnHeld) return <DawnWaiting compact />;
  if (v.phase === 'dawn' && v.cue?.kind === 'dawn.reveal') {
    const { deaths, growl } = deathsOfDawn(v.announcements, v.players);
    return <DeathReveal key={v.cue.seq} seq={v.cue.seq} deaths={deaths} growl={growl} compact />;
  }
  if (['dawn', 'vote'].includes(v.phase)) return <DayAnnouncements announcements={v.announcements} players={v.players} />;
  return null;
}

/**
 * La carte de la maison vue par un joueur : on voit quelles pièces sont occupées (🙂), vides (💤) ou
 * celles d'un mort (🪦), jamais qui s'y trouve ni où est la Voyante.
 */
function PlayerMap({ v, title }: { v: View; title: string }) {
  const [sel, setSel] = useState<string | null>(null);
  const players = v.players.map((p) => ({ id: p.id, pseudo: p.pseudo, photoUrl: p.photoUrl, alive: p.alive, roomId: p.roomId }));
  const room = v.rooms.find((r) => r.id === sel);
  const occupied = room ? players.some((p) => p.alive && p.roomId === room.id) : false;
  const grave = room ? players.some((p) => !p.alive && p.roomId === room.id) : false;
  return (
    <div style={{ textAlign: 'left' }}>
      <h3 style={{ margin: '4px 0 8px', textAlign: 'center' }}>{title}</h3>
      <HouseMap compact rooms={v.rooms} mode="player" players={players} myRoomId={v.me.roomId} selected={sel} onSelect={(id) => setSel(sel === id ? null : id)} />
      <div className="mapinfo muted">
        {room
          ? `${room.id === v.me.roomId ? '📍 Ta pièce · ' : ''}${room.name} : ${occupied ? 'occupée 🙂' : grave ? 'vide, son occupant est mort 🪦' : 'vide 💤'}`
          : 'Touche une pièce pour voir si elle est occupée.'}
      </div>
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
      {st.goToLobby && st.sub === 'act' && <p className="badge">🛋️ Salon</p>}
      {(stepId === 'launch' || stepId === 'return' || st.sub === 'return') && (
        <>
          <RoomHero v={v} />
          <PlayerMap v={v} title="🗺️ La maison" />
        </>
      )}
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
  // Vote secret : un signal sonore quand la fenêtre de vote s'ouvre.
  useEffect(() => {
    if (vote.secret && vote.open) play('voteStart');
  }, [vote.secret, vote.open]);
  const title = vote.round === 2 ? 'Second tour : départagez les ex aequo' : 'Vote du village';
  return (
    <div className={`card ${vote.secret && vote.open ? 'ballot-open' : ''}`}>
      <h2 style={{ marginTop: 0 }}>{title}{vote.secret ? ' 🤫' : ''}</h2>
      {vote.secret && !vote.open && (
        <p className="vote-banner">🗣️ <b>Débat en cours.</b> Le vote est secret : à la fin du timer, tu auras quelques secondes pour voter. Prépare ton choix !</p>
      )}
      {vote.secret && vote.open && <p className="vote-banner hot">⏱️ <b>Vote maintenant !</b> Personne ne voit ton choix avant la fin.</p>}
      {!vote.canVote ? (
        <p className="muted">Tu ne peux pas voter aujourd’hui.</p>
      ) : (
        <>
          <p>
            Ton vote : <strong>{vote.myBallot === undefined ? 'aucun' : vote.myBallot === null ? 'je ne vote contre personne' : name(vote.myBallot)}</strong>
            {vote.open && <span className="muted"> · ✏️ tu peux le modifier jusqu’à la fin du timer</span>}
          </p>
          <div className="grid">
            {v.players.map((p) => {
              const candidate = vote.candidates.includes(p.id) && p.alive;
              return (
                <button
                  key={p.id}
                  className={`vote-btn ${vote.myBallot === p.id ? '' : 'secondary'}`}
                  disabled={!candidate || !vote.open}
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
            <button className="secondary small" disabled={!vote.open} onClick={() => cmd({ type: 'player.vote', targetId: null })}>Ne voter contre personne</button>
          </p>
        </>
      )}
    </div>
  );
}

/** Juste après un vote : qui a voté qui (surtout utile après un vote secret). */
function LastVote({ v }: { v: View }) {
  const last = v.voteHistory.at(-1);
  if (!last || last.day !== v.dayNumber || ['night', 'launch', 'dawn'].includes(v.phase) || v.vote) return null;
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>🗳️ Résultat du vote</h2>
      <VoteHistory log={[last]} players={v.players} />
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
      <p>Rejoins le salon et suis la partie en silence 🤫</p>
      {sp && (
        <HouseMap
          compact
          rooms={sp.rooms}
          mode="spectator"
          players={sp.players.map((p) => ({ id: p.id, pseudo: p.pseudo, photoUrl: p.photoUrl, alive: p.alive, roomId: p.locationId }))}
          badge={(mp) => {
            const p = sp.players.find((x) => x.id === mp.id);
            return p ? `${roleEmoji(p.roleId)} ${roleName(p.roleId)}` : null;
          }}
        />
      )}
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
    </div>
  );
}

/**
 * Rôle caché : on voit le dos de la carte ; tant que le doigt reste appuyé, elle se retourne et montre
 * l'illustration du rôle avec son explication. Au cas où quelqu'un regarde par-dessus l'épaule.
 */
function RolePanel({ v }: { v: View }) {
  const [shown, setShown] = useState(false);
  const room = v.rooms.find((r) => r.id === v.me.roomId);
  const role = v.me.role;
  if (!role) return null;
  const extra = (
    <>
      {room && <div>📍 Ta pièce : {room.name}</div>}
      {v.me.lover && <div>💘 Amoureux de {v.me.lover.pseudo} ({v.rooms.find((r) => r.id === v.me.lover!.roomId)?.name})</div>}
      {v.me.sisters.map((s) => <div key={s.id}>👯‍♀️ Ta sœur : {s.pseudo} ({v.rooms.find((r) => r.id === s.roomId)?.name})</div>)}
    </>
  );
  return (
    <div className="cardwrap">
      <FlipCard
        roleId={role.id}
        name={role.name}
        description={role.description}
        shown={shown}
        extra={extra}
        onPress={{ down: () => { setShown(true); play('whoosh'); }, up: () => setShown(false) }}
      />
      <div className="holdhint">👆 <b>Maintiens ton doigt</b> sur la carte pour découvrir ton rôle</div>
    </div>
  );
}
