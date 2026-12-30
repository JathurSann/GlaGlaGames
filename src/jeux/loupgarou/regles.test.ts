import { expect, test } from 'vitest';
import { aGagne, apres, auMilieu, boucDe, carteVue, conseil, designer, distribuer, elire, enJeu, issue, maxLoups, oblige, payer, regler, votants, suivant, tirer, villageois, voler, voter, type Partie, type Reglages, type Role } from './regles';

const R: Reglages = { ...conseil(5), loups: 2, voyante: true, sorciere: true, chasseur: true, cupidon: true, fille: false, voleur: false, maire: false, narrateur: null, minutes: 4, compte: 'points' };
const gens = (n: number) => Array.from({ length: n }, (_, i) => ({ prenom: `J${i}`, emoji: '🐸' }));
/** Une partie dont on choisit les rôles : l, v(illage), o (voyante), s, c(hasseur), a (Cupidon). */
const partie = (roles: string): Partie => {
  const r = { l: 'loup', v: 'village', o: 'voyante', s: 'sorciere', c: 'chasseur', a: 'cupidon', f: 'fille', x: 'voleur' } as Record<string, Role>;
  let p = distribuer(gens(roles.length), R);
  p = { ...p, joueurs: p.joueurs.map((j, i) => ({ ...j, role: r[roles[i]] })) };
  while (p.phase === 'cartes') p = carteVue(p);
  return p;
};
/** Joue une nuit entière avec ces choix. */
const nuit = (p: Partie, victime: string, o: { amour?: string[]; sauver?: boolean; poison?: string } = {}) => {
  while (p.phase === 'nuit') {
    p = suivant(p, p.moment === 'cupidon' ? { amour: o.amour ?? null } : p.moment === 'loups' ? { victime } : p.moment === 'sorciere' ? { ...(o.sauver && { victime: null, vie: false }), ...(o.poison && { poison: o.poison, mort: false }) } : {});
  }
  return p;
};

