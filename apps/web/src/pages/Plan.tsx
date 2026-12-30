import type { GameMaster, PlanView, PublicPlayer } from '@lg/engine';
import { CornersOut, DeviceMobile, Pause } from '@phosphor-icons/react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { Avatar, Logo, Signature } from '../brand';
import { DawnWaiting, DeathReveal, VerdictReveal, deathsOfDawn, useVerdict } from '../cinema';
import { DayAnnouncements, GameOver } from '../components';
import { HouseMap } from '../housemap';
import { PHASE_LABELS } from '../labels';
import { MotionToggle, SealOverlay, useIdle, useSealTransition } from '../motion';
import { fmt, useCountdown, useGame } from '../net';
import { SoundToggle, play, useTvSound } from '../sound';
import { Sunrise, useSunrise } from '../sunrise';
import { PlayersBoard, VoteBoard, gridShape } from '../votes';
import { MasterBadge } from './Join';
import { useWakeLock } from '../wakelock';

/** Plan public, affiché sur la TV. Aucun secret : la vue serveur ne contient ni rôle de vivant ni déplacement de la Voyante. */
export function Plan() {
  const code = useParams().code!.toUpperCase();
  const game = useGame<PlanView>(code, 'plan');
  if (!game.view) return <main className="tv"><p className="muted">Connexion…</p></main>;
  return <PlanScreen v={game.view} code={code} connected={game.connected} />;
}

/** Timer de la TV : pulse en rouge et fait tic-tac pendant les 10 dernières secondes. */
export function TvTimer({ v, className = '' }: { v: Pick<PlanView, 'status' | 'timer'>; className?: string }) {
  const left = useCountdown(v.timer.deadline, v.timer.paused, v.timer.remaining);
  const ending = !v.timer.paused && left !== null && left > 0 && left <= 10;
  useEffect(() => {
    if (ending) play('tick');
  }, [ending, left]);
  return (
    <div className={`timer big-timer ${className} ${v.timer.paused ? 'is-paused' : ''} ${ending ? 'ending' : ''}`}>
      {v.timer.paused && <Pause weight="fill" />}
      {fmt(left)}
    </div>
  );
}

/**
 * Cadre commun des écrans de TV : zone de sécurité, timer flottant (salon), connexion, son, animations,
 * plein écran et signature. Les commandes s'effacent après 3 s sans bouger la souris.
 */
