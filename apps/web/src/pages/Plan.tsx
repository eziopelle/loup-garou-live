import type { PlanView, PublicPlayer } from '@lg/engine';
import QRCode from 'qrcode';
import { useEffect, useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { Logo, Signature } from '../brand';
import { DawnWaiting, DeathReveal, VerdictReveal, deathsOfDawn, useVerdict } from '../cinema';
import { DayAnnouncements, GameOver } from '../components';
import { HouseMap } from '../housemap';
import { PHASE_LABELS } from '../labels';
import { fmt, useCountdown, useGame } from '../net';
import { SoundToggle, useTvSound } from '../sound';
import { Sunrise, useSunrise } from '../sunrise';
import { VoteBoard } from '../votes';
import { useWakeLock } from '../wakelock';

/** Plan public, affiché sur la TV. Aucun secret : la vue serveur ne contient ni rôle de vivant ni déplacement de la Voyante. */
export function Plan() {
  const code = useParams().code!.toUpperCase();
  const game = useGame<PlanView>(code, 'plan');
  if (!game.view) return <main className="tv"><p className="muted">Connexion…</p></main>;
  return <PlanScreen v={game.view} code={code} connected={game.connected} />;
}

/** Cadre commun des écrans de TV : timer flottant, connexion, plein écran et signature. */
export function TvFrame({ v, connected, children, overlay }: { v: Pick<PlanView, 'status' | 'timer'>; connected: boolean; children: ReactNode; overlay?: boolean }) {
  const left = useCountdown(v.timer.deadline, v.timer.paused, v.timer.remaining);
  useWakeLock(true);
  useTvSound();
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
          <span className={`timer ${v.timer.paused ? 'is-paused' : ''}`}>{v.timer.paused ? '⏸ ' : ''}{fmt(left)}</span>
        </div>
      )}
      <div className="tv-corner">
        <span className="muted small"><span className={`dot ${connected ? '' : 'off'}`} />{connected ? 'en direct' : 'reconnexion…'}</span>
        <SoundToggle />
        {!full && document.fullscreenEnabled && (
          <button className="secondary small" onClick={() => void document.documentElement.requestFullscreen()}>⛶ Plein écran</button>
        )}
      </div>
    </>
  );
}

export function PlanScreen({ v, code, connected }: { v: PlanView; code: string; connected: boolean }) {
  const left = useCountdown(v.timer.deadline, v.timer.paused, v.timer.remaining);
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
  const title = `${PHASE_LABELS[v.phase] ?? v.phase}${v.phase === 'night' || v.phase === 'launch' ? (v.nightNumber ? ` ${v.nightNumber}` : '') : v.dayNumber ? ` · jour ${v.dayNumber}` : ''}`;
  const alive = v.players.filter((p) => p.alive).length;

  return (
    <TvFrame v={v} connected={connected} overlay={dawnStage}>
      <main className={`tv plan ${dark ? 'night' : 'day'}`}>
        <header className="tv-head">
          <Logo size={64} glow />
          <div style={{ flex: 1 }}>
            <h1>{title}</h1>
            {v.step && <div className="step-label">{v.step.label}{v.step.sub === 'return' ? (v.step.key.endsWith(':vote') ? ' · 🤫 à vous de voter' : ' · retour') : ''}</div>}
          </div>
          {running && <div className={`timer big-timer ${v.timer.paused ? 'is-paused' : ''}`}>{v.timer.paused ? '⏸ ' : ''}{fmt(left)}</div>}
        </header>

        {v.timer.paused && running && <div className="pause-banner big">⏸ Partie en pause</div>}

        {v.status === 'lobby' && <LobbyBoard code={code} players={v.players} />}
        {v.status === 'over' && <GameOver winner={v.winner} players={v.players} />}
        {liveVote && <VoteBoard players={v.players} vote={liveVote} />}
        {voteResult && <VoteBoard key={`${voteResult.day}:${voteResult.round}`} players={v.players} record={voteResult} />}
        {['tie', 'vote', 'reveal', 'reaction'].includes(v.phase) && running && !liveVote && !voteResult && <DayAnnouncements announcements={v.announcements} players={v.players} />}
        {v.phase === 'dawn' && running && !dawnStage && <DayAnnouncements announcements={v.announcements} players={v.players} />}

        {v.status === 'running' && !liveVote && !voteResult && (
          <>
            <div className="tv-stats"><span>🙂 <b>{alive}</b> vivant{alive > 1 ? 's' : ''}</span><span>💀 <b>{v.players.length - alive}</b> mort{v.players.length - alive > 1 ? 's' : ''}</span></div>
            <HouseMap rooms={v.rooms} mode="tv" players={v.players.map((p) => ({ id: p.id, pseudo: p.pseudo, photoUrl: p.photoUrl, alive: p.alive, roomId: p.roomId }))} />
          </>
        )}
        <Signature />
      </main>
      {sun && <Sunrise />}
      {verdict && <VerdictReveal key={verdict.seq} verdict={verdict} />}
      {dawnStage && (v.dawnHeld ? <DawnWaiting /> : <DeathReveal key={v.cue!.seq} seq={v.cue!.seq} deaths={deaths} growl={growl} />)}
    </TvFrame>
  );
}

/** Au lobby, la TV sert d'affiche : QR code géant et joueurs qui arrivent. */
function LobbyBoard({ code, players }: { code: string; players: PublicPlayer[] }) {
  const [qr, setQr] = useState('');
  const url = `${location.origin}/join/${code}`;
  useEffect(() => {
    void QRCode.toDataURL(url, { margin: 1, width: 560, color: { dark: '#0a2119', light: '#f3efe0' } }).then(setQr);
  }, [url]);
  return (
    <>
      <div className="card lobby-board">
        {qr && <img src={qr} alt="QR code pour rejoindre" className="lobby-qr" />}
        <div>
          <h1 style={{ marginTop: 0 }}>🐺 Rejoins la partie !</h1>
          <p>📱 Scanne le QR code, ou va sur <strong>{location.host}/join</strong></p>
          <p>Code de la partie : <strong className="big">{code}</strong></p>
          <p className="muted">🙋 {players.length} joueur{players.length > 1 ? 's ont' : ' a'} rejoint</p>
        </div>
      </div>
      <div className="grid lobby-grid">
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