test('réglages selon le nombre de joueurs', () => {
  expect([5, 6, 8, 9, 12].map(maxLoups)).toEqual([1, 2, 2, 3, 4]);
  for (let n = 5; n <= 18; n++) expect(regler({ ...R, ...conseil(n) }, n)).toMatchObject(conseil(n));
  expect(regler({ ...R, loups: 9, minutes: 60 }, 7)).toMatchObject({ loups: 2, minutes: 10 });
});
test('qui gagne', () => {
  const j = (s: string) => [...s].map((c, i) => ({ id: String(i), role: (c.toLowerCase() === 'l' ? 'loup' : 'village') as Role, sorti: c !== c.toLowerCase() }));
  expect(issue(j('lvvv'), null)).toBeNull();
  expect(issue(j('Lvvv'), null)).toBe('village');
  expect(issue(j('lvVV'), null)).toBe('loups');
  expect(issue(j('LVVV'), null)).toBe('personne');
  // Couple mixte : ils ne gagnent qu'à deux, et empêchent les loups de gagner avant.
  expect(issue(j('lvVV'), ['0', '1'])).toBe('amoureux');
  expect(issue(j('llvv'), ['0', '2'])).toBeNull();
  expect(issue(j('llvV'), ['0', '1'])).toBe('loups');
  expect(aGagne({ id: '0', role: 'loup' }, 'loups', ['0', '1'])).toBe(true);
  expect(aGagne({ id: '0', role: 'loup' }, 'village', ['0', '1'])).toBe(false);
  expect(aGagne({ id: '3', role: 'cupidon' }, 'amoureux', ['0', '1'])).toBe(false);
});
const appels = (p: Partie, o: Partial<Partie> = {}) => { const m: string[] = []; while (p.phase === 'nuit') { m.push(p.moment); p = p.moment === 'voleur' ? voler(p, null) : suivant(p, p.moment === 'voyante' && !auMilieu(p, 'voyante') ? { vue: '0' } : p.moment === 'loups' ? { victime: null, ...o } : p.moment === 'carte' ? { vue: null } : {}); } return m; };
test('la nuit appelle les rôles encore en jeu', () => {
  let p = partie('llvosca');
  expect(appels(p)).toEqual(['fermer', 'cupidon', 'amoureux', 'voyante', 'carte', 'loups', 'sorciere', 'lever']);
  p = voter(apres(nuit(p, '3', { amour: ['0', '1'] }), 0), null);
  expect(p.tour).toBe(2);
  expect(appels(p)).toEqual(['fermer', 'loups', 'sorciere', 'lever']);
});
test('pas plus de pouvoirs que de cartes', () => {
  const tout = { ...R, fille: true };
  expect(regler({ ...tout, loups: 1 }, 5)).toMatchObject({ cupidon: true, fille: false });
  expect(regler({ ...tout, loups: 1, voleur: true }, 5)).toMatchObject({ cupidon: true, fille: true });
  for (let n = 5; n <= 18; n++) for (const voleur of [true, false]) for (let loups = 1; loups < 7; loups++) expect(villageois(regler({ ...tout, voleur, loups }, n), n)).toBeGreaterThanOrEqual(0);
});
test('le narrateur ne joue pas', () => {
  const p = distribuer(gens(7), { ...R, narrateur: 'J2' });
  expect(p.narrateur?.prenom).toBe('J2');
  expect(p.joueurs.map((j) => j.prenom)).toEqual(['J0', 'J1', 'J3', 'J4', 'J5', 'J6']);
});
test('le voleur', () => {
  const avec = (p: Partie) => ({ ...p, reglages: { ...p.reglages, voleur: true } });
  const p = { ...avec(partie('lxvvvv')), milieu: ['voyante', 'cupidon'] as Role[] };
  const v = suivant(p);
  expect(v.moment).toBe('voleur');
  expect(voler(v, 0)).toMatchObject({ milieu: ['voleur', 'cupidon'], moment: 'cupidon' });
  expect(voler(v, 0).joueurs[1].role).toBe('voyante');
  expect(voler(v, null).joueurs[1].role).toBe('village');
  // Les rôles restés au milieu sont appelés quand même, sans carte à montrer.
  expect(appels(p)).toEqual(['fermer', 'voleur', 'cupidon', 'amoureux', 'voyante', 'loups', 'lever']);
  // Sans loup en jeu, il doit le devenir.
  const o = { ...avec(partie('vxvvvv')), milieu: ['village', 'loup'] as Role[] };
  expect(oblige(o)).toBe(true);
  expect(voler(suivant(o), null).joueurs[1].role).toBe('loup');
  for (let k = 0; k < 200; k++) {
    const d = distribuer(gens(6), { ...R, loups: 1, voleur: true, fille: true });
    expect(d.milieu.length).toBe(2);
    expect(d.joueurs.filter((j) => j.role === 'voleur').length).toBe(1);
  }
});
test('le maire', () => {
  let p = partie('lvvvvc');
  p = { ...p, reglages: { ...p.reglages, maire: true } };
  p = apres(nuit(p, '1'), 0);
  expect(p.phase).toBe('election');
  p = elire(p, '5', 0);
  expect(p).toMatchObject({ phase: 'mairie', maire: '5' });
  p = apres(p, 0);
  expect(p.phase).toBe('debat');
  // Le maire est chasseur : il tire, puis il choisit la suite, puis la nuit tombe.
  p = apres(voter(p, '5'), 0);
  expect(p.phase).toBe('chasse');
  p = apres(tirer(p, '2'), 0);
  expect(p.phase).toBe('succession');
  p = elire(p, '3', 0);
  expect(p).toMatchObject({ phase: 'nuit', tour: 2, maire: '3' });
  expect(apres(nuit(p, '4'), 0).gagnant ?? 'suite').toBe('loups');
});
test('les potions', () => {
  expect(nuit(partie('lvvvs'), '1', { sauver: true })).toMatchObject({ phase: 'matin', sortis: [], vie: false, mort: true });
  expect(nuit(partie('lvvvvs'), '1', { poison: '2' })).toMatchObject({ sortis: ['1', '2'], mort: false });
  expect(nuit(partie('lvvvs'), '1', { poison: '0' })).toMatchObject({ sortis: ['1', '0'], gagnant: 'village' });
});
test('les amoureux sortent ensemble', () => {
  expect(nuit(partie('lvvvva'), '1', { amour: ['1', '2'] }).sortis).toEqual(['1', '2']);
  expect(voter(nuit(partie('lvvvva'), '3', { amour: ['0', '1'] }), '1')).toMatchObject({ sortis: ['1', '0'], gagnant: 'village' });
});
test('le chasseur tire avant qu’on compte les camps', () => {
  let p = nuit(partie('lvvc'), '3');
  expect(p).toMatchObject({ tireur: '3', gagnant: null });
  p = voter(apres(tirer(apres(p, 0), '1'), 0), '2');
  expect(p.gagnant).toBe('loups');
  // La nuit : 1 loup, 1 villageois et le chasseur dévoré. Il emporte le loup, le village gagne.
  p = nuit(partie('lvc'), '2');
  expect(p).toMatchObject({ tireur: '2', gagnant: null });
  expect(tirer(apres(p, 0), '0')).toMatchObject({ gagnant: 'village', phase: 'tir' });
});
test('après une sortie, le débat le matin et la nuit après le vote', () => {
  let p = apres(nuit(partie('llvvvvvv'), '2'), 1000);
  expect(p).toMatchObject({ phase: 'debat', finLe: 241_000 });
  p = apres(voter(p, '3'), 0);
  expect(p).toMatchObject({ phase: 'nuit', tour: 2, moment: 'fermer' });
});
test('3 000 parties de 5 à 18 joueurs vont au bout', () => {
  const vus = new Set<string>();
  const au = <T,>(t: T[]) => t[Math.floor(Math.random() * t.length)];
  for (let k = 0; k < 3000; k++) {
    const n = 5 + (k % 14);
    let p = distribuer(gens(n), { ...R, loups: 1 + (k % 4), chasseur: k % 3 > 0, cupidon: k % 5 > 0, fille: k % 2 > 0, voleur: k % 3 === 0, maire: k % 4 > 1 });
    expect([...p.joueurs.map((j) => j.role), ...p.milieu].filter((r) => r === 'loup').length).toBe(p.reglages.loups);
    let pas = 0;
    while (p.phase !== 'fin') {
      expect(++pas).toBeLessThan(500);
      const la = enJeu(p).map((j) => j.id);
      if (p.phase === 'cartes') p = carteVue(p);
      else if (p.phase === 'nuit') {
        p = p.moment === 'voleur' ? voler(p, oblige(p) ? (p.milieu.indexOf('loup') as 0 | 1) : au<0 | 1 | null>([null, 0, 1])) : p.moment === 'cupidon' ? suivant(p, { amour: [...la].sort(() => Math.random() - 0.5).slice(0, 2) })
          : p.moment === 'loups' ? suivant(p, { victime: au(enJeu(p).filter((j) => j.role !== 'loup')).id })
          : p.moment === 'sorciere' ? suivant(p, { ...(p.vie && Math.random() < 0.3 && { vie: false, victime: null }), ...(p.mort && Math.random() < 0.3 && { mort: false, poison: au(la) }) })
          : suivant(p);
      } else if (p.phase === 'debat') p = voter(p, Math.random() < 0.1 ? null : au(la));
      else if (p.phase === 'election' || p.phase === 'succession') p = elire(p, au(la), 0);
      else if (p.phase === 'chasse') p = tirer(p, au(la));
      else p = apres(p, 0);
    }
    expect(p.gagnant).toBe(issue(p.joueurs, p.amour));
    vus.add(p.gagnant!);
  }
  expect(vus.size).toBe(4);
});