export function TvFrame({ v, connected, children, overlay }: { v: Pick<PlanView, 'status' | 'timer'>; connected: boolean; children: ReactNode; overlay?: boolean }) {
  useWakeLock(true);
  useTvSound();
  const idle = useIdle(3000);
  const [full, setFull] = useState(Boolean(document.fullscreenElement));
  useEffect(() => {
    const on = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  return (
    <>
      {children}
      {v.status === 'running' && overlay && (
        <div className="tv-float">
          <TvTimer v={v} />
        </div>
      )}
      <div className={`tv-corner ${idle && connected ? 'idle' : ''}`}>
        <span className="muted small"><span className={`dot ${connected ? '' : 'off'}`} />{connected ? 'en direct' : 'reconnexion…'}</span>
        <SoundToggle />
        <MotionToggle />
        {!full && document.fullscreenEnabled && (
          <button className="secondary small" onClick={() => void document.documentElement.requestFullscreen()}><CornersOut /> Plein écran</button>
        )}
      </div>
    </>
  );
}

export function PlanScreen({ v, code, connected }: { v: PlanView; code: string; connected: boolean }) {
  const running = v.status === 'running';
  const dark = ['launch', 'night', 'return'].includes(v.phase) && running;
  const sun = useSunrise(v.phase, v.status);
  const verdict = useVerdict(v.announcements, v.players);
  const liveVote = running && v.vote ? v.vote : null;
  // Juste après le vote (égalité, révélation, retour aux chambres) : on dévoile qui a voté qui.
  const lastVote = v.voteHistory.at(-1);
  const voteResult = running && !liveVote && lastVote && lastVote.day === v.dayNumber && !['night', 'launch', 'dawn'].includes(v.phase) ? lastVote : undefined;
  const dawnStage = running && v.phase === 'dawn' && (v.dawnHeld || v.cue?.kind === 'dawn.reveal');
  const { deaths, growl } = deathsOfDawn(v.announcements, v.players);
  // Après le vote (égalité, révélation, retour aux chambres), on reste au « Jour N » : l'étape dit le reste.
  const phaseName = ['tie', 'reveal', 'reaction', 'return'].includes(v.phase) ? PHASE_LABELS.vote : (PHASE_LABELS[v.phase] ?? v.phase);
  const num = v.phase === 'night' || v.phase === 'launch' ? v.nightNumber : v.dayNumber;
  const title = v.status === 'lobby' ? 'Loup-Garou Live' : v.status === 'over' ? 'Fin de partie' : `${phaseName}${num ? ` ${num}` : ''}`;
  const stepLabel = v.step ? `${v.step.label}${v.step.sub === 'return' ? (v.step.key.endsWith(':vote') ? ' · à vous de voter' : ' · retour') : ''}` : '';
  const alive = v.players.filter((p) => p.alive).length;
  // Pendant les grands moments (aube, verdict, lever du soleil), aucun chiffre ne vient casser la tension.
  const drama = Boolean(sun || verdict || dawnStage);
  // Transition « sceau » à chaque changement de phase (sauf l'aube, qui a déjà son lever de soleil).
  const seal = useSealTransition(running ? v.phase : v.status, title.toUpperCase(), v.phase === 'dawn' || v.status !== 'running');
  useEffect(() => {
    if (seal) play('seal');
  }, [seal]);

  return (
    <TvFrame v={v} connected={connected}>
      <main className={`tv plan ${dark ? 'night' : 'day'}`}>
        {v.status !== 'lobby' && (
          <header className="tv-head">
            <Logo size={56} glow />
            <h1 className="tv-title">
              {title}
              {stepLabel && running && <span className="step-label"> · {stepLabel}</span>}
            </h1>
            {v.master && <MasterBadge master={v.master} />}
            {running && !drama && <TvTimer v={v} />}
          </header>
        )}

        {v.timer.paused && running && <div className="pause-banner big"><Pause weight="fill" /> Partie en pause</div>}

        {v.status === 'lobby' && <LobbyBoard code={code} players={v.players} master={v.master} />}
        {v.status === 'over' && <GameOver winner={v.winner} players={v.players} />}
        {liveVote && <VoteBoard players={v.players} vote={liveVote} />}
        {voteResult && <VoteBoard key={`${voteResult.day}:${voteResult.round}`} players={v.players} record={voteResult} />}
        {['tie', 'vote', 'reveal', 'reaction'].includes(v.phase) && running && !liveVote && !voteResult && <DayAnnouncements announcements={v.announcements} players={v.players} />}
        {v.phase === 'dawn' && running && !dawnStage && <DayAnnouncements announcements={v.announcements} players={v.players} />}

        {running && v.step?.scene === 'wolves' && !drama && <PlayersBoard players={v.players} />}
        {v.status === 'running' && !liveVote && !voteResult && v.step?.scene !== 'wolves' && (
          <>
            <div className="tv-stats">
              <span><b>{alive}</b> vivant{alive > 1 ? 's' : ''}</span>
              <span><b>{v.players.length - alive}</b> mort{v.players.length - alive > 1 ? 's' : ''}</span>
            </div>
            <HouseMap rooms={v.rooms} mode="tv" players={v.players.map((p) => ({ id: p.id, pseudo: p.pseudo, photoUrl: p.photoUrl, alive: p.alive, roomId: p.roomId }))} />
          </>
        )}
        {v.status !== 'lobby' && <Signature />}
      </main>
      {sun && <Sunrise />}
      {verdict && <VerdictReveal key={verdict.seq} verdict={verdict} />}
      {dawnStage && (v.dawnHeld ? <DawnWaiting /> : <DeathReveal key={v.cue!.seq} seq={v.cue!.seq} deaths={deaths} growl={growl} />)}
      {seal && !drama && <SealOverlay label={seal} />}
    </TvFrame>
  );
}

/** Au lobby, la TV sert d'affiche : QR code géant à gauche, les joueurs qui arrivent à droite. */
function LobbyBoard({ code, players, master }: { code: string; players: PublicPlayer[]; master: GameMaster | null }) {
  const [qr, setQr] = useState('');
  const url = `${location.origin}/join/${code}`;
  useEffect(() => {
    void QRCode.toDataURL(url, { margin: 1, width: 720, color: { dark: '#0a2119', light: '#f3efe0' } }).then(setQr);
  }, [url]);
  // Un « pop » à chaque arrivée.
  const { cols, rows } = gridShape(players.length);
  const count = useRef(players.length);
  useEffect(() => {
    if (players.length > count.current) play('pop');
    count.current = players.length;
  }, [players.length]);
  return (
    <section className="lobby-tv">
      <div className="lobby-join">
        <div className="lobby-brand">
          <Logo size={72} glow />
          <div>
            <span className="wordmark">JOUEURS DU XI</span>
            <h1>Loup-Garou Live</h1>
          </div>
        </div>
        {qr && <img src={qr} alt="QR code pour rejoindre" className="lobby-qr" />}
        <p className="lobby-how"><DeviceMobile /> Scanne, ou va sur <strong>{location.host}/join</strong></p>
        <div className="lobby-code" aria-label={`Code ${code}`}>{code}</div>
      </div>
      <div className="lobby-players">
        <div className="lobby-players-head">
          <h2>{players.length} joueur{players.length > 1 ? 's' : ''} au village</h2>
          {master && <MasterBadge master={master} big />}
        </div>
        <div className="lobby-mosaic" style={{ '--cols': cols, '--rows': rows } as CSSProperties}>
          {players.map((p) => (
            <figure key={p.id} className="lobby-p">
              <Avatar p={p} className="lobby-av" />
              <figcaption>{p.pseudo}</figcaption>
            </figure>
          ))}
          {players.length === 0 && <p className="muted">En attente des premiers villageois…</p>}
        </div>
      </div>
    </section>
  );
}
