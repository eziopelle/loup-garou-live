import { describe, expect, it } from 'vitest';
import { defaultLobby, gameRooms, moveLobby, offPlanFloor, parseHouse, placeFloors, suggestRooms, tourOrder, usesHouse, type House } from '../src/house';

// Une maison inventée : le vrai plan n'est jamais dans le dépôt.
const room = (id: string, name: string, x: number, y: number, type = 'piece') => ({ id, name, type, x, y, w: 4, h: 4 });
const RAW = {
  floors: [
    { name: 'Étage', lvl: 1, doors: [], rooms: [room('bleue', 'Chambre bleue', 0, 0), room('verte', 'Chambre verte', 4, 0), room('sdb', 'Salle de bain', 0, 5), room('sdb2', 'Salle de bain', 4, 5), room('wc', 'WC', 8, 5)] },
    { name: 'Rez-de-chaussée', lvl: 0, doors: [{ room: 'salon', wall: 'E', pos: 0.5, w: 0.9 }], rooms: [room('salon', 'Salon', 0, 0), room('cuisine', 'Cuisine', 4, 0), room('bureau', 'Bureau', 0, 5), room('hall', 'Couloir', 4, 5, 'circ')] },
    { name: 'Cave', lvl: -1, doors: [], rooms: [room('cave', 'Cave', 0, 0, 'cave')] },
  ],
};
const house = parseHouse(RAW) as House;

describe('lecture du plan', () => {
  it('range les niveaux de bas en haut', () => expect(house.floors.map((f) => f.lvl)).toEqual([-1, 0, 1]));
  it('refuse ce qui n’est pas un plan, et ignore les pièces invalides ou en double', () => {
    for (const bad of [null, {}, { floors: [] }, { floors: [{ rooms: [] }] }, 'x']) expect(parseHouse(bad)).toBeNull();
    const h = parseHouse({ floors: [{ rooms: [room('a', 'A', 0, 0), room('a', 'A bis', 4, 0), { ...room('b', 'B', 0, 0), w: 0 }] }] });
    expect(h!.floors[0]!.rooms.map((r) => r.id)).toEqual(['a']);
  });
});

describe('choix des chambres', () => {
  it('fait le tour de la maison, sans les couloirs', () =>
    expect(tourOrder(house).map((r) => r.id)).toEqual(['cave', 'salon', 'cuisine', 'bureau', 'bleue', 'verte', 'wc', 'sdb2', 'sdb']));
  it('propose les chambres d’abord, la cave en dernier, jamais le salon ni les WC', () => {
    expect(defaultLobby(house)?.id).toBe('salon');
    expect(suggestRooms(house, 3, 'salon')).toEqual(['bleue', 'verte', 'bureau']);
    const all = suggestRooms(house, 20, 'salon');
    expect(all.at(-1)).toBe('cave');
    expect(all).not.toContain('salon');
    expect(all).not.toContain('wc');
  });
  it('numérote dans l’ordre du tour, avec un seul salon et des noms distincts', () => {
    const rooms = gameRooms(house, ['sdb', 'sdb2', 'bleue', 'bureau'], 'salon', []);
    expect(rooms.map((r) => [r.number, r.name, r.isLobby])).toEqual([
      [0, 'Salon', true],
      [1, 'Bureau', false],
      [2, 'Chambre bleue', false],
      [3, 'Salle de bain', false],
      [4, 'Salle de bain 2', false],
    ]);
  });
  it('garde les noms retouchés et les pièces hors plan', () => {
    const before = [...gameRooms(house, ['bleue'], 'salon', []).map((r) => (r.id === 'bleue' ? { ...r, name: 'La mer' } : r)), { id: 'tente', name: 'Tente', number: 9, isLobby: false }];
    const after = gameRooms(house, ['bleue', 'verte'], 'salon', before);
    expect(after.map((r) => r.name)).toEqual(['Salon', 'La mer', 'Chambre verte', 'Tente']);
    expect(new Set(after.map((r) => r.number)).size).toBe(4);
    expect(offPlanFloor(house, after)!.rooms.map((r) => r.id)).toEqual(['tente']);
  });
  it('se réunit à la bibliothèque par défaut, sinon au salon', () => {
    const h = parseHouse({ floors: [{ rooms: [room('s', 'Salon', 0, 0), room('b', 'Bibliothèque', 4, 0)] }] })!;
    expect(defaultLobby(h)?.id).toBe('b');
  });
  it('change de lieu de réunion sans perdre de chambre', () => {
    const before = [...gameRooms(house, ['bleue', 'bureau'], 'salon', []), { id: 'tente', name: 'Tente', number: 9, isLobby: false }];
    const ids = (rooms: { id: string; isLobby: boolean }[]) => [rooms.filter((r) => r.isLobby).map((r) => r.id), rooms.filter((r) => !r.isLobby).map((r) => r.id)];
    expect(ids(moveLobby(house, 'bureau', before))).toEqual([['bureau'], ['salon', 'bleue', 'tente']]);
    expect(ids(moveLobby(house, 'cuisine', before))).toEqual([['cuisine'], ['bureau', 'bleue', 'tente']]);
    const outside = moveLobby(house, 'tente', before);
    expect(ids(outside)).toEqual([['tente'], ['salon', 'bureau', 'bleue']]);
    expect(ids(moveLobby(house, 'salon', outside))).toEqual([['salon'], ['bureau', 'bleue', 'tente']]);
  });
  it('sait si la partie se joue sur le plan', () => {
    expect(usesHouse(house, gameRooms(house, ['bleue'], 'salon', []))).toBe(true);
    expect(usesHouse(house, [{ id: 'ch1', name: 'Chambre 1', number: 1, isLobby: false }])).toBe(false);
    expect(usesHouse(null, [])).toBe(false);
  });
});

describe('mise en page', () => {
  it.each([16 / 9, 0.85, 3])('garde tous les niveaux dans le cadre, sans chevauchement (%s)', (aspect) => {
    const p = placeFloors(house.floors, aspect);
    p.floors.forEach((f, i) => {
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.x + f.w).toBeLessThanOrEqual(p.w + 1e-6);
      expect(f.y + f.h).toBeLessThanOrEqual(p.h + 1e-6);
      for (const g of p.floors.slice(i + 1)) expect(f.x + f.w <= g.x || g.x + g.w <= f.x || f.y + f.h <= g.y || g.y + g.h <= f.y).toBe(true);
    });
  });
});
