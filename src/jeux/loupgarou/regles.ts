/** Règles du Loup-Garou. En salon, les mêmes sont dans supabase/migrations/20261230180000_loup_garou.sql : un changement se fait aux deux endroits. */
export type Role = 'loup' | 'village' | 'voyante' | 'sorciere' | 'chasseur' | 'cupidon';
export type Pouvoir = Exclude<Role, 'loup' | 'village'>;
export type Gagnant = 'village' | 'loups' | 'amoureux' | 'personne';
export type Reglages = { loups: number; minutes: number; compte: 'gorgees' | 'points' } & Record<Pouvoir, boolean>;

export const MIN = 5;
export const POUVOIRS: Pouvoir[] = ['voyante', 'sorciere', 'chasseur', 'cupidon'];
export const maxLoups = (n: number) => Math.max(1, Math.floor(n / 3));
export const conseil = (n: number) => ({ loups: n < 6 ? 1 : n < 10 ? 2 : 3, voyante: true, sorciere: true, chasseur: n >= 6, cupidon: n >= 7 });
const entre = (v: number, a: number, b: number) => Math.min(b, Math.max(a, Math.round(v) || a));
export const regler = (r: Reglages, n: number): Reglages => ({ ...r, loups: entre(r.loups, 1, maxLoups(n)), minutes: entre(r.minutes, 1, 10) });

type Issue = { id: string; role: Role; sorti: boolean };
/** Un loup et un villageois amoureux ne gagnent qu'à deux, et tant qu'ils sont là personne d'autre ne gagne. */
export function issue(joueurs: Issue[], amour: string[] | null): Gagnant | null {
  const la = joueurs.filter((j) => !j.sorti);
  const loups = la.filter((j) => j.role === 'loup').length;
  if (!la.length) return 'personne';
  const couple = la.filter((j) => amour?.includes(j.id));
  if (couple.length === 2 && couple.filter((j) => j.role === 'loup').length === 1) return la.length === 2 ? 'amoureux' : null;
  return loups === 0 ? 'village' : loups >= la.length - loups ? 'loups' : null;
}
export const aGagne = (j: { id: string; role: Role }, g: Gagnant, amour: string[] | null) =>
  g === 'loups' ? j.role === 'loup' : g === 'village' ? j.role !== 'loup' : g === 'amoureux' ? !!amour?.includes(j.id) : false;
export const pointsDe = (g: Gagnant) => ({ village: 1, loups: 2, amoureux: 3, personne: 0 })[g];

// ------------------------------------------------------------- Partie sur un seul téléphone
export type Joueur = { id: string; prenom: string; emoji: string; role: Role; sorti: boolean };
/** Les moments de la nuit, dans l'ordre où la voix les appelle. */
export type Moment = 'fermer' | 'cupidon' | 'amoureux' | 'voyante' | 'carte' | 'loups' | 'sorciere' | 'lever';
export type Partie = {
  reglages: Reglages;
  joueurs: Joueur[];
  phase: 'cartes' | 'nuit' | 'matin' | 'chasse' | 'tir' | 'debat' | 'vote' | 'sortie' | 'fin';
  /** À qui le téléphone est passé, pendant les cartes. */
  rang: number;
  /** Le numéro de la nuit. */
  tour: number;
  moment: Moment;
  /** Vrai du matin au débat, faux après le vote : dit ce qui suit une sortie. */
  jour: boolean;
  finLe: number | null;
  amour: string[] | null;
  /** La carte que la voyante regarde. */
  vue: string | null;
  victime: string | null;
  poison: string | null;
  /** Les potions qui restent. */
  vie: boolean;
  mort: boolean;
  sortis: string[];
  /** Le chasseur, s'il n'a pas encore tiré. */
  tireur: string | null;
  gagnant: Gagnant | null;
};

