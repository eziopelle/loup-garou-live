import { placeWords, PRE_DAWN_LABEL, type PlayerView, type SpectatorView, type TargetOption } from '@lg/engine';
import { Check, ClockCounterClockwise, Ghost, HandTap, Heart, MapPin, MapTrifold, MoonStars, Pause, Couch, ShieldCheck, SunHorizon, Television, UsersThree } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Avatar, Logo, Signature } from '../brand';
import { PhaseIcon } from '../icons';
import { DawnWaiting, DeathReveal, deathsOfDawn, useVerdict } from '../cinema';
import { DayAnnouncements, GameOver } from '../components';
import { HouseMap } from '../housemap';
import { InstallHint } from '../install';
import { PHASE_LABELS, actionLabel, roleName } from '../labels';
import { fmt, useCountdown, useGame } from '../net';
import { FlipCard, roleEmoji } from '../roles';
import { play } from '../sound';
import { Sunrise, useSunrise } from '../sunrise';
import { Sheet, VoteHistory } from '../votes';
import { MasterBadge } from './Join';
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
  // Les grands moments se regardent sur la TV : le téléphone devient une simple manette.
  // Sauf pour qui doit agir maintenant : la Servante n'a que cette pause pour prendre le rôle, le Chasseur a peu de temps pour tirer.
  const mustAct = v?.myStep?.input === 'player' && v.myStep.sub === 'act';
  const dawnShow = v?.status === 'running' && v.phase === 'dawn' && (v.dawnHeld || v.cue?.kind === 'dawn.reveal');

  if (game.welcome?.role === 'guest' || game.error?.code === 'BYE')
    return (
      <main>
        <p>{game.error?.message ?? 'Tu ne fais pas (ou plus) partie de cette partie.'}</p>
        <Link className="button" to={`/join/${code}`}>Rejoindre</Link>
      </main>
    );
  if (!v || v.kind !== 'player') return <main><p className="muted">Connexion…</p></main>;

  return (
    <main className={`phone ${v.status === 'running' && (v.myStep || v.vote || !v.me.alive) ? 'busy' : ''}`}>
      {sun && <Sunrise />}
      <header className="phone-head">
        <Logo size={30} />
        <strong className="ph-name"><span className={`dot ${game.connected ? '' : 'off'}`} />{v.me.pseudo}</strong>
        {v.status === 'running' && (
          <span className={`ph-timer ${left !== null && left > 0 && left <= 10 && !v.timer.paused ? 'ending' : ''}`}>{v.timer.paused && <Pause weight="fill" />}{fmt(left)}</span>
        )}
        <div className="ph-sub">
          <span className="badge"><PhaseIcon phase={v.phase} /> {PHASE_LABELS[v.phase] ?? v.phase}{v.timer.paused ? ' · pause' : ''}</span>
          {v.status === 'running' && v.me.alive && <RoomChip v={v} />}
        </div>
      </header>
      {v.status === 'lobby' ? (
        <Lobby v={v} leave={() => game.cmd({ type: 'player.leave' })} />
      ) : (
        <>
          {game.error && <div className="error">{game.error.message}</div>}
          {v.status === 'over' ? (
            <GameOver winner={v.winner} players={v.players} />
          ) : (verdict && !mustAct) || dawnShow ? (
            <LookAtTv />
          ) : (
            <>
              {/* En haut : ce qui se passe, le plus compact possible. */}
              <section className="phone-status">
                {v.vote && v.me.alive ? <NightLine v={v} /> : <><DawnOrDay v={v} /><LastVote v={v} /></>}
                {!v.me.alive && !v.myStep ? (
                  <Dead v={v} cmd={game.cmd} />
                ) : v.myStep ? (
                  <MyStep v={v} cmd={game.cmd} />
                ) : v.vote ? (
                  <Vote v={v} cmd={game.cmd} />
                ) : (
                  <Neutral v={v} />
                )}
              </section>
              {/* Au centre : la carte de rôle. */}
              <section className="phone-card"><RolePanel v={v} /></section>
            </>
          )}
        </>
      )}
      <Signature />
      {v.status === 'running' && (
        <nav className="dock">
          <button className="secondary" onClick={() => setSheet('map')}><MapTrifold size="1.5em" /> La carte</button>
          {v.voteHistory.length > 0 && <button className="secondary" onClick={() => setSheet('votes')}><ClockCounterClockwise size="1.5em" /> Votes</button>}
        </nav>
      )}
      {sheet === 'map' && (
        <Sheet title="La maison" onClose={() => setSheet(null)}>
          <PlayerMap v={v} title="" />
        </Sheet>
      )}
      {sheet === 'votes' && (
        <Sheet title="Historique des votes" onClose={() => setSheet(null)}>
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
      {v.master && <MasterBadge master={v.master} />}
      <p className="muted">{v.players.length} joueur{v.players.length > 1 ? 's' : ''} au village</p>
      <InstallHint />
      <div className="mosaic">
        {v.players.map((p) => (
          <figure className={`mosaic-p ${p.id === v.me.id ? 'me' : ''}`} key={p.id}>
            <Avatar p={p} />
            <figcaption>{p.pseudo}</figcaption>
          </figure>
        ))}
      </div>
      <p>
        <button className="secondary small" onClick={leave}>Quitter la partie</button>
      </p>
    </>
  );
}

/** Le lieu de réunion de la partie, prêt à entrer dans une phrase. */
const lobbyOf = (v: View) => placeWords(v.rooms.find((r) => r.isLobby)?.name);

/** Écran neutre : rien ne distingue un joueur réveillé d'un autre pour quelqu'un qui regarderait. */
function Neutral({ v }: { v: View }) {
  const night = v.phase === 'night' || v.phase === 'launch' || v.phase === 'return';
  if (v.phase === 'night' && v.step?.label === PRE_DAWN_LABEL) {
    return (
      <div className="neutral is-night">
        <span className="neutral-icon"><SunHorizon /></span>
        <p className="neutral-title">{PRE_DAWN_LABEL}…</p>
        <p className="muted">Ne bouge pas de ta pièce, garde les yeux fermés.</p>
      </div>
    );
  }
  return (
    <div className={`neutral ${night ? 'is-night' : ''}`}>
      <span className="neutral-icon">{night ? <MoonStars /> : <Couch />}</span>
      <p className="neutral-title">{night ? 'Ferme les yeux' : `Rendez-vous ${lobbyOf(v).at}`}</p>
      <p className="muted">{night ? 'Reste dans ta pièce, en silence.' : v.step?.label}</p>
    </div>
  );
}

/** Puce permanente de l'en-tête : la pièce où l'on est affecté. */
function RoomChip({ v }: { v: View }) {
  const room = v.rooms.find((r) => r.id === v.me.roomId);
  if (!room) return null;
  return (
    <span className="room-chip"><MapPin weight="fill" /> <b>{room.number}</b> {room.name}</span>
  );
}

/** Pendant l'aube et le verdict : le téléphone renvoie vers la TV (modèle des jeux de salon). */
function LookAtTv() {
  return (
    <div className="look-tv">
      <Television className="look-tv-icon" />
      <p className="look-tv-title">Regarde la TV</p>
      <Logo size={64} glow />
    </div>
  );
}

/** Pendant le vote, les morts de la nuit tiennent sur une ligne : l'action principale reste visible. */
function NightLine({ v }: { v: View }) {
  const { deaths } = deathsOfDawn(v.announcements, v.players);
  if (!deaths.length) return null;
  return (
    <p className="night-line">
      <Ghost weight="fill" /> Cette nuit : {deaths.map((d, i) => <span key={d.id}>{i > 0 && ', '}<b>{d.pseudo}</b>{d.role ? ` (${roleName(d.role)})` : ''}</span>)}
    </p>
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
      {st.goToLobby && st.sub === 'act' && <p className="badge"><Couch /> {v.rooms.find((r) => r.isLobby)?.name}</p>}
      {(stepId === 'launch' || stepId === 'return' || st.sub === 'return') && (
        <p className="muted small" style={{ margin: 0 }}>Ta pièce est indiquée en haut ; le plan est dans « La carte », en bas.</p>
      )}
      {stepId === 'fox.sniff' && <FoxResult v={v} />}
      {st.input === 'player' && st.sub === 'act' && (
        types.length === 0 ? (
          stepId === 'fox.sniff' ? null : <p className="muted">Choix enregistré.</p>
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
            <div className="pick-grid">
              {targets.map((t) => (
                <button key={t.id} className={`pick ${picked.includes(t.id) ? 'on' : 'secondary'}`} aria-pressed={picked.includes(t.id)} onClick={() => { toggle(t.id); navigator.vibrate?.(10); }}>
                  {t.label}
                  {t.occupant && <div className="muted" style={{ fontWeight: 400 }}>{t.occupant}</div>}
                </button>
              ))}
            </div>
            <p className="row">
              <button className="big-cta" disabled={!canSend} onClick={send}>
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
  const title = vote.round === 2 ? 'Second tour' : 'Qui est le loup\u00a0?';
  const choose = (id: string | null) => {
    navigator.vibrate?.(12);
    cmd({ type: 'player.vote', targetId: id });
  };
  const alive = v.players.filter((p) => p.alive);
  return (
    <section className={`vote-panel ${vote.secret && vote.open ? 'ballot-open' : ''}`}>
      <h2 className="vote-title">{title}{vote.secret ? ' · vote secret' : ''}</h2>
      {vote.round === 2 && <p className="muted">Départagez les ex æquo.</p>}
      {vote.secret && !vote.open && (
        <p className="vote-banner"><b>Débat en cours.</b> À la fin du timer, tu auras quelques secondes pour voter. Prépare ton choix !</p>
      )}
      {vote.allIn && !vote.secret && <p className="vote-banner hot"><b>Tout le monde a voté !</b> Dernières secondes pour changer d’avis.</p>}
      {vote.secret && vote.open && <p className="vote-banner hot"><b>Vote maintenant !</b> Personne ne voit ton choix avant la fin.</p>}
      {!vote.canVote ? (
        <p className="muted">Tu ne peux pas voter aujourd’hui.</p>
      ) : (
        <>
          <div className="vote-grid">
            {alive.map((p) => {
              const candidate = vote.candidates.includes(p.id);
              const mine = vote.myBallot === p.id;
              return (
                <button
                  key={p.id}
                  className={`vote-pick ${mine ? 'on' : ''}`}
                  aria-pressed={mine}
                  disabled={!candidate || !vote.open}
                  onClick={() => choose(p.id)}
                >
                  <Avatar p={p} className="vp-face" />
                  <span className="vp-name">{p.pseudo}</span>
                  {mine && <span className="vp-check"><Check weight="bold" /></span>}
                </button>
              );
            })}
          </div>
          <p className="vote-mine">
            Ton vote : <strong>{vote.myBallot === undefined ? 'aucun' : vote.myBallot === null ? 'personne' : name(vote.myBallot)}</strong>
            {vote.open && <span className="muted"> · modifiable jusqu’à la fin</span>}
          </p>
          <button className={`secondary small ${vote.myBallot === null ? 'on' : ''}`} disabled={!vote.open} onClick={() => choose(null)}>Ne voter contre personne</button>
        </>
      )}
    </section>
  );
}

/** Juste après un vote : qui a voté qui (surtout utile après un vote secret). */
function LastVote({ v }: { v: View }) {
  const last = v.voteHistory.at(-1);
  if (!last || last.day !== v.dayNumber || ['night', 'launch', 'dawn'].includes(v.phase) || v.vote) return null;
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Résultat du vote</h2>
      <VoteHistory log={[last]} players={v.players} />
    </div>
  );
}

function Dead({ v, cmd }: { v: View; cmd: (c: unknown) => void }) {
  const sp = v.spectators;
  const [text, setText] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const room = sp?.rooms.find((r) => r.id === sel);
  const inRoom = sp?.players.filter((p) => p.alive && p.locationId === sel) ?? [];
  const name = (id: string) => v.players.find((p) => p.id === id)?.pseudo ?? '?';
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}><Ghost /> Tu es mort·e</h2>
      <p>Rejoins {lobbyOf(v).the} et suis la partie en silence.</p>
      {sp && (
        <>
        <HouseMap
          compact
          rooms={sp.rooms}
          mode="spectator"
          selected={sel}
          onSelect={(id) => setSel(sel === id ? null : id)}
          players={sp.players.map((p) => ({ id: p.id, pseudo: p.pseudo, photoUrl: p.photoUrl, alive: p.alive, roomId: p.locationId }))}
          badge={(mp) => {
            const p = sp.players.find((x) => x.id === mp.id);
            return p ? `${roleEmoji(p.roleId)} ${roleName(p.roleId)}` : null;
          }}
        />
        <div className="mapinfo muted">
          {room
            ? `${room.name} : ${inRoom.map((p) => `${p.pseudo} (${roleEmoji(p.roleId)} ${roleName(p.roleId)})`).join(', ') || 'personne'}`
            : 'Touche une pièce pour voir qui s’y trouve.'}
        </div>
        </>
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
  const role = v.me.role;
  if (!role) return null;
  const extra = (
    <>
      {v.me.lover && <div><Heart weight="fill" /> Amoureux de {v.me.lover.pseudo} ({v.rooms.find((r) => r.id === v.me.lover!.roomId)?.name})</div>}
      {v.me.sisters.map((s) => <div key={s.id}><UsersThree /> Ta sœur : {s.pseudo} ({v.rooms.find((r) => r.id === s.roomId)?.name})</div>)}
      {role.id === 'fox' && <FoxMemo v={v} />}
      {role.id === 'guard' && typeof v.me.roleState.protectedRoom === 'string' && (
        <div><ShieldCheck /> Dernière pièce protégée (nuit {String(v.me.roleState.night)}) : {v.rooms.find((r) => r.id === v.me.roleState.protectedRoom)?.name}</div>
      )}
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
      <div className="holdhint"><HandTap /> <b>Maintiens ton doigt</b> sur la carte pour découvrir ton rôle</div>
    </div>
  );
}

type Sniff = { night: number; rooms: string[]; found: boolean };

/** Résultat du flair du Renard pour la nuit en cours, affiché pendant son étape. */
function FoxResult({ v }: { v: View }) {
  const sniff = v.me.roleState.sniff as Sniff | undefined;
  if (!sniff || sniff.night !== v.nightNumber) return null;
  const names = sniff.rooms.map((id) => v.rooms.find((r) => r.id === id)?.name ?? '?').join(', ');
  return (
    <div className={`fox-result ${sniff.found ? 'found' : 'none'}`} role="status">
      <strong>{sniff.found ? 'Ça sent le loup !' : 'Aucune odeur de loup.'}</strong>
      <div>{sniff.found ? `Au moins un loup dort dans : ${names}.` : `Personne de louche dans : ${names}. Tu perds ton flair.`}</div>
    </div>
  );
}

/** Mémo du Renard au dos de sa carte : son dernier flair, ou la perte de son pouvoir. */
function FoxMemo({ v }: { v: View }) {
  const sniff = v.me.roleState.sniff as Sniff | undefined;
  if (!sniff) return null;
  const names = sniff.rooms.map((id) => v.rooms.find((r) => r.id === id)?.name ?? '?').join(', ');
  return (
    <div>
      🦊 Nuit {sniff.night} : {sniff.found ? 'au moins un loup' : 'aucun loup'} dans {names}
      {v.me.roleState.lost ? ' (flair perdu)' : ''}
    </div>
  );
}
