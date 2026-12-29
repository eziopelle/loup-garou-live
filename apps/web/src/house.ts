import type { Room } from '@lg/engine';
import { useEffect, useState } from 'react';

// Le plan de la vraie maison : /maison.json, déposé dans apps/web/public/ et jamais dans le dépôt public.
// Mêmes champs que l'export de l'éditeur « Plan de la maison » : des rectangles en mètres, par niveau.
// Sans ce fichier, l'app garde sa carte schématique (voir housemap.tsx).

export type HouseRoomType = 'piece' | 'circ' | 'cave' | 'ext' | 'desc' | 'tour' | 'mur' | 'vide' | 'spiral' | 'stair' | 'droit';
type Side = 'N' | 'S' | 'E' | 'W';

export interface HouseRoom {
  id: string;
  name: string;
  type: HouseRoomType;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Escalier aller-retour : côté du palier. */
  land?: Side;
  /** Escalier droit : sens de la marche. */
  dir?: Side;
}
export interface HouseDoor {
  room: string;
  wall: Side;
  /** Position du centre le long du mur, de 0 à 1. */
  pos: number;
  w: number;
  kind?: string;
}
export interface HouseFloor {
  name: string;
  lvl: number;
  rooms: HouseRoom[];
  doors: HouseDoor[];
}
export interface House {
  floors: HouseFloor[];
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Vérifie et nettoie le fichier ; null s'il ne ressemble pas à un plan. */
export function parseHouse(raw: unknown): House | null {
  const floors = (raw as House | null)?.floors;
  if (!Array.isArray(floors)) return null;
  const seen = new Set<string>();
  const clean = floors
    .filter((f) => Array.isArray(f?.rooms))
    .map((f, i) => ({
      name: String(f.name ?? `Niveau ${i}`),
      lvl: num(f.lvl) ? f.lvl : i,
      rooms: f.rooms.filter((r) => {
        if (!r || typeof r.id !== 'string' || seen.has(r.id) || ![r.x, r.y, r.w, r.h].every(num) || r.w <= 0 || r.h <= 0) return false;
        seen.add(r.id);
        return true;
      }),
      doors: Array.isArray(f.doors) ? f.doors.filter((d) => d && num(d.pos) && num(d.w)) : [],
    }))
    .filter((f) => f.rooms.length > 0)
    .sort((a, b) => a.lvl - b.lvl);
  return clean.length ? { floors: clean } : null;
}

let pending: Promise<House | null> | null = null;
function loadHouse(): Promise<House | null> {
  pending ??= fetch('/maison.json')
    .then(async (r) => {
      // Fichier absent : le serveur renvoie la page de l'app, qui n'est pas du JSON.
      if (!r.ok || !r.headers.get('content-type')?.includes('json')) return null;
      return parseHouse(await r.json());
    })
    .catch(() => {
      pending = null; // réseau coupé : on réessaiera au prochain affichage
      return null;
    });
  return pending;
}

/** undefined pendant le chargement, null s'il n'y a pas de plan. */
export function useHouse(): House | null | undefined {
  const [house, setHouse] = useState<House | null | undefined>(undefined);
  useEffect(() => {
    let on = true;
    void loadHouse().then((h) => on && setHouse(h));
    return () => {
      on = false;
    };
  }, []);
  return house;
}

/** Au moins une pièce de la partie vient du plan. */
export const usesHouse = (house: House | null | undefined, rooms: Room[]): house is House =>
  !!house && house.floors.some((f) => f.rooms.some((h) => rooms.some((r) => r.id === h.id)));

// ─────────────────────────── Choix des chambres ───────────────────────────

export const isPickable = (r: HouseRoom) => (r.type === 'piece' || r.type === 'cave') && r.name.trim() !== '';

/** Pièces dans l'ordre où l'on fait le tour de la maison : niveau par niveau, le fond de gauche à droite puis l'avant de droite à gauche. */
export function tourOrder(house: House): HouseRoom[] {
  return house.floors.flatMap((f) => {
    const rooms = f.rooms.filter(isPickable);
    const mid = (Math.min(...rooms.map((r) => r.y)) + Math.max(...rooms.map((r) => r.y + r.h))) / 2;
    const cx = (r: HouseRoom) => r.x + r.w / 2;
    const back = rooms.filter((r) => r.y + r.h / 2 <= mid).sort((a, b) => cx(a) - cx(b));
    const front = rooms.filter((r) => r.y + r.h / 2 > mid).sort((a, b) => cx(b) - cx(a));
    return [...back, ...front];
  });
}

/** Lieu de réunion par défaut (vote, loups, Sorcière, morts) : la bibliothèque, sinon le salon. */
export const defaultLobby = (house: House): HouseRoom | undefined => {
  const all = tourOrder(house);
  return all.find((r) => /^biblioth/i.test(r.name)) ?? all.find((r) => /^salon/i.test(r.name)) ?? all.find((r) => r.type === 'piece');
};

/** Plus le rang est petit, plus la pièce fait une bonne chambre de jeu ; null = jamais proposée d'office. */
function rank(r: HouseRoom): number | null {
  if (/\bwc\b|toilet|placard|condamn/i.test(r.name)) return null;
  if (/^chambre/i.test(r.name)) return 0;
  if (r.type === 'cave') return 4;
  if (/salle de bain|cuisine/i.test(r.name)) return 3;
  if (/entrée|antichambre/i.test(r.name)) return 2; // lieux de passage
  return 1;
}

/** Les `n` meilleures pièces pour jouer : les chambres d'abord, puis les autres pièces, les caves en dernier. */
export function suggestRooms(house: House, n: number, lobbyId: string | undefined): string[] {
  return tourOrder(house)
    .map((r) => ({ id: r.id, k: rank(r) }))
    .filter((x): x is { id: string; k: number } => x.k !== null && x.id !== lobbyId)
    .sort((a, b) => a.k - b.k)
    .slice(0, n)
    .map((x) => x.id);
}

/** Change le lieu de réunion. S'il servait de chambre, l'ancien lieu prend sa place : le compte de chambres ne bouge pas. */
export function moveLobby(house: House, lobbyId: string, current: Room[]): Room[] {
  const old = current.find((r) => r.isLobby)?.id;
  const picked = current.filter((r) => !r.isLobby).map((r) => r.id);
  return gameRooms(house, picked.flatMap((id) => (id !== lobbyId ? [id] : old ? [old] : [])), lobbyId, current);
}

/**
 * Pièces de la partie pour cette sélection. Les numéros suivent le tour de la maison, pour que deux numéros
 * qui se suivent soient proches (Montreur d'ours, Renard). Les noms retouchés et les pièces hors plan restent.
 */
export function gameRooms(house: House, picked: Iterable<string>, lobbyId: string | undefined, current: Room[]): Room[] {
  const want = new Set(picked);
  const order = tourOrder(house);
  const onPlan = new Set(order.map((r) => r.id));
  const extra = current.filter((r) => !onPlan.has(r.id));
  const kept = new Map(current.map((r) => [r.id, r.name]));
  const names = new Set(extra.map((r) => r.name));
  const nameOf = (r: HouseRoom) => {
    const base = kept.get(r.id) ?? r.name.trim();
    let name = base;
    for (let k = 2; names.has(name); k++) name = `${base} ${k}`;
    names.add(name);
    return name;
  };
  const lobby = order.find((r) => r.id === lobbyId);
  const out: Room[] = lobby ? [{ id: lobby.id, name: nameOf(lobby), number: 0, isLobby: true }] : [];
  let number = 0;
  for (const r of order) if (want.has(r.id) && r.id !== lobby?.id) out.push({ id: r.id, name: nameOf(r), number: ++number, isLobby: false });
  for (const r of extra) out.push(r.id === lobbyId ? { ...r, isLobby: true, number: 0 } : { ...r, isLobby: false, number: ++number });
  return out;
}

// ─────────────────────────── Mise en page ───────────────────────────

export interface PlacedFloor {
  floor: HouseFloor;
  /** Décalage à ajouter aux coordonnées des pièces (mètres). */
  dx: number;
  dy: number;
  /** Cadre du niveau dans la page, bandeau du nom compris. */
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface PlacedHouse {
  w: number;
  h: number;
  floors: PlacedFloor[];
}

/** Largeur du bandeau qui porte le nom du niveau, à gauche. */
export const GUTTER = 1.7;
const GAP = 1.1;
const PAD = 0.7;

/**
 * Range les niveaux (le plus haut en haut, comme une maison en coupe) en lignes, pour que les pièces soient
 * les plus grandes possible dans un cadre de proportions `aspect`.
 */
export function placeFloors(floors: HouseFloor[], aspect: number): PlacedHouse {
  const items = [...floors]
    .sort((a, b) => b.lvl - a.lvl)
    .map((floor) => {
      const x0 = Math.min(...floor.rooms.map((r) => r.x));
      const y0 = Math.min(...floor.rooms.map((r) => r.y));
      const x1 = Math.max(...floor.rooms.map((r) => r.x + r.w));
      const y1 = Math.max(...floor.rooms.map((r) => r.y + r.h));
      // Un niveau peu profond garde assez de hauteur pour que son nom tienne dans le bandeau.
      return { floor, x0, y0, w: x1 - x0 + GUTTER, h: Math.max(y1 - y0, floor.name.length * 0.62) };
    });
  type Item = (typeof items)[number];
  let best: { rows: Item[][]; w: number; h: number; size: number } | null = null;
  // Peu de niveaux : on essaie toutes les façons de couper la liste en lignes.
  for (let cut = 0; cut < 1 << Math.max(0, items.length - 1); cut++) {
    const rows: Item[][] = [[]];
    items.forEach((it, i) => {
      if (i > 0 && cut & (1 << (i - 1))) rows.push([]);
      rows.at(-1)!.push(it);
    });
    const w = Math.max(...rows.map((r) => r.reduce((a, it) => a + it.w, (r.length - 1) * GAP))) + 2 * PAD;
    const h = rows.reduce((a, r) => a + Math.max(...r.map((it) => it.h)), (rows.length - 1) * GAP) + 2 * PAD;
    const size = Math.max(w, h * aspect);
    if (!best || size < best.size - 1e-6) best = { rows, w, h, size };
  }
  const { rows, w, h } = best!;
  const out: PlacedFloor[] = [];
  let y = PAD;
  for (const row of rows) {
    let x = (w - row.reduce((a, it) => a + it.w, (row.length - 1) * GAP)) / 2;
    const rowH = Math.max(...row.map((it) => it.h));
    for (const it of row) {
      const top = y + (rowH - it.h) / 2;
      out.push({ floor: it.floor, dx: x + GUTTER - it.x0, dy: top - it.y0, x, y: top, w: it.w, h: it.h });
      x += it.w + GAP;
    }
    y += rowH + GAP;
  }
  return { w, h, floors: out };
}

/** Pièces de la partie absentes du plan : un petit niveau à part, pour qu'aucun joueur ne disparaisse de la carte. */
export function offPlanFloor(house: House, rooms: Room[]): HouseFloor | null {
  const known = new Set(house.floors.flatMap((f) => f.rooms.map((r) => r.id)));
  const off = rooms.filter((r) => !known.has(r.id));
  if (!off.length) return null;
  const perRow = 7;
  return {
    name: 'Hors plan',
    lvl: Math.min(...house.floors.map((f) => f.lvl)) - 1,
    doors: [],
    rooms: off.map((r, i) => ({ id: r.id, name: r.name, type: 'piece', x: (i % perRow) * 4.7, y: Math.floor(i / perRow) * 4.7, w: 4.5, h: 4.5 })),
  };
}

/** Taille du nom d'une pièce (en mètres) pour que son mot le plus long tienne, et nombre de lignes qu'il prendra. */
export function nameFit(name: string, w: number, max: number): { size: number; lines: number } {
  const longest = Math.max(1, ...name.split(/\s+/).map((x) => x.length));
  const size = Math.min(max, (w - 0.2) / (longest * 0.66));
  return { size, lines: name.length * size * 0.62 > w - 0.2 ? 2 : 1 };
}

/** Extrémités d'une porte et direction vers l'intérieur de sa pièce. */
export function doorGeometry(r: HouseRoom, d: HouseDoor) {
  const flat = d.wall === 'N' || d.wall === 'S';
  const c = d.pos * (flat ? r.w : r.h);
  const [a, b] = [c - d.w / 2, c + d.w / 2];
  if (d.wall === 'N') return { x1: r.x + a, y1: r.y, x2: r.x + b, y2: r.y, nx: 0, ny: 1 };
  if (d.wall === 'S') return { x1: r.x + a, y1: r.y + r.h, x2: r.x + b, y2: r.y + r.h, nx: 0, ny: -1 };
  if (d.wall === 'W') return { x1: r.x, y1: r.y + a, x2: r.x, y2: r.y + b, nx: 1, ny: 0 };
  return { x1: r.x + r.w, y1: r.y + a, x2: r.x + r.w, y2: r.y + b, nx: -1, ny: 0 };
}
