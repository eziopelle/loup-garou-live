import type { Announcement, PublicPlayer } from '@lg/engine';
import { roleName } from './labels';

const WINNERS: Record<string, string> = {
  village: 'Le village a gagné 🎉',
  wolves: 'Les loups-garous ont gagné 🐺',
  lovers: 'Les amoureux ont gagné 💘',
  angel: "L'Ange a gagné 😇",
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
      {today.some((a) => a.type === 'bear.growl') && <p className="growl">🐻 Le MJ grogne !</p>}
      <div className="grid">
        {deaths.map((d) => (
          <div key={d.seq} className="player dead-reveal">
            {photo(d.payload.playerId) ? <img src={photo(d.payload.playerId)!} alt="" /> : <div className="avatar" />}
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

export function GameOver({ winner, players }: { winner: string | null; players: PublicPlayer[] }) {
  return (
    <div className="card">
      <h1>{winnerText(winner)}</h1>
      <table>
        <tbody>
          {players.map((p) => (
            <tr key={p.id} style={{ opacity: p.alive ? 1 : 0.5 }}>
              <td>{p.pseudo}</td>
              <td>{roleName(p.revealedRole)}</td>
              <td className="muted">{p.alive ? 'vivant' : 'mort'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
