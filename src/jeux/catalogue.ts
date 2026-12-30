import { CupSoda, Flame, HatGlasses, MoonStar, Spade, Split, type LucideIcon } from 'lucide-react';

export type NomJeu = 'Undercover' | 'Loup-Garou' | 'Je n’ai jamais' | 'Tu préfères' | 'Action ou vérité' | 'Cartes à boire';
export type Jeu = { nom: NomJeu; icone: LucideIcon; fond: string; encre: string; pitch: string; jouable: boolean };

/** Ajouter un jeu commence ici. `jouable` passe à true quand ses écrans existent. */
export const JEUX: Jeu[] = [
  { nom: 'Undercover', icone: HatGlasses, fond: 'linear-gradient(150deg,#DB379A,#D61F8C 70%)', encre: '#fff', pitch: 'Tout le monde a le même mot, sauf un. À vous de le trouver.', jouable: false },
  { nom: 'Loup-Garou', icone: MoonStar, fond: 'linear-gradient(150deg,#712B54,#5E0C3D 70%)', encre: '#fff', pitch: 'La nuit, les loups choisissent une victime. Le jour, le village vote.', jouable: false },
  { nom: 'Je n’ai jamais', icone: CupSoda, fond: 'linear-gradient(150deg,#FFC4D9,#FFB3CE 70%)', encre: '#1D1D1F', pitch: 'Une phrase s’affiche. Ceux qui l’ont déjà fait se dénoncent.', jouable: false },
  { nom: 'Tu préfères', icone: Split, fond: 'linear-gradient(150deg,#983475,#8A1259 70%)', encre: '#fff', pitch: 'Deux choix, aucun de bon. Le groupe vote.', jouable: false },
  { nom: 'Action ou vérité', icone: Flame, fond: 'linear-gradient(150deg,#FF99D4,#FF7CC8 70%)', encre: '#1D1D1F', pitch: 'Le hasard désigne un joueur, qui choisit entre les deux.', jouable: false },
  { nom: 'Cartes à boire', icone: Spade, fond: 'linear-gradient(150deg,#BA3484,#B01773 70%)', encre: '#fff', pitch: 'Une carte, une règle pour tout le tour.', jouable: false },
];
export const jeuDe = (nom: string) => JEUX.find((j) => j.nom === nom) ?? JEUX[0];