/** Une partie avec les nouveaux rôles, écrits en entier. */
const avec = (...roles: Role[]): Partie => {
  let p = distribuer(gens(roles.length), { ...R, ...Object.fromEntries((['voyante', 'sorciere', 'chasseur', 'cupidon'] as Role[]).map((r) => [r, false])), ...Object.fromEntries(roles.filter((r) => r !== 'loup' && r !== 'village').map((r) => [r, true])) });
  p = { ...p, joueurs: p.joueurs.map((j, i) => ({ ...j, role: roles[i] })) };
  while (p.phase === 'cartes') p = carteVue(p);
  return p;
};
/** Joue la nuit : à chaque moment, le choix donné. */
const joue = (p: Partie, choix: Partial<Record<Partie['moment'], Parameters<typeof suivant>[1]>>, alea = () => 0) => { while (p.phase === 'nuit') p = suivant(p, choix[p.moment] ?? {}, alea); return p; };
const role = (p: Partie, id: string) => p.joueurs.find((j) => j.id === id)!.role;
const jusqua = (p: Partie, phase: Partie['phase']) => { for (let i = 0; p.phase !== phase; i++) { if (i > 9) throw new Error(`bloqué en ${p.phase}`); p = p.phase === 'debat' ? { ...p, phase: 'vote' } : apres(p, 0); } return p; };

