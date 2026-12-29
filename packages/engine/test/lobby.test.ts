import { expect, it } from 'vitest';
import { placeWords } from '../src/index.js';

it('nomme le lieu de réunion sans faute d’article', () => {
  expect(placeWords().at).toBe('au salon');
  expect(placeWords('Bibliothèque')).toEqual({ at: 'à la bibliothèque', of: 'de la bibliothèque', the: 'la bibliothèque' });
  expect(placeWords('Salle à manger').at).toBe('à la salle à manger');
  expect(placeWords('Chez Mamie').at).toBe('au lieu de réunion (Chez Mamie)');
});
