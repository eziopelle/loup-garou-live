import { Bed, Couch, MapPin, MoonStars, Skull, User } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { Avatar } from './brand';
import type { Room } from '@lg/engine';
import { FloorPlans } from './floorplan';
import { nameFit, offPlanFloor, placeFloors, useHouse, usesHouse, type House } from './house';

export interface MapPlayer {
  id: string;
  pseudo: string;
  photoUrl: string | null;
  alive: boolean;
  /** Pièce où se trouve le joueur sur la carte (sa chambre, ou ailleurs pour la vue spectateurs). */
  roomId: string | null;
}

type Mode = 'tv' | 'spectator' | 'player';

interface Props {
  rooms: Room[];
  players: MapPlayer[];
  mode: Mode;
  myRoomId?: string | null;
  selected?: string | null;
  onSelect?: (roomId: string) => void;
  compact?: boolean;
  /** Texte sous le pseudo (vue spectateurs : le rôle). */
  badge?: (p: MapPlayer) => string | null;
}

/**
 * La carte de la maison :
 *  - 'tv' et 'spectator' : visages des occupants (spectateurs : en temps réel, déplacement de la Voyante compris).
 *  - 'player' : on voit seulement quelles pièces sont occupées, jamais par qui.
 * Avec le plan de la maison (/maison.json) et des pièces choisies dessus, c'est le vrai plan ; sinon, un schéma
 * avec le salon au centre et les chambres autour.
 */
export function HouseMap(props: Props) {
  const house = useHouse();
  if (house === undefined) return <div className={`housemap ${props.compact ? 'compact' : ''}`} />;
  return usesHouse(house, props.rooms) ? <RealMap {...props} house={house} /> : <SchematicMap {...props} />;
}

function RealMap({ house, rooms, players, mode, myRoomId, selected, onSelect, compact, badge }: Props & { house: House }) {
  const ids = rooms.map((r) => r.id).join('|');
  // Seulement les niveaux où l'on joue : les pièces sont d'autant plus grandes à l'écran.
  const placed = useMemo(() => {
    const used = house.floors
      .filter((f) => f.rooms.some((h) => rooms.some((r) => r.id === h.id)))
      .map((f) => (compact ? { ...f, rooms: f.rooms.filter((r) => r.type !== 'ext') } : f));
    const off = offPlanFloor(house, rooms);
    return placeFloors(off ? [...used, off] : used, compact ? 0.85 : 2.15);
  }, [house, ids, compact]);
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const dead = players.filter((p) => !p.alive);
  const tiny = compact && mode !== 'player';

  return (
    <FloorPlans
      placed={placed}
      className={compact ? 'compact' : ''}
      tile={(h, style) => {
        const r = byId.get(h.id);
        if (!r) {
          // Pièce hors jeu : juste son nom, en repère, sur les grands écrans.
          if (compact || !['piece', 'cave'].includes(h.type) || h.w * h.h < 6) return null;
          return <div key={h.id} className="hm-room off" style={style}><span className="hm-name" style={{ fontSize: `${nameFit(h.name, h.w, 0.5).size}em` }}>{h.name}</span></div>;
        }
        if (r.isLobby)
          return (
            <div key={r.id} className="hm-room lobby" style={style}>
              <span className="hm-name"><Couch /> {!compact && r.name}</span>
              {dead.length > 0 &&
                (compact ? (
                  <span className="hm-state"><Skull /> {dead.length}</span>
                ) : (
                  <div className="hm-dead" style={{ ['--cols' as string]: Math.max(3, Math.ceil(Math.sqrt(dead.length * 1.8))) }}>
                    {dead.map((p) => <Avatar key={p.id} p={p} />)}
                  </div>
                ))}
            </div>
          );
        // Un joueur qui rend visite à quelqu'un (Voyante, amoureux) s'affiche dans la pièce visitée.
        const occ = players.filter((p) => p.alive && p.roomId === r.id);
        const grave = !occ.length && players.some((p) => !p.alive && p.roomId === r.id);
        // Grand écran : le visage prend la hauteur que laissent le nom de la pièce, le pseudo et le rôle.
        const title = `${r.number} ${r.name}`;
        const fit = nameFit(title, h.w, 0.56);
        const roomy = h.h >= 4.4 && occ.length === 1; // sinon, l'emoji du rôle suffit
        const face = Math.max(0.9, Math.min((h.w * 0.62) / Math.max(1, occ.length), h.h - 0.4 - fit.lines * fit.size * 1.15 - 0.85 - (badge && roomy ? 0.65 : 0)));
        const whoSize = (o: MapPlayer) => Math.max(0.45, Math.min(0.68, (h.w / occ.length - 0.3) / ((o.pseudo.length + (badge && !roomy ? 2.5 : 0)) * 0.64)));
        const cls = ['hm-room', occ.length ? 'occupied' : grave ? 'dead' : 'empty', myRoomId === r.id ? 'mine' : '', selected === r.id ? 'selected' : '', onSelect ? 'tap' : ''].join(' ');
        return (
          <button key={r.id} type="button" className={cls} style={style} aria-label={`${r.number}, ${r.name}`} title={r.name} onClick={() => onSelect?.(r.id)} tabIndex={onSelect ? 0 : -1}>
            {compact && !tiny && <span className="hm-num">{myRoomId === r.id && <MapPin weight="fill" />}{r.number}</span>}
            {!compact && <span className="hm-name" style={{ fontSize: `${fit.size}em` }}><b className="hm-num">{r.number}</b> {r.name}</span>}
            {mode === 'player' || !occ.length ? (
              <span className="hm-state">{occ.length ? <User weight="fill" /> : grave ? <Skull /> : mode === 'player' ? <Bed /> : <MoonStars />}</span>
            ) : (
              <span className="hm-faces" style={compact ? undefined : { ['--face' as string]: `${face}em` }}>
                {occ.map((o) => (
                  <span key={o.id} className="hm-face">
                    <Avatar p={o} />
                    <span className="hm-who" style={compact ? undefined : { fontSize: `${whoSize(o)}em` }}>{!compact && badge && !roomy ? `${badge(o)?.split(' ')[0]} ` : ''}{o.pseudo}</span>
                    {!compact && badge && roomy && <span className="hm-badge">{badge(o)}</span>}
                  </span>
                ))}
              </span>
            )}
          </button>
        );
      }}
    />
  );
}

function SchematicMap({ rooms, players, mode, myRoomId, selected, onSelect, compact, badge }: Props) {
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
