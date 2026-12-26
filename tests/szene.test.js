import { expect, it } from 'vitest';
import { stimmungUm } from '../src/bild/szene.js';
import { stimmungen } from '../src/bild/landschaft.js';

it('ist am Tag hell und am Abend dunkel', () => {
  expect(stimmungUm(12)).toBe('tag');
  expect(stimmungUm(7)).toBe('tag');
  expect(stimmungUm(18)).toBe('nacht');
  expect(stimmungUm(3)).toBe('nacht');
});

it('beide Stimmungen haben dieselben Bausteine', () => {
  expect(Object.keys(stimmungen.nacht)).toEqual(Object.keys(stimmungen.tag));
});
