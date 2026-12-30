import type { NomJeu } from '../jeux/catalogue';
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
};

const CLE = 'glaglagames';
const VIDE: Local = {
  pret: false, prenom: '', emoji: '🐸', sansAlcool: true, sons: true, vibrations: true, pauseEau: true,
  joueurs: [], jeu: 'Undercover', groupes: [], photosMasquees: [],
};

function charger(): Local {
  try {
    return { ...VIDE, ...JSON.parse(localStorage.getItem(CLE) ?? '{}') };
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
