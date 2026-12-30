import { describe, expect, it } from 'vitest';
import { changer, choisir, depouiller, distribuer, gagnants, jouer, nommer, noter, ordre, regler, reveler, suivre, terminer, type Partie, type Tirage } from './regles';
import phrases from './phrases.json';

const gens = ['Sofiane', 'Léa', 'Karim', 'Inès'].map((prenom) => ({ prenom, emoji: '🐸' }));
const tirage: Tirage = (genre, _, seul) => ({ cle: genre, texte: genre === 'action' && !seul ? 'Imite {autre}.' : `phrase ${genre}`, texte_b: genre === 'prefere' ? 'autre' : '' });
const R = { niveau: 'soft', montrer: true, compte: 'gorgees' } as const;
const score = (p: Partie) => p.joueurs.map((j) => j.score);
const boit = (p: Partie) => p.joueurs.map((j) => j.gorgees);

describe('phrases', () => {
  it('sont toutes différentes et bien rangées', () => {
    for (const niveaux of Object.values(phrases)) {
      const tout = Object.values(niveaux).flat(1).map((x) => JSON.stringify(x));
      expect(new Set(tout).size).toBe(tout.length);
    }
    expect(JSON.stringify(phrases)).not.toMatch(/\{(?!autre\})\w|Je n’ai jamais/);
  });
  it('nomment quelqu’un avec la bonne élision', () => {
    expect(nommer('À côté de {autre}.', 'Inès')).toBe('À côté d’Inès.');
    expect(nommer('À côté de {autre}. Imite {autre}.', 'Karim')).toBe('À côté de Karim. Imite Karim.');
    expect(nommer('Imite {autre}.', '$&')).toBe('Imite $&.');
  });
  it('ne reviennent que quand toutes sont passées', () => {
    const liste = ['a', 'b', 'c'].map((cle) => ({ cle, texte: cle, texte_b: '' }));
    expect(choisir(liste, { a: 3, c: 1 }).cle).toBe('b');
    expect(choisir(liste, { a: 3, b: 2, c: 1 }).cle).toBe('c');
  });
});

describe('réglages', () => {
  it('restent dans ce qui est permis', () => {
    expect(regler('jamais', { n: 99, montrer: false })).toEqual({ niveau: 'soft', n: 30, montrer: false, compte: 'gorgees' });
    expect(regler('preferes', { n: 7, montrer: false })).toMatchObject({ n: 5, montrer: true });
    expect(regler('action', { n: 0 }).n).toBe(1);
    expect(regler('action', {}).n).toBe(3);
  });
});

describe('Je n’ai jamais', () => {
  it('compte ceux qui l’ont fait, sans gagnant', () => {
    let p = distribuer('jamais', gens, { ...R, n: 5 }, tirage);
    p = suivre(noter(noter(p, 'j0', 'oui'), 'j2', 'oui'), tirage);
    expect(score(p)).toEqual([1, 0, 1, 0]);
    expect(boit(p)).toEqual([1, 0, 1, 0]);
    expect([p.numero, p.jouees, p.joueurs[0].reponse]).toEqual([2, 1, null]);
    p = changer(p, tirage);
    expect([p.numero, p.jouees]).toEqual([2, 1]);
    for (let i = 0; i < 4; i++) p = suivre(p, tirage);
    expect([p.phase, p.jouees]).toEqual(['fin', 5]);
    expect(gagnants('jamais', p.joueurs)).toEqual([]);
  });
  it('enlève une réponse touchée deux fois', () => {
    const p = distribuer('jamais', gens, { ...R, n: 5 }, tirage);
    expect(noter(noter(p, 'j0', 'oui'), 'j0', 'oui').joueurs[0].reponse).toBeNull();
  });
});

describe('Tu préfères', () => {
  const t = (s: string) => depouiller([...s].map((c, i) => ({ id: `${i}`, reponse: c === 'p' ? ('passe' as const) : (c as 'a' | 'b') })));
  const n = (s: string) => { const r = t(s); return [r.boivent.length, r.majorite.length]; };
  it('fait boire la minorité', () => {
    expect(n('aabp')).toEqual([1, 2]);
    expect(n('aabb')).toEqual([4, 0]);
    expect(n('aaaa')).toEqual([0, 4]);
    expect(n('appp')).toEqual([0, 0]);
    expect(n('abpp')).toEqual([2, 0]);
  });
  it('donne la victoire à qui a suivi la majorité', () => {
    let p = distribuer('preferes', gens, { ...R, n: 5, compte: 'points' }, tirage);
    p = reveler(p);
    for (const [i, r] of (['a', 'a', 'b', 'a'] as const).entries()) p = noter(p, `j${i}`, r);
    p = suivre(p, tirage);
    expect(score(p)).toEqual([1, 1, 0, 1]);
    expect(boit(p)).toEqual([0, 0, 0, 0]);
    expect(gagnants('preferes', terminer(p).joueurs).map((j) => j.id)).toEqual(['j0', 'j1', 'j3']);
  });
});

describe('Action ou vérité', () => {
  it('fait jouer tout le monde autant, jamais deux fois de suite', () => {
    for (let k = 0; k < 200; k++) {
      const o = ordre(['a', 'b', 'c'], 4);
      expect(o.filter((x) => x === 'a').length).toBe(4);
      expect(o.some((x, i) => i > 0 && x === o[i - 1])).toBe(false);
    }
  });
  it('compte les points et les refus', () => {
    let p = distribuer('action', gens, { ...R, n: 1 }, tirage);
    expect([p.phase, p.numero, p.total]).toEqual(['choix', 1, 4]);
    const [un, deux] = [p.joueur, p.file[0]];
    p = jouer(p, 'action', tirage);
    expect(p.cite).not.toBeNull();
    expect(p.cite).not.toBe(un);
    p = jouer(p, 'contre', tirage);
    expect([p.cite, p.change, p.phase]).toEqual([null, false, 'phrase']);
    p = jouer(p, 'changer', tirage);
    expect(jouer(p, 'changer', tirage)).toBe(p);
    p = jouer(p, 'fait', tirage);
    expect(p.joueurs.find((j) => j.id === un)).toMatchObject({ score: 2, actions: 1, gorgees: 0 });
    expect(p.joueur).toBe(deux);
    p = jouer(jouer(p, 'verite', tirage), 'refuse', tirage);
    expect([p.phase, p.joueurs.find((j) => j.id === deux)!.gorgees, p.joueurs.find((j) => j.id === deux)!.score]).toEqual(['refus', 1, 0]);
    p = jouer(p, 'suite', tirage);
    p = jouer(jouer(p, 'verite', tirage), 'fait', tirage);
    p = jouer(jouer(p, 'verite', tirage), 'fait', tirage);
    expect([p.phase, p.jouees]).toEqual(['fin', 4]);
    expect(gagnants('action', p.joueurs).map((j) => j.id)).toEqual([un]);
  });
});
