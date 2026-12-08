import { describe, expect, it } from 'vitest';
import { MemoryAccounts, Village, cleanName } from '../src/village.js';

const PHOTO = 'data:image/jpeg;base64,' + Buffer.from('img').toString('base64');
let n = 0;
const make = () => new Village(new MemoryAccounts(), () => `a${++n}`, () => 1);

describe('registre du village', () => {
  it('nettoie un prénom tiré d’un nom de fichier', () => {
    expect(cleanName('marie-claire_dupont.JPG')).toBe('Marie-Claire Dupont');
    expect(cleanName('  léa.png')).toBe('Léa');
  });
  it('un joueur crée son compte ; un prénom pris est refusé, même sans accent ni majuscule', () => {
    const v = make();
    expect(v.create({ name: 'Inès', photo: PHOTO }, false).status).toBe(201);
    expect(v.create({ name: 'ines' }, false).status).toBe(409);
    expect(v.list('/p')).toEqual([{ id: expect.any(String), name: 'Inès', photoUrl: expect.stringMatching(/^\/p\/.+\/photo$/) }]);
  });
  it('le MJ importe en masse : même prénom = photo remplacée, pas de doublon', () => {
    const v = make();
    v.create({ name: 'Tom' }, true);
    expect(v.create({ name: 'tom', photo: PHOTO }, true).status).toBe(200);
    const list = v.list('/p');
    expect(list).toHaveLength(1);
    expect(v.photo(list[0]!.id)).toBe(PHOTO);
  });
  it('refuse une photo invalide ; seul le MJ supprime', () => {
    const v = make();
    expect(v.create({ name: 'Zoé', photo: 'https://x/y.jpg' }, false).status).toBe(400);
    v.create({ name: 'Zoé' }, false);
    const id = v.list('/p')[0]!.id;
    expect(v.remove(id, false).status).toBe(403);
    expect(v.remove(id, true).status).toBe(200);
    expect(v.list('/p')).toHaveLength(0);
  });
});
