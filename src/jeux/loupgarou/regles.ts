/** Règles du Loup-Garou. En salon, les mêmes sont dans supabase/migrations (loup_garou, puis loup_garou_narrateur) : un changement se fait aux deux endroits. */
export type Role = 'loup' | 'village' | 'voyante' | 'sorciere' | 'chasseur' | 'cupidon' | 'fille' | 'voleur';
export type Pouvoir = Exclude<Role, 'loup' | 'village'>;
export type Gagnant = 'village' | 'loups' | 'amoureux' | 'personne';
/** `narrateur` : en salon, la place de celui qui raconte ; sur un seul téléphone, son prénom. Null : personne, ou la voix du téléphone. */
export type Reglages = { loups: number; minutes: number; compte: 'gorgees' | 'points'; maire: boolean; narrateur: string | null } & Record<Pouvoir, boolean>;

export const MIN = 5;
export const POUVOIRS: Pouvoir[] = ['voyante', 'sorciere', 'chasseur', 'cupidon', 'fille', 'voleur'];
export const maxLoups = (n: number) => Math.max(1, Math.floor(n / 3));
/** Le livret officiel conseille un quart de loups au plus, à partir de 8 joueurs. */
export const conseil = (n: number) => ({ loups: n < 6 ? 1 : n < 12 ? 2 : n < 16 ? 3 : 4, voyante: true, sorciere: true, chasseur: n >= 6, cupidon: n >= 7, fille: n >= 8, voleur: false, maire: n >= 8 });
const entre = (v: number, a: number, b: number) => Math.min(b, Math.max(a, Math.round(v) || a));
/** Il n'y a pas plus de pouvoirs que de cartes : les derniers de la liste sont retirés. Le voleur ajoute deux cartes, au milieu. */
export const regler = (r: Reglages, n: number): Reglages => {
  const loups = entre(r.loups, 1, maxLoups(n));
  let place = n - loups + (r.voleur ? 1 : 0);
  const q = { ...r, loups, minutes: entre(r.minutes, 1, 10), voleur: !!r.voleur, maire: !!r.maire, narrateur: r.narrateur ?? null };
  for (const k of POUVOIRS) if (k !== 'voleur') { q[k] = !!r[k] && place > 0; if (q[k]) place--; }
  return q;
};
/** Les cartes distribuées, moins le voleur et le milieu. */
export const villageois = (r: Reglages, n: number) => n + (r.voleur ? 2 : 0) - r.loups - POUVOIRS.filter((k) => r[k]).length;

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
export type Moment = 'fermer' | 'voleur' | 'cupidon' | 'amoureux' | 'voyante' | 'carte' | 'loups' | 'sorciere' | 'lever';
export type Partie = {
  reglages: Reglages;
  joueurs: Joueur[];
  phase: 'cartes' | 'nuit' | 'matin' | 'chasse' | 'tir' | 'election' | 'mairie' | 'debat' | 'vote' | 'sortie' | 'succession' | 'fin';
  /** Celui qui raconte. Il ne joue pas : il n'est pas dans `joueurs`. */
  narrateur: { prenom: string; emoji: string } | null;
  /** Les deux cartes que le voleur n'a pas prises. */
  milieu: Role[];
  /** Un maire sorti garde sa place jusqu'à ce qu'il ait choisi la suite. */
  maire: string | null;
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
export function distribuer(tous: { prenom: string; emoji: string }[], reglages: Reglages, alea = Math.random): Partie {
  const narrateur = tous.find((j) => j.prenom === reglages.narrateur) ?? null;
  const gens = tous.filter((j) => j !== narrateur);
  const r = regler(reglages, gens.length);
  const cartes: Role[] = [...Array<Role>(r.loups).fill('loup'), ...POUVOIRS.filter((k) => r[k] && k !== 'voleur')];
  while (cartes.length < gens.length + (r.voleur ? 1 : 0)) cartes.push('village');
  // Le voleur est toujours en jeu. Deux des autres cartes restent au milieu.
  const melange = melanger(cartes, alea);
  const milieu = r.voleur ? melange.splice(0, 2) : [];
  const roles = r.voleur ? melanger([...melange, 'voleur' as Role], alea) : melange;
  return {
    reglages: r, narrateur, milieu, maire: null, joueurs: gens.map((j, i) => ({ id: String(i), prenom: j.prenom, emoji: j.emoji, role: roles[i], sorti: false })),
    phase: 'cartes', rang: 0, tour: 0, moment: 'fermer', jour: false, finLe: null, amour: null, vue: null, victime: null, poison: null, vie: true, mort: true, sortis: [], tireur: null, gagnant: null,
  };
}
export const enJeu = (p: Partie) => p.joueurs.filter((j) => !j.sorti);
const nuit = (p: Partie): Partie => ({ ...p, phase: 'nuit', tour: p.tour + 1, moment: 'fermer', jour: false, vue: null, victime: null, poison: null, sortis: [], finLe: null });
export const carteVue = (p: Partie): Partie => (p.rang + 1 < p.joueurs.length ? { ...p, rang: p.rang + 1 } : nuit(p));

/** Un rôle resté au milieu est appelé quand même : sinon, tout le monde saurait qu'il manque. La sorcière est appelée même sans potion. */
export const auMilieu = (p: Partie, r: Role) => p.milieu.includes(r) && !enJeu(p).some((j) => j.role === r);
const ORDRE: Moment[] = ['fermer', 'voleur', 'cupidon', 'amoureux', 'voyante', 'carte', 'loups', 'sorciere', 'lever'];
function appele(p: Partie, m: Moment) {
  const la = (r: Role) => p.milieu.includes(r) || enJeu(p).some((j) => j.role === r);
  if (m === 'voleur') return p.tour === 1 && p.reglages.voleur;
  if (m === 'cupidon' || m === 'amoureux') return p.tour === 1 && la('cupidon');
  if (m === 'carte') return !!p.vue;
  return m === 'voyante' || m === 'sorciere' ? la(m) : true;
}
/** Le rôle appelé juste avant : c'est lui qu'on endort. */
export const precedent = (p: Partie) => ORDRE.slice(0, ORDRE.indexOf(p.moment)).filter((m) => m !== 'carte' && appele(p, m)).pop();
/** Le voleur doit prendre un loup si les deux cartes en sont, ou s'il n'y en a aucun en jeu. */
export const oblige = (p: Partie) => p.milieu.includes('loup') && (p.milieu.every((r) => r === 'loup') || !enJeu(p).some((j) => j.role === 'loup'));
/** Le voleur prend une des deux cartes, ou garde la sienne (null). */
export function voler(p: Partie, carte: 0 | 1 | null): Partie {
  const k = carte === null && oblige(p) ? p.milieu.indexOf('loup') : carte;
  const role = k === null ? 'village' : p.milieu[k];
  return suivant({ ...p, joueurs: p.joueurs.map((j) => (j.role === 'voleur' ? { ...j, role } : j)), milieu: k === null ? p.milieu : p.milieu.map((r, i) => (i === k ? 'voleur' : r)) });
}
/** Passe au moment suivant de la nuit, avec ce qui vient d'être choisi. Après le dernier, c'est le matin. */
export function suivant(p: Partie, choix: Partial<Pick<Partie, 'amour' | 'vue' | 'victime' | 'poison' | 'vie' | 'mort'>> = {}): Partie {
  const q = { ...p, ...choix };
  const apres = ORDRE.slice(ORDRE.indexOf(q.moment) + 1).find((m) => appele(q, m));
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
  if (p.maire && p.joueurs.find((j) => j.id === p.maire)?.sorti) return { ...p, phase: 'succession' };
  if (p.jour && p.reglages.maire && !p.maire) return { ...p, phase: 'election', sortis: [] };
  return p.jour ? { ...p, phase: 'debat', jour: false, sortis: [], finLe: maintenant + p.reglages.minutes * 60e3 } : nuit(p);
}
export const uneMinute = (p: Partie, maintenant: number): Partie => ({ ...p, finLe: Math.max(p.finLe ?? 0, maintenant) + 60e3 });
/** Le village élit son maire, ou le maire sorti choisit la suite. */
export const elire = (p: Partie, qui: string, maintenant: number): Partie => (p.phase === 'election' ? { ...p, maire: qui, phase: 'mairie' } : apres({ ...p, maire: qui }, maintenant));
/** Ce que chacun sait des loups qui restent. Avec le voleur, personne ne sait combien sont en jeu. */
export const loupsConnus = (p: Partie) => (p.reglages.voleur ? null : enJeu(p).filter((j) => j.role === 'loup').length);
