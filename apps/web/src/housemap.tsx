import { Bed, Couch, MapPin, MoonStars, Skull, User } from '@phosphor-icons/react';
import { Avatar } from './brand';
import type { Room } from '@lg/engine';

export interface MapPlayer {
  id: string;
  pseudo: string;
  photoUrl: string | null;
  alive: boolean;
  /** Pièce où se trouve le joueur sur la carte (sa chambre, ou ailleurs pour la vue spectateurs). */
  roomId: string | null;
}

type Mode = 'tv' | 'spectator' | 'player';

/**
 * La maison vue du dessus : le salon au centre, les chambres autour.
 *  - 'tv' et 'spectator' : visages des occupants (spectateurs : en temps réel, déplacement de la Voyante compris).
 *  - 'player' : on voit seulement quelles pièces sont occupées, jamais par qui.
 * Quand le vrai plan sera prêt, il suffira de poser /map.jpg dans apps/web/public/ et d'ajuster les
 * positions dans `positionOf` : le reste (occupants, clics) ne change pas.
 */
export function HouseMap({ rooms, players, mode, myRoomId, selected, onSelect, compact, badge }: {
  rooms: Room[];
  players: MapPlayer[];
  mode: Mode;
  myRoomId?: string | null;
  selected?: string | null;
  onSelect?: (roomId: string) => void;
  compact?: boolean;
  /** Texte sous le pseudo (vue spectateurs : le rôle). */
  badge?: (p: MapPlayer) => string | null;
}) {
  const lobby = rooms.find((r) => r.isLobby);
  const bedrooms = rooms.filter((r) => !r.isLobby).sort((a, b) => a.number - b.number);
  const n = Math.max(1, bedrooms.length);
  const width = compact ? (n <= 8 ? 23 : n <= 12 ? 19 : 15) : n <= 8 ? 15 : n <= 12 ? 12 : 9.5;
  // Les tuiles sont centrées sur l'ellipse : le rayon laisse une demi-tuile de marge pour ne jamais déborder du cadre.
  const rx = 50 - width / 2 - 1.5;
  const ry = compact ? 50 - 12 : 38;
  const positionOf = (i: number) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return { x: 50 + rx * Math.cos(a), y: 50 + ry * Math.sin(a) };
  };
  const fontSize = compact ? (n <= 8 ? '.78rem' : '.62rem') : n <= 8 ? 'clamp(.8rem, 1.45vw, 1.35rem)' : 'clamp(.65rem, 1.05vw, 1rem)';
  const dead = players.filter((p) => !p.alive);
  const here = (roomId: string) => players.filter((p) => p.alive && p.roomId === roomId);
  const homeDead = (roomId: string) => players.some((p) => !p.alive && p.roomId === roomId);

  return (
    <div className={`housemap ${compact ? 'compact' : ''}`} style={{ fontSize }}>
      <span className="map-chip">🏗️ plan en préparation</span>
      <svg className="map-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {bedrooms.map((r, i) => {
          const p = positionOf(i);
          return <line key={r.id} x1={50} y1={50} x2={p.x} y2={p.y} />;
        })}
      </svg>

      {bedrooms.map((r, i) => {
        const p = positionOf(i);
        const occ = here(r.id);
        const first = occ[0];
        const state = occ.length > 0 ? 'occupied' : homeDead(r.id) ? 'dead' : 'empty';
        const cls = ['room-tile', state === 'empty' ? 'empty' : '', state === 'dead' ? 'dead' : '', myRoomId === r.id ? 'mine' : '', selected === r.id ? 'selected' : '', onSelect ? 'tap' : ''].join(' ');
        return (
          <button key={r.id} type="button" className={cls} style={{ left: `${p.x}%`, top: `${p.y}%`, width: `${width}%` }} onClick={() => onSelect?.(r.id)}>
            <span className="rn">{r.number}</span>
            <span className="rname">{r.name}</span>
            {mode !== 'player' && first && (
              <>
                <Avatar p={first} className="face-img" />
                <span className="who">{occ.map((o) => o.pseudo).join(' + ')}</span>
                {badge && occ.map((o) => <span key={o.id} className="rn">{badge(o)}</span>)}
              </>
            )}
            {mode !== 'player' && !first && <span className="state">{state === 'dead' ? <Skull /> : <MoonStars />}</span>}
            {mode === 'player' && <span className="state">{state === 'occupied' ? <User weight="fill" /> : state === 'dead' ? <Skull /> : <Bed />}</span>}
            {myRoomId === r.id && <span className="you"><MapPin weight="fill" /></span>}
          </button>
        );
      })}

      {lobby && (
        <div className="room-tile lobby" style={{ left: '50%', top: '50%', width: compact ? '34%' : '27%' }}>
          <span className="rname"><Couch /> {lobby.name}</span>
          {mode === 'player' ? (
            <span className="state">{dead.length > 0 ? <><Skull /> ×{dead.length}</> : <Couch />}</span>
          ) : dead.length > 0 ? (
            <div className="faces">
              {dead.map((p) => (
                <div key={p.id} className="mini" title={p.pseudo}>
                  <Avatar p={p} />
                  <span>{p.pseudo}</span>
                </div>
              ))}
            </div>
          ) : (
            <span className="rn">les morts se réuniront ici</span>
          )}
        </div>
      )}
    </div>
  );
}