function melanger<T>(t: T[], alea: () => number) {
  const m = [...t];
  for (let i = m.length - 1; i > 0; i--) { const k = Math.floor(alea() * (i + 1)); [m[i], m[k]] = [m[k], m[i]]; }
  return m;
}
export function distribuer(gens: { prenom: string; emoji: string }[], reglages: Reglages, alea = Math.random): Partie {
  const r = regler(reglages, gens.length);
  const special: Role[] = [...Array<Role>(r.loups).fill('loup'), ...POUVOIRS.filter((k) => r[k])];
  const roles = melanger(gens.map((_, i) => special[i] ?? 'village'), alea);
  return {
    reglages: r, joueurs: gens.map((j, i) => ({ id: String(i), prenom: j.prenom, emoji: j.emoji, role: roles[i], sorti: false })),
    phase: 'cartes', rang: 0, tour: 0, moment: 'fermer', jour: false, finLe: null, amour: null, vue: null, victime: null, poison: null, vie: true, mort: true, sortis: [], tireur: null, gagnant: null,
  };
}
export const enJeu = (p: Partie) => p.joueurs.filter((j) => !j.sorti);
const nuit = (p: Partie): Partie => ({ ...p, phase: 'nuit', tour: p.tour + 1, moment: 'fermer', jour: false, vue: null, victime: null, poison: null, sortis: [], finLe: null });
export const carteVue = (p: Partie): Partie => (p.rang + 1 < p.joueurs.length ? { ...p, rang: p.rang + 1 } : nuit(p));

/** On n'appelle que les rôles encore en jeu. La sorcière est appelée même sans potion. */
export function moments(p: Partie): Moment[] {
  const la = (r: Role) => enJeu(p).some((j) => j.role === r);
  return ['fermer', ...(p.tour === 1 && la('cupidon') ? ['cupidon', 'amoureux'] as const : []), ...(la('voyante') ? ['voyante', 'carte'] as const : []), 'loups', ...(la('sorciere') ? ['sorciere'] as const : []), 'lever'];
}
/** Passe au moment suivant de la nuit, avec ce qui vient d'être choisi. Après le dernier, c'est le matin. */
export function suivant(p: Partie, choix: Partial<Pick<Partie, 'amour' | 'vue' | 'victime' | 'poison' | 'vie' | 'mort'>> = {}): Partie {
  const q = { ...p, ...choix };
  const m = moments(q);
  const apres = m[m.indexOf(q.moment) + 1];
  return apres ? { ...q, moment: apres } : sortir({ ...q, jour: true }, [q.victime, q.poison].filter((x) => x !== null), 'matin');
}
/** Fait sortir des joueurs, et leur amoureux avec eux. Si le chasseur en fait partie, il tire avant qu'on compte les camps. */
function sortir(p: Partie, qui: string[], phase: Partie['phase']): Partie {
  const tous = new Set(p.amour?.some((x) => qui.includes(x)) ? [...qui, ...p.amour] : qui);
  const sortis = [...tous].filter((id) => p.joueurs.some((j) => j.id === id && !j.sorti));
  const joueurs = p.joueurs.map((j) => (tous.has(j.id) ? { ...j, sorti: true } : j));
  const tireur = (joueurs.some((j) => !j.sorti) && joueurs.find((j) => sortis.includes(j.id) && j.role === 'chasseur')?.id) || null;
  return { ...p, joueurs, sortis, tireur, phase, gagnant: tireur ? null : issue(joueurs, p.amour) };
}
export const voter = (p: Partie, qui: string | null): Partie => (qui === null ? nuit(p) : sortir(p, [qui], 'sortie'));
export const tirer = (p: Partie, qui: string): Partie => sortir(p, [qui], 'tir');
/** Après une sortie : le résultat, le tir du chasseur, le débat ou la nuit. */
export function apres(p: Partie, maintenant: number): Partie {
  if (p.gagnant) return { ...p, phase: 'fin' };
  if (p.tireur) return { ...p, phase: 'chasse' };
  return p.jour ? { ...p, phase: 'debat', jour: false, sortis: [], finLe: maintenant + p.reglages.minutes * 60e3 } : nuit(p);
}
export const uneMinute = (p: Partie, maintenant: number): Partie => ({ ...p, finLe: Math.max(p.finLe ?? 0, maintenant) + 60e3 });
