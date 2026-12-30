import { jeuDe, type NomJeu } from '../jeux/catalogue';
import type { CleJeu, Partie as PartieAmbiance, Reglages as ReglagesAmbiance } from '../jeux/ambiance/regles';
import type { Partie as PartieLoup, Reglages as ReglagesLoup } from '../jeux/loupgarou/regles';
import type { Partie as PartiePurple, Reglages as ReglagesPurple } from '../jeux/purple/regles';
import type { Partie, Reglages } from '../jeux/undercover/regles';
import { creerMagasin } from './magasin';

export type Joueur = { prenom: string; emoji: string };
export type Groupe = { id: string; nom: string; membres: Joueur[] };

/** Ce qui reste sur le téléphone, même sans réseau et sans compte. */
export type Local = {
  pret: boolean;
  prenom: string;
  emoji: string;
  sansAlcool: boolean;
  sons: boolean;
  vibrations: boolean;
  pauseEau: boolean;
  joueurs: Joueur[];
  jeu: NomJeu;
  groupes: Groupe[];
  photosMasquees: string[];
  /** Le dernier salon où l'on est entré, pour y revenir si l'app a été fermée. */
  salon: string;
  /** Derniers réglages d'Undercover, avec le nombre de joueurs. */
  undercover: (Reglages & { n: number }) | null;
  /** Partie en cours sur ce téléphone : une seule à la fois. */
  partie: Partie | null;
  partiePurple: PartiePurple | null;
  partieLoup: PartieLoup | null;
  partieAmbiance: PartieAmbiance | null;
  /** Derniers réglages de Purple. */
  purple: ReglagesPurple | null;
  /** Derniers réglages du Loup-Garou, avec le nombre de joueurs. */
  loup: (ReglagesLoup & { n: number }) | null;
  /** Derniers réglages de Je n'ai jamais, Tu préfères et Action ou vérité, sans le niveau. */
  ambiance: Partial<Record<CleJeu, Omit<ReglagesAmbiance, 'niveau'>>>;
  /** Phrases déjà vues sur ce téléphone, avec la date. */
  phrasesVues: Record<string, number>;
  /** Paires de mots déjà vues sur ce téléphone, avec la date. */
  motsVus: Record<string, number>;
  /** Points de la soirée sur un seul téléphone, par prénom. */
  scores: { le: number; points: Record<string, number> };
  /** Dernière pause eau. */
  eau: number;
  /** Après la première partie, l'accueil propose une fois d'ajouter l'app à l'écran d'accueil. */
  installer: 'non' | 'propose' | 'vu';
};

const CLE = 'glaglagames';
const VIDE: Local = {
  pret: false, prenom: '', emoji: '🐸', sansAlcool: true, sons: true, vibrations: true, pauseEau: true,
  joueurs: [], jeu: 'Undercover', groupes: [], photosMasquees: [],
  salon: '', undercover: null, partie: null, partiePurple: null, partieLoup: null, partieAmbiance: null, purple: null, loup: null, ambiance: {}, phrasesVues: {}, motsVus: {}, scores: { le: 0, points: {} }, eau: 0, installer: 'non',
};

function charger(): Local {
  try {
    const l: Local = { ...VIDE, ...JSON.parse(localStorage.getItem(CLE) ?? '{}') };
    return { ...l, jeu: jeuDe(l.jeu).nom };
  } catch {
    return VIDE;
  }
}

export const local = creerMagasin<Local>(charger());
local.abonner(() => {
  try {
    localStorage.setItem(CLE, JSON.stringify(local.lire()));
  } catch {
    // Navigation privée ou stockage plein : l'app marche, sans mémoire.
  }
});
export const viderLocal = () => local.changer(VIDE);
