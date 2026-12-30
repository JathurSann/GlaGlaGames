import { expect, test } from 'vitest';
import { codeDuQr, jour, nettoyerCode, niveau, nombre, rang } from './regles';

test('niveaux', () => {
  expect(niveau(0)).toMatchObject({ niveau: 1, reste: 100 });
  expect(niveau(100).niveau).toBe(2);
  expect(niveau(1240)).toMatchObject({ niveau: 5, reste: 260, part: 0.48 });
  expect(niveau(9999)).toMatchObject({ niveau: 6, part: 1, haut: undefined });
});
test('nombres', () => {
  expect(nombre(1240)).toBe('1\u202f240');
  expect(rang(1)).toBe('1er');
  expect(rang(2)).toBe('2e');
});
test('codes de salon', () => {
  expect(nettoyerCode(' k7-pm0')).toBe('K7PM');
  expect(codeDuQr('https://jathursann.github.io/GlaGlaGames/#/r/K7PM')).toBe('K7PM');
  expect(codeDuQr('k7pm')).toBe('K7PM');
  expect(codeDuQr('https://exemple.fr/K7PM')).toBeNull();
  expect(codeDuQr('K7P0')).toBeNull();
});
test('jours', () => {
  const m = new Date(2026, 11, 30, 14);
  expect(jour(new Date(2026, 11, 29, 23), m)).toBe('Hier soir');
  expect(jour(new Date(2026, 11, 30, 1), m)).toBe('Hier soir');
  expect(jour(new Date(2026, 11, 19, 22), m)).toBe('Samedi 19 décembre');
});
