import type { Room } from '@lg/engine';
import { Couch } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { FloorPlans } from './floorplan';
import { defaultLobby, gameRooms, isPickable, moveLobby, nameFit, placeFloors, suggestRooms, tourOrder, type House } from './house';

/** Lobby du MJ : on touche les pièces du plan pour en faire des chambres de jeu. */
export function HousePicker({ house, rooms, needed, onChange }: { house: House; rooms: Room[]; needed: number; onChange: (rooms: Room[]) => void }) {
  const placed = useMemo(() => placeFloors(house.floors, 0.95), [house]);
  const byId = new Map(rooms.map((r) => [r.id, r]));
  // Le lieu de réunion choisi par le MJ, même hors plan ; sinon celui par défaut.
  const current = rooms.find((r) => r.isLobby);
  const lobbyId = current ? current.id : defaultLobby(house)?.id;
  const picked = rooms.filter((r) => !r.isLobby).map((r) => r.id);
  const toggle = (id: string) => onChange(gameRooms(house, picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id], lobbyId, rooms));
  const onPlan = new Set(house.floors.flatMap((f) => f.rooms.map((r) => r.id)));
  const missing = needed - picked.length;

  return (
    <div>
      <label htmlFor="lobby-room">Lieu de réunion : le vote, les loups, la Sorcière et les morts</label>
      <select id="lobby-room" value={lobbyId ?? ''} onChange={(e) => onChange(moveLobby(house, e.target.value, rooms))}>
        {[...house.floors].reverse().map((f) => (
          <optgroup key={f.lvl} label={f.name}>
            {tourOrder({ floors: [f] }).map((r) => <option key={r.id} value={r.id}>{byId.get(r.id)?.name ?? r.name}</option>)}
          </optgroup>
        ))}
        {rooms.some((r) => !onPlan.has(r.id)) && (
          <optgroup label="Hors plan">
            {rooms.filter((r) => !onPlan.has(r.id)).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </optgroup>
        )}
      </select>
      <p className="muted">
        Touche les pièces où l’on joue : une par joueur. Les numéros suivent le tour de la maison, donc deux numéros
        qui se suivent sont proches (Montreur d’ours, Renard). Ils sont recalculés à chaque changement ici.
      </p>
      <div className="row" style={{ margin: '10px 0' }}>
        <button className="small" onClick={() => onChange(gameRooms(house, suggestRooms(house, needed, lobbyId), lobbyId, rooms.filter((r) => onPlan.has(r.id) || r.isLobby)))}>
          Choisir {needed} chambres pour moi
        </button>
        <span className={missing > 0 ? 'picker-count missing' : 'picker-count'}>
          {picked.length} chambre{picked.length > 1 ? 's' : ''} choisie{picked.length > 1 ? 's' : ''}
          {missing > 0 ? `, encore ${missing}` : ''}
        </span>
      </div>
      <FloorPlans
        placed={placed}
        className="picker"
        tile={(r, style) => {
          if (!isPickable(r)) return null;
          const g = byId.get(r.id);
          if (g?.isLobby)
            return (
              <div key={r.id} className="hm-room lobby" style={style}>
                <span className="hm-name"><Couch /> {g.name}</span>
              </div>
            );
          return (
            <button key={r.id} type="button" className={`hm-room pickable ${g ? 'on' : ''}`} style={style} aria-pressed={Boolean(g)} aria-label={r.name} title={r.name} onClick={() => toggle(r.id)}>
              {g && <span className="hm-num">{g.number}</span>}
              {r.w * r.h >= 6 && <span className="hm-name" style={{ fontSize: `${nameFit(g?.name ?? r.name, r.w, 0.56).size}em` }}>{g?.name ?? r.name}</span>}
            </button>
          );
        }}
      />
    </div>
  );
}
