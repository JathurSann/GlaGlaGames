/**
 * Les règles de Purple, sans écran ni réseau. Elles font tourner la partie sur un seul téléphone.
 * En salon, les mêmes règles sont dans la base (supabase/migrations/…_purple.sql), qui garde le paquet secret.
 */
import { melanger } from '../undercover/regles';

export type Annonce = 'rouge' | 'noir' | 'purple' | 'plus' | 'moins';
export type Reglages = { seuil: number; max: number; double: boolean; compte: 'gorgees' | 'points' };
export type JoueurPurple = { id: string; prenom: string; emoji: string; trouvees: number; gorgees: number; joue: boolean; parti: boolean };
/** Ce qu'on voit de la table. Le serveur envoie la même chose en salon. */
export type Table = {
  reglages: Reglages;
  phase: 'jeu' | 'rate' | 'fin';
  /** Augmente à chaque action : un bouton touché deux fois ne joue pas deux fois. */
  coup: number;
  joueur: string;
  /** Bonnes réponses depuis le début de ce tour. */
  serie: number;
  /** Cartes de 0 à 51 : cœur, carreau, pique, trèfle, chacun du 2 à l'as. */
  pile: number[];
  /** Cartes encore à retourner. */
  reste_cartes: number;
  /** Combien de cartes la dernière annonce a retournées. */
  dernieres: number;
  evenement: 'bien' | 'passe' | 'absent' | 'depart' | null;
  auteur: string | null;
  annonce: Annonce | null;
  peine: number;
  doublee: boolean;
  joueurs: JoueurPurple[];
};
export type Partie = Table & { paquet: number[] };

export const MIN = 2;
export const REGLAGES: Reglages = { seuil: 3, max: 10, double: true, compte: 'gorgees' };
const borner = (n: number, bas: number, haut: number) => Math.min(haut, Math.max(bas, Math.round(n)));
export const regler = (r: Reglages): Reglages => ({ ...r, seuil: borner(r.seuil, 2, 5), max: borner(r.max / 5, 1, 4) * 5 });

export const valeur = (c: number) => (c % 13) + 2;
export const couleur = (c: number) => Math.floor(c / 13);
export const rouge = (c: number) => c < 26;
export const nomCarte = (c: number) => `${['valet', 'dame', 'roi', 'as'][valeur(c) - 11] ?? valeur(c)} de ${['cœur', 'carreau', 'pique', 'trèfle'][couleur(c)]}`;
export const signe = (c: number) => ['V', 'D', 'R', 'A'][valeur(c) - 11] ?? String(valeur(c));

export function distribuer(joueurs: { prenom: string; emoji: string }[], reglages: Reglages, alea = Math.random): Partie {
  return {
    reglages: regler(reglages), phase: 'jeu', coup: 1, joueur: '0', serie: 0, pile: [], paquet: melanger([...Array(52).keys()], alea), reste_cartes: 52, dernieres: 0,
    evenement: null, auteur: null, annonce: null, peine: 0, doublee: false,
    joueurs: joueurs.map((j, i) => ({ id: String(i), prenom: j.prenom, emoji: j.emoji, trouvees: 0, gorgees: 0, joue: false, parti: false })),
  };
}

export const cartesDe = (a: Annonce) => (a === 'purple' ? 2 : 1);
export const possible = (p: Table, a: Annonce) => p.phase === 'jeu' && p.reste_cartes >= cartesDe(a) && (p.pile.length > 0 || (a !== 'plus' && a !== 'moins'));
export const peutPasser = (p: Table) => p.phase === 'jeu' && p.serie >= p.reglages.seuil;

/** Le joueur qui vient après, parmi ceux qui sont encore là. */
export function suivant(p: Table, de = p.joueur): string {
  const i = p.joueurs.findIndex((j) => j.id === de);
  const n = p.joueurs.length;
  for (let k = 1; k <= n; k++) if (!p.joueurs[(i + k) % n].parti) return p.joueurs[(i + k) % n].id;
  return de;
}

export function annoncer(p: Partie, a: Annonce): Partie {
  if (!possible(p, a)) return p;
  const n = cartesDe(a);
  const tirees = p.paquet.slice(0, n);
  const [c] = tirees;
  const dessous = p.pile.at(-1);
  const ecart = dessous === undefined ? 0 : valeur(c) - valeur(dessous);
  const juste = { rouge: rouge(c), noir: !rouge(c), purple: rouge(c) !== rouge(tirees[1]), plus: ecart > 0, moins: ecart < 0 }[a];
  const pile = [...p.pile, ...tirees];
  const paquet = p.paquet.slice(n);
  const base = { ...p, pile, paquet, reste_cartes: paquet.length, dernieres: n, annonce: a, auteur: p.joueur, coup: p.coup + 1 };
  const moi = (f: (j: JoueurPurple) => Partial<JoueurPurple>) => p.joueurs.map((j) => (j.id === p.joueur ? { ...j, joue: true, ...f(j) } : j));
  if (juste) return { ...base, serie: p.serie + 1, evenement: 'bien', phase: paquet.length ? 'jeu' : 'fin', joueurs: moi((j) => ({ trouvees: j.trouvees + n })) };
  const doublee = p.reglages.double && (a === 'plus' || a === 'moins') && ecart === 0;
  const peine = Math.min(p.reglages.max, pile.length * (doublee ? 2 : 1));
  return { ...base, phase: 'rate', evenement: null, peine, doublee, joueurs: moi((j) => (p.reglages.compte === 'gorgees' ? { gorgees: j.gorgees + peine } : { trouvees: Math.max(0, j.trouvees - peine) })) };
}
export const passer = (p: Partie): Partie => (peutPasser(p) ? { ...p, coup: p.coup + 1, joueur: suivant(p), auteur: p.joueur, evenement: 'passe', annonce: null, serie: 0, dernieres: 0 } : p);
/** Après une erreur : la table se vide et le suivant commence. */
export const continuer = (p: Partie): Partie => (p.phase !== 'rate' ? p : !p.paquet.length ? terminer(p)
  : { ...p, coup: p.coup + 1, phase: 'jeu', joueur: suivant(p), serie: 0, pile: [], dernieres: 0, evenement: null, auteur: null, annonce: null, peine: 0, doublee: false });
export const terminer = (p: Partie): Partie => ({ ...p, coup: p.coup + 1, phase: 'fin' });

export function gagnants(joueurs: JoueurPurple[]): JoueurPurple[] {
  const la = joueurs.filter((j) => !j.parti);
  const max = Math.max(0, ...la.map((j) => j.trouvees));
  return max ? la.filter((j) => j.trouvees === max) : [];
}
