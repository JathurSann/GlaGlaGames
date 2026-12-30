import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import mots from './mots.json';
import { aGagne, carteVue, choisirPaire, clePaire, conseil, debattre, depouiller, deviner, distribuer, enJeu, faireSortir, issue, maxUndercovers, motTrouve, regler, voter, voterEnSecret, type Paire, type Partie, type Reglages } from './regles';

const R: Reglages = { mots: 'soft', undercovers: 1, white: true, minutes: 3, compte: 'points' };
const gens = (n: number) => Array.from({ length: n }, (_, i) => ({ prenom: `J${i}`, emoji: '🐸' }));

test('nombre d’infiltrés permis', () => {
  expect([3, 4, 5, 6, 12].map((n) => maxUndercovers(n, false))).toEqual([1, 2, 2, 3, 6]);
  expect([4, 5, 6, 12].map((n) => maxUndercovers(n, true))).toEqual([1, 1, 2, 5]);
  expect(regler({ ...R, undercovers: 9, minutes: 50 }, 3)).toMatchObject({ undercovers: 1, white: false, minutes: 10 });
  for (let n = 3; n <= 12; n++) expect(regler({ ...R, ...conseil(n) }, n)).toMatchObject(conseil(n));
});
test('le mot deviné par Mr. White', () => {
  const ok = (e: string, m = 'Pétanque', a = 'Bowling') => motTrouve(e, m, a);
  expect(['petanque', 'La PÉTANQUE ', 'petanqe', 'petnaque', 'pétanques'].every((e) => ok(e))).toBe(true);
  expect(['petank', 'bowling', '', 'tan'].some((e) => ok(e))).toBe(false);
  expect(ok('coeur', 'Cœur')).toBe(true);
  expect(ok('rix', 'Riz')).toBe(false);
  expect(ok('seigneur des anneaux', 'Le Seigneur des anneaux')).toBe(true);
  expect(ok('l’avion', 'Avion')).toBe(true);
  expect(ok('poire', 'Foire', 'Poire')).toBe(false);
});
test('vote', () => {
  expect(depouiller([1, 1, 2])).toBe(1);
  expect(depouiller([1, 1, 2, 2])).toBeNull();
  expect(depouiller([])).toBeNull();
});
test('fin de partie', () => {
  const j = (s: string) => [...s].map((c) => ({ role: ({ c: 'civil', u: 'under', w: 'white' } as const)[c.toLowerCase() as 'c'], sorti: c === c.toUpperCase() }));
  expect(issue(j('ccccuw'))).toBeNull();
  expect(issue(j('ccccUW'))).toBe('civils');
  expect(issue(j('cCCCuW'))).toBe('infiltres');
  expect(issue(j('ccu'))).toBeNull();
});
test('les mots ne reviennent pas tant qu’il en reste', () => {
  const paires: Paire[] = [['a', 'b'], ['c', 'd'], ['e', 'f']];
  const vues: Record<string, number> = {};
  for (let t = 1; t <= 3; t++) { const p = choisirPaire(paires, vues); expect(vues[clePaire(p)]).toBeUndefined(); vues[clePaire(p)] = t; }
  const ancienne = Object.entries(vues).find(([, t]) => t === 1)![0];
  expect(clePaire(choisirPaire(paires, vues))).toBe(ancienne);
});
test('2 000 parties de 3 à 12 joueurs vont au bout', () => {
  for (let k = 0; k < 2000; k++) {
    const n = 3 + (k % 10);
    let p: Partie = distribuer(gens(n), { ...R, undercovers: 1 + (k % 6), white: k % 3 > 0 }, ['Pétanque', 'Bowling']);
    const infiltres = p.joueurs.filter((j) => j.role !== 'civil').length;
    expect(infiltres).toBe(p.reglages.undercovers + (p.reglages.white ? 1 : 0));
    expect(infiltres).toBeLessThanOrEqual(n - infiltres);
    while (p.phase === 'cartes') p = carteVue(p);
    let tours = 0;
    while (p.phase !== 'fin') {
      expect(++tours).toBeLessThan(5000);
      if (p.phase === 'commence' || (p.phase === 'sortie' && !p.gagnant)) p = voterEnSecret(debattre(p, 0));
      else if (p.phase === 'secret') { const moi = enJeu(p)[p.tour]; const c = enJeu(p).filter((i) => i !== moi); p = voter(p, c[Math.floor(Math.random() * c.length)]); }
      else if (p.phase === 'urne') p = faireSortir(p, depouiller(p.voix));
      else if (p.phase === 'devine') p = deviner(p, Math.random() < 0.2 ? p.mots[0] : 'zzz');
      else if (p.phase === 'sortie') p = { ...p, phase: 'fin' };
    }
    expect(p.joueurs.some((j) => aGagne(j.role, p.gagnant!))).toBe(true);
  }
});
test('la base et l’app ont la même liste de mots', () => {
  const dossier = new URL('../../../supabase/migrations/', import.meta.url);
  const sql = readdirSync(dossier).filter((f) => f.endsWith('_mots.sql')).sort().map((f) => readFileSync(new URL(f, dossier), 'utf8')).join('');
  const toutes = [...mots.soft, ...mots.hard];
  expect(new Set(toutes.map((p) => clePaire(p as Paire))).size).toBe(toutes.length);
  for (const [a, b] of toutes) expect(sql).toContain(`'${a.replaceAll('\'', '\'\'')}', '${b.replaceAll('\'', '\'\'')}'`);
  expect(sql.match(/^ {2}\('/gm)?.length).toBe(toutes.length);
});
