import { CupSoda, Flame, HatGlasses, MoonStar, Spade, Split, type LucideIcon } from 'lucide-react';

export type NomJeu = 'Undercover' | 'Loup-Garou' | 'Je n’ai jamais' | 'Tu préfères' | 'Action ou vérité' | 'Purple';
export type Jeu = { nom: NomJeu; icone: LucideIcon; fond: string; encre: string; pitch: string; min: number; /** Sur un seul téléphone, s'il faut être plus : quelqu'un raconte sans jouer. */ minSeul?: number; /** L'adresse de ses écrans, quand ils existent. */ chemin?: string };

/** Ajouter un jeu commence ici. Sans `chemin`, il est annoncé comme « bientôt jouable ». */
export const JEUX: Jeu[] = [
  { nom: 'Undercover', icone: HatGlasses, fond: 'linear-gradient(150deg,#DB379A,#D61F8C 70%)', encre: '#fff', pitch: 'Tout le monde a le même mot, sauf un. À vous de le trouver.', min: 3, chemin: 'undercover' },
  { nom: 'Loup-Garou', icone: MoonStar, fond: 'linear-gradient(150deg,#712B54,#5E0C3D 70%)', encre: '#fff', pitch: 'La nuit, les loups choisissent une victime. Le jour, le village vote.', min: 5, minSeul: 6, chemin: 'loup-garou' },
  { nom: 'Je n’ai jamais', icone: CupSoda, fond: 'linear-gradient(150deg,#FFC4D9,#FFB3CE 70%)', encre: '#1D1D1F', pitch: 'Une phrase s’affiche. Ceux qui l’ont déjà fait se dénoncent.', min: 3, chemin: 'jamais' },
  { nom: 'Tu préfères', icone: Split, fond: 'linear-gradient(150deg,#983475,#8A1259 70%)', encre: '#fff', pitch: 'Deux choix, aucun de bon. Le groupe vote.', min: 3, chemin: 'preferes' },
  { nom: 'Action ou vérité', icone: Flame, fond: 'linear-gradient(150deg,#FF99D4,#FF7CC8 70%)', encre: '#1D1D1F', pitch: 'Le hasard désigne un joueur, qui choisit entre les deux.', min: 3, chemin: 'action' },
  { nom: 'Purple', icone: Spade, fond: 'linear-gradient(150deg,#BA3484,#B01773 70%)', encre: '#fff', pitch: 'Devine la prochaine carte. Plus la pile monte, plus l’erreur coûte cher.', min: 2, chemin: 'purple' },
];
/** Purple a remplacé « Cartes à boire », encore enregistré sur des téléphones et dans des salons. */
export const jeuDe = (nom: string) => JEUX.find((j) => j.nom === (nom === 'Cartes à boire' ? 'Purple' : nom)) ?? JEUX[0];
