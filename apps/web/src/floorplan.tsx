import type { CSSProperties, ReactNode } from 'react';
import { GUTTER, doorGeometry, type HouseDoor, type HouseRoom, type PlacedHouse } from './house';

/** Ordre de dessin : les escaliers et les murs pleins par-dessus les pièces. */
const LAYER: Partial<Record<HouseRoom['type'], number>> = { ext: 0, tour: 1, mur: 3, spiral: 4, stair: 4, droit: 4 };
const layer = (r: HouseRoom) => LAYER[r.type] ?? 2;

function Spiral({ r }: { r: HouseRoom }) {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const R = Math.min(r.w, r.h) / 2 - 0.05;
  return (
    <g className="fp-stairs">
      <circle cx={cx} cy={cy} r={R} />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        return <line key={i} x1={cx + R * 0.18 * Math.cos(a)} y1={cy + R * 0.18 * Math.sin(a)} x2={cx + R * Math.cos(a)} y2={cy + R * Math.sin(a)} />;
      })}
    </g>
  );
}

/** Escalier droit ou aller-retour : des marches, et le palier laissé vide. */
function Steps({ r }: { r: HouseRoom }) {
  const uturn = r.type === 'stair';
  const side = uturn ? (r.land ?? (r.h >= r.w ? 'N' : 'E')) : (r.dir ?? (r.w >= r.h ? 'E' : 'S'));
  const upright = side === 'N' || side === 'S';
  const len = upright ? r.h : r.w;
  const landing = uturn ? Math.min((upright ? r.w : r.h) / 2, len * 0.35) : 0;
  const n = Math.max(2, Math.round((len - landing) / 0.32));
  const at = (t: number) => (side === 'N' ? r.y + t : side === 'S' ? r.y + r.h - t : side === 'W' ? r.x + t : r.x + r.w - t);
  return (
    <g className="fp-stairs">
      <rect x={r.x} y={r.y} width={r.w} height={r.h} />
      {Array.from({ length: n }, (_, i) => {
        const p = at(landing + ((len - landing) * i) / n);
        return upright ? <line key={i} x1={r.x} y1={p} x2={r.x + r.w} y2={p} /> : <line key={i} x1={p} y1={r.y} x2={p} y2={r.y + r.h} />;
      })}
      {uturn &&
        (upright ? (
          <line x1={r.x + r.w / 2} y1={at(landing)} x2={r.x + r.w / 2} y2={at(len)} />
        ) : (
          <line x1={at(landing)} y1={r.y + r.h / 2} x2={at(len)} y2={r.y + r.h / 2} />
        ))}
    </g>
  );
}

function Door({ r, d }: { r: HouseRoom; d: HouseDoor }) {
  const g = doorGeometry(r, d);
  const gap = <line className="fp-gap" x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} />;
  if (d.kind === 'open') return gap;
  const lx = g.x1 + g.nx * d.w;
  const ly = g.y1 + g.ny * d.w;
  const sweep = (lx - g.x1) * (g.y2 - g.y1) - (ly - g.y1) * (g.x2 - g.x1) > 0 ? 1 : 0;
  return (
    <g>
      {gap}
      <line className="fp-leaf" x1={g.x1} y1={g.y1} x2={lx} y2={ly} />
      <path className="fp-swing" d={`M${lx} ${ly}A${d.w} ${d.w} 0 0 ${sweep} ${g.x2} ${g.y2}`} />
    </g>
  );
}

function RoomShape({ r }: { r: HouseRoom }) {
  if (r.type === 'spiral') return <Spiral r={r} />;
  if (r.type === 'stair' || r.type === 'droit') return <Steps r={r} />;
  if (r.type === 'tour') return <ellipse className="fp-room" cx={r.x + r.w / 2} cy={r.y + r.h / 2} rx={r.w / 2} ry={r.h / 2} />;
  return (
    <>
      <rect className={`fp-room fp-${r.type}`} x={r.x} y={r.y} width={r.w} height={r.h} />
      {r.type === 'vide' && <path className="fp-cross" d={`M${r.x} ${r.y}l${r.w} ${r.h}M${r.x + r.w} ${r.y}l${-r.w} ${r.h}`} />}
    </>
  );
}

/**
 * Les niveaux de la maison dessinés à l'échelle. `tile` pose du contenu HTML (visages, boutons) sur une pièce ;
 * dans une tuile, 1em vaut un mètre du plan, ce qui garde les textes proportionnés sur tous les écrans.
 */
export function FloorPlans({ placed, tile, className = '' }: { placed: PlacedHouse; tile: (r: HouseRoom, style: CSSProperties) => ReactNode; className?: string }) {
  const { w: W, h: H } = placed;
  return (
    <div className={`housemap real ${className}`} style={{ ['--ar' as string]: W / H, ['--m' as string]: `${100 / W}cqw` }}>
      <div className="fp-page">
      <svg className="floorplan" viewBox={`0 0 ${W} ${H}`} aria-hidden>
        {placed.floors.map((p) => (
          <g key={p.floor.lvl}>
            <text className="fp-name" transform={`translate(${p.x + GUTTER * 0.42} ${p.y + p.h / 2}) rotate(-90)`} textAnchor="middle" dominantBaseline="central">
              {p.floor.name}
            </text>
            <g transform={`translate(${p.dx} ${p.dy})`}>
              {[...p.floor.rooms].sort((a, b) => layer(a) - layer(b)).map((r) => <RoomShape key={r.id} r={r} />)}
              {p.floor.doors.map((d, i) => {
                const r = p.floor.rooms.find((x) => x.id === d.room);
                return r && <Door key={i} r={r} d={d} />;
              })}
            </g>
          </g>
        ))}
      </svg>
      {placed.floors.flatMap((p) =>
        p.floor.rooms.map((r) =>
          tile(r, {
            left: `${((r.x + p.dx) / W) * 100}%`,
            top: `${((r.y + p.dy) / H) * 100}%`,
            width: `${(r.w / W) * 100}%`,
            height: `${(r.h / H) * 100}%`,
          }),
        ),
      )}
      </div>
    </div>
  );
}
