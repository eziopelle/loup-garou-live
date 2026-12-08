import type { Announcement, PublicPlayer } from '@lg/engine';
import { Crown, Heart, PawPrint, Skull, Smiley, Trophy } from '@phosphor-icons/react';
import { useEffect, type ReactNode } from 'react';
import { Avatar } from './brand';
import { roleName } from './labels';
import { roleEmoji, teamOf } from './roles';
import { play } from './sound';

const WINNERS: Record<string, string> = {
  village: 'Le village a gagné',
  wolves: 'Les loups-garous ont gagné',
  lovers: 'Les amoureux ont gagné',
  angel: "L'Ange a gagné",
  none: 'Personne ne survit…',
};
export const winnerText = (w: string | null) => (w ? (WINNERS[w] ?? w) : '');

/** Annonces du jour en cours : morts révélés (avec animation), grognement de l'ours, résultat du vote. */
export function DayAnnouncements({ announcements, players }: { announcements: Announcement[]; players: PublicPlayer[] }) {
  const lastDawn = [...announcements].reverse().find((a) => a.type === 'dawn');
  if (!lastDawn) return null;
  const today = announcements.filter((a) => a.seq >= lastDawn.seq);
  const name = (id: unknown) => players.find((p) => p.id === id)?.pseudo ?? '?';
  const photo = (id: unknown) => players.find((p) => p.id === id)?.photoUrl;
  const deaths = today.filter((a) => a.type === 'death');
  const nightDeaths = (lastDawn.payload.deaths as string[]) ?? [];
  return (
    <div className="card">
      {nightDeaths.length === 0 && <p>Personne n’est mort cette nuit.</p>}
      {today.some((a) => a.type === 'bear.growl') && <p className="growl"><PawPrint /> Le MJ grogne !</p>}
      <div className="grid">
        {deaths.map((d) => (
          <div key={d.seq} className="player dead-reveal">
            <Avatar p={{ id: String(d.payload.playerId), pseudo: name(d.payload.playerId), photoUrl: photo(d.payload.playerId) }} className="avatar" />
            <div>{name(d.payload.playerId)}</div>
            <div className="flip badge">{d.payload.role ? roleName(d.payload.role as string) : 'rôle caché'}</div>
          </div>
        ))}
      </div>
      {today
        .filter((a) => ['idiot.pardoned', 'maid.took', 'vote.restricted', 'village.powersLost', 'revive'].includes(a.type))
        .map((a) => (
          <p key={a.seq} className="muted">
            {a.type === 'idiot.pardoned' && `${name(a.payload.playerId)} était l’Idiot du village : il survit mais ne vote plus.`}
            {a.type === 'maid.took' && `${name(a.payload.playerId)} était la Servante dévouée : elle prend le rôle de ${name(a.payload.eliminatedId)}.`}
            {a.type === 'vote.restricted' && `Le Bouc émissaire a choisi qui votera demain.`}
            {a.type === 'village.powersLost' && 'La Vieille branche a été éliminée : les villageois perdent leurs pouvoirs.'}
            {a.type === 'revive' && `${name(a.payload.playerId)} revient à la vie (décision du MJ).`}
          </p>
        ))}
    </div>
  );
}

const WIN_ICON: Record<string, ReactNode> = { village: <Trophy />, wolves: <PawPrint />, lovers: <Heart weight="fill" />, angel: <Crown />, none: <Skull /> };

/** Fin de partie : le camp gagnant en grand, puis tous les rôles dévoilés, gagnants mis en avant. */
export function GameOver({ winner, players }: { winner: string | null; players: PublicPlayer[] }) {
  useEffect(() => {
    play('gong');
    play('sting', 1200);
  }, []);
  const isWinner = (p: PublicPlayer) => (winner === 'village' || winner === 'wolves' ? teamOf(p.revealedRole) === winner : p.alive);
  const sorted = [...players].sort((a, b) => Number(isWinner(b)) - Number(isWinner(a)));
  return (
    <section className={`gameover win-${winner ?? 'none'}`}>
      <div className="sparks" aria-hidden>
        {Array.from({ length: 18 }, (_, i) => (
          <span key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 6) * 0.6}s` }} />
        ))}
      </div>
      <div className="go-banner">
        <span className="go-emoji">{WIN_ICON[winner ?? 'none'] ?? <Trophy />}</span>
        <h1>{winnerText(winner)}</h1>
        <p className="muted">Fin de la partie · voici qui était qui</p>
      </div>
      <div className="go-grid">
        {sorted.map((p, i) => (
          <article key={p.id} className={`go-card ${isWinner(p) ? 'winner' : ''} ${p.alive ? '' : 'dead'}`} style={{ animationDelay: `${0.6 + i * 0.08}s` }}>
            <Avatar p={p} />
            <b>{p.pseudo}</b>
            <span className="go-role">{roleEmoji(p.revealedRole)} {roleName(p.revealedRole)}</span>
            <span className="go-state">{isWinner(p) ? <><Trophy /> gagnant</> : p.alive ? <><Smiley /> vivant</> : <><Skull /> mort</>}</span>
          </article>
        ))}
      </div>
    </section>
  );
}