test('le salvateur protège, sauf la petite fille', () => {
  expect(joue(avec('loup', 'loup', 'salvateur', 'village', 'village', 'village', 'village'), { salvateur: { protege: '3' }, loups: { victime: '3' } }).sortis).toEqual([]);
  expect(joue(avec('loup', 'loup', 'salvateur', 'fille', 'village', 'village', 'village'), { salvateur: { protege: '3' }, loups: { victime: '3' } }).sortis).toEqual(['3']);
});
test('l’ancien tient une fois, et le village le paie cher s’il le fait sortir', () => {
  let p = joue(avec('loup', 'loup', 'ancien', 'voyante', 'village', 'village', 'village'), { loups: { victime: '2' }, voyante: { vue: '0' } });
  expect([p.sortis, p.tenu]).toEqual([[], '2']);
  const second = joue(voter(jusqua(p, 'vote'), null), { loups: { victime: '2' }, voyante: { vue: '0' } });
  expect([second.sortis, second.perdu]).toEqual([['2'], false]);
  p = voter(jusqua(p, 'vote'), '2');
  expect([p.sortis, p.perdu, p.dit.memoire]).toEqual([['2'], true, true]);
});
test('l’idiot du village reste, sans sa voix', () => {
  const p = voter(jusqua(joue(avec('loup', 'loup', 'idiot', 'village', 'village', 'village'), {}), 'vote'), '2');
  expect([p.sortis, p.dit.idiot]).toEqual([[], '2']);
  expect(votants(p).map((j) => j.id)).not.toContain('2');
});
test('le bouc émissaire paie l’égalité et choisit les votants du lendemain', () => {
  let p = jusqua(joue(avec('loup', 'loup', 'bouc', 'village', 'village', 'village', 'village'), {}), 'vote');
  expect(boucDe(p)?.id).toBe('2');
  p = payer(p);
  expect(p.sortis).toEqual(['2']);
  p = jusqua(designer(jusqua(p, 'bouc'), ['3', '4']), 'nuit');
  p = jusqua(joue(p, {}), 'vote');
  expect(votants(p).map((j) => j.id)).toEqual(['3', '4']);
});
test('le colosse emporte un loup, seulement s’il est dévoré', () => {
  const p = joue(avec('loup', 'loup', 'colosse', 'village', 'village', 'village', 'village'), { loups: { victime: '2' } });
  expect(p.sortis).toEqual(['2', '0']);
  expect(voter(jusqua(joue(avec('loup', 'loup', 'colosse', 'village', 'village', 'village'), {}), 'vote'), '2').sortis).toEqual(['2']);
});
test('l’enfant sauvage devient loup quand son modèle sort', () => {
  let p = joue(avec('loup', 'loup', 'sauvage', 'village', 'village', 'village', 'village'), { sauvage: { modele: '3' }, loups: { victime: '4' } });
  expect(role(p, '2')).toBe('sauvage');
  p = voter(jusqua(p, 'vote'), '3');
  expect(role(p, '2')).toBe('loup');
});
test('le loup blanc finit seul, le joueur de flûte charme tout le monde', () => {
  const j = (...r: Role[]) => r.map((role, i) => ({ id: String(i), role, sorti: false }));
  expect(issue(j('blanc', 'village'), null)).toBe('blanc');
  expect(issue(j('blanc', 'loup', 'village', 'village'), null)).toBeNull();
  expect(issue(j('flute', 'loup', 'village'), null, ['1', '2'])).toBe('flute');
  expect(issue(j('flute', 'loup', 'village', 'village'), null, ['1', '2'])).toBeNull();
});
test('le corbeau s’annonce avant le débat, le singe savant sort s’il voit un loup', () => {
  const p = joue(avec('loup', 'loup', 'corbeau', 'singe', 'village', 'village', 'village', 'village'), { corbeau: { corbeau: '4' }, singe: { pris: '3' } });
  expect(p.sortis).toEqual(['3']);
  expect(jusqua(p, 'corbeau').corbeau).toBe('4');
});
