import { describe, expect, it } from 'vitest';
import { annoncer, continuer, distribuer, gagnants, nomCarte, passer, possible, regler, REGLAGES, terminer, type Partie } from './regles';

const C = (v: number, s: number) => s * 13 + v - 2;
const trois = [{ prenom: 'Léa', emoji: '🦊' }, { prenom: 'Karim', emoji: '😎' }, { prenom: 'Inès', emoji: '🐙' }];
const avec = (paquet: number[], x: Partial<Partie> = {}): Partie => ({ ...distribuer(trois, REGLAGES), paquet, reste_cartes: paquet.length, ...x });

describe('Purple', () => {
  it('commence avec 52 cartes différentes et sans plus ni moins', () => {
    const p = distribuer(trois, REGLAGES);
    expect(new Set(p.paquet).size).toBe(52);
    expect([possible(p, 'rouge'), possible(p, 'purple'), possible(p, 'plus'), possible(p, 'moins')]).toEqual([true, true, false, false]);
    expect(annoncer(p, 'plus')).toBe(p);
    expect([nomCarte(C(14, 1)), nomCarte(C(7, 3))]).toEqual(['as de carreau', '7 de trèfle']);
  });
  it('garde la carte devinée, et compte deux cartes pour un purple', () => {
    let p = annoncer(avec([C(5, 0), C(9, 2), C(3, 1), C(4, 2)]), 'rouge');
    expect(p).toMatchObject({ serie: 1, phase: 'jeu', evenement: 'bien', pile: [C(5, 0)] });
    p = annoncer(p, 'purple');
    expect(p).toMatchObject({ serie: 2, dernieres: 2 });
    expect(p.joueurs[0]).toMatchObject({ trouvees: 3, gorgees: 0, joue: true });
  });
  it('fait payer toute la pile, la carte ratée comprise', () => {
    const p = annoncer(annoncer(avec([C(5, 0), C(9, 0), C(2, 3)]), 'rouge'), 'noir');
    expect(p).toMatchObject({ phase: 'rate', peine: 2, doublee: false });
    expect(p.joueurs[0].gorgees).toBe(2);
    expect(continuer(p)).toMatchObject({ phase: 'jeu', joueur: '1', pile: [], serie: 0 });
    expect(annoncer(avec([C(5, 0), C(9, 0)]), 'purple')).toMatchObject({ phase: 'rate', peine: 2, dernieres: 2 });
  });
  it('double sur la même valeur, sauf si le réglage est coupé, et respecte le maximum', () => {
    const base = { pile: [C(3, 2), C(8, 3)] };
    expect(annoncer(avec([C(8, 0)], base), 'plus')).toMatchObject({ phase: 'rate', doublee: true, peine: 6 });
    expect(annoncer(avec([C(8, 0)], { ...base, reglages: { ...REGLAGES, double: false } }), 'moins')).toMatchObject({ phase: 'rate', doublee: false, peine: 3 });
    expect(annoncer(avec([C(8, 0)], { ...base, reglages: { ...REGLAGES, max: 5 } }), 'plus').peine).toBe(5);
    expect(annoncer(avec([C(14, 0)], base), 'plus').phase).not.toBe('rate');
  });
  it('passe la pile après 3 bonnes réponses, et le suivant repart de zéro', () => {
    let p = avec([C(2, 0), C(3, 0), C(4, 0), C(5, 0)]);
    expect(passer(p)).toBe(p);
    for (let i = 0; i < 3; i++) p = annoncer(p, 'rouge');
    p = passer(p);
    expect(p).toMatchObject({ joueur: '1', serie: 0, evenement: 'passe', auteur: '0' });
    expect(p.pile).toHaveLength(3);
    expect(passer(p)).toBe(p);
  });
  it('saute ceux qui sont partis', () => {
    const p = avec([C(2, 0), C(3, 0)]);
    p.joueurs[1].parti = true;
    expect(continuer(annoncer(p, 'noir')).joueur).toBe('2');
  });
  it('finit avec la dernière carte, et la victoire se partage', () => {
    expect(annoncer(avec([C(2, 0)]), 'rouge').phase).toBe('fin');
    expect(continuer(annoncer(avec([C(2, 0)]), 'noir')).phase).toBe('fin');
    expect(possible(avec([C(2, 0)]), 'purple')).toBe(false);
    const p = terminer(avec([]));
    expect(gagnants(p.joueurs)).toEqual([]);
    p.joueurs[0].trouvees = p.joueurs[2].trouvees = 4;
    expect(gagnants(p.joueurs).map((j) => j.prenom)).toEqual(['Léa', 'Inès']);
  });
  it('en points, une erreur en fait perdre sans descendre sous zéro', () => {
    const p = annoncer(avec([C(2, 0)], { reglages: { ...REGLAGES, compte: 'points' }, pile: [C(9, 0)] }), 'noir');
    expect(p.joueurs[0]).toMatchObject({ trouvees: 0, gorgees: 0 });
  });
  it('ramène les réglages dans leurs bornes', () => expect(regler({ seuil: 9, max: 3, double: true, compte: 'points' })).toMatchObject({ seuil: 5, max: 5 }));
});
