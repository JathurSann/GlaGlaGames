/**
 * Les règles d'Undercover, sans écran ni réseau. Elles font tourner la partie sur un seul téléphone.
 * En salon, les mêmes règles sont dans la base (supabase/migrations/…_undercover.sql), qui garde les cartes secrètes.
 */
export type Role = 'civil' | 'under' | 'white';
export type Gagnant = 'civils' | 'infiltres' | 'white';
export type Reglages = { mots: 'soft' | 'hard' | 'mixte'; undercovers: number; white: boolean; minutes: number; compte: 'gorgees' | 'points' };
export type Paire = [string, string];

export const MIN = 3;
export const MIN_WHITE = 4;
/** Jamais plus d'infiltrés que de civils. */
export const maxUndercovers = (n: number, white: boolean) => Math.max(1, Math.floor(n / 2) - (white ? 1 : 0));
export const conseil = (n: number) => ({ undercovers: n >= 10 ? 3 : n >= 7 ? 2 : 1, white: n >= 5 });
export function regler(r: Reglages, n: number): Reglages {
  const white = r.white && n >= MIN_WHITE;
  return { ...r, white, minutes: Math.min(10, Math.max(1, r.minutes)), undercovers: Math.min(maxUndercovers(n, white), Math.max(1, r.undercovers)) };
}

export function melanger<T>(liste: T[], alea = Math.random): T[] {
  const l = [...liste];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(alea() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

/** Les paires jamais vues d'abord, au hasard. Quand tout est passé, la plus ancienne revient. */
export function choisirPaire(paires: Paire[], vues: Record<string, number>, alea = Math.random): Paire {
  const vue = (p: Paire) => vues[clePaire(p)] ?? 0;
  const min = Math.min(...paires.map(vue));
  return melanger(paires.filter((p) => vue(p) === min), alea)[0];
}
export const clePaire = (p: Paire) => [...p].sort().join('/');

/** Les civils ont gagné, les infiltrés ont gagné, ou la partie continue. */
export function issue(joueurs: { role: Role; sorti: boolean }[]): Gagnant | null {
  const reste = joueurs.filter((j) => !j.sorti);
  if (reste.every((j) => j.role === 'civil')) return 'civils';
  return reste.filter((j) => j.role === 'civil').length <= 1 ? 'infiltres' : null;
}
/** Celui qui a le plus de voix, ou null en cas d'égalité. */
export function depouiller(voix: number[]): number | null {
  const n = new Map<number, number>();
  voix.forEach((v) => n.set(v, (n.get(v) ?? 0) + 1));
  const max = Math.max(0, ...n.values());
  const tete = [...n].filter(([, x]) => x === max);
  return tete.length === 1 ? tete[0][0] : null;
}

const norme = (t: string) => t.trim().toLowerCase().replaceAll('œ', 'oe').replaceAll('æ', 'ae').replaceAll('’', '\'')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(l'|(le|la|les|un|une|des|du) +)/, '').replace(/[^a-z0-9]/g, '');
/** Accents, majuscules et article ignorés. Une faute de frappe passe à partir de 4 lettres. */
export function motTrouve(essai: string, mot: string, autre: string) {
  const a = norme(essai);
  const b = norme(mot);
  if (a === b) return true;
  if (b.length < 4 || Math.abs(a.length - b.length) > 1 || a === norme(autre)) return false;
  let d = 0;
  while (d < Math.min(a.length, b.length) && a[d] === b[d]) d++;
  let f = 0;
  while (f < Math.min(a.length, b.length) - d && a[a.length - 1 - f] === b[b.length - 1 - f]) f++;
  if (d + f >= Math.max(a.length, b.length) - 1) return true;
  return a.length === b.length && d + f === a.length - 2 && a[d] === b[d + 1] && a[d + 1] === b[d];
}

export const aGagne = (role: Role, g: Gagnant) => (g === 'civils' ? role === 'civil' : g === 'infiltres' ? role !== 'civil' : role === 'white');
export const pointsDe = (g: Gagnant) => ({ civils: 1, infiltres: 2, white: 3 })[g];

// ------------------------------------------------------------- Partie sur un seul téléphone
export type JoueurPartie = { prenom: string; emoji: string; role: Role; sorti: boolean };
export type Partie = {
  reglages: Reglages;
  joueurs: JoueurPartie[];
  /** Mot des civils, puis celui des undercovers. */
  mots: Paire;
  phase: 'cartes' | 'commence' | 'debat' | 'vote' | 'secret' | 'urne' | 'devine' | 'sortie' | 'fin';
  /** À qui le téléphone est passé, pendant les cartes et le vote secret. */
  tour: number;
  neuf: boolean;
  finLe: number | null;
  commence: number;
  sorti: number | null;
  essai: string | null;
  voix: number[];
  gagnant: Gagnant | null;
};

export function distribuer(joueurs: { prenom: string; emoji: string }[], reglages: Reglages, paire: Paire, neuf = false, alea = Math.random): Partie {
  const r = regler(reglages, joueurs.length);
  const roles = melanger<Role>(joueurs.map((_, i) => (i < r.undercovers ? 'under' : r.white && i === r.undercovers ? 'white' : 'civil')), alea);
  return {
    reglages: r, mots: alea() < 0.5 ? paire : [paire[1], paire[0]], phase: 'cartes', tour: 0, neuf, finLe: null,
    joueurs: joueurs.map((j, i) => ({ prenom: j.prenom, emoji: j.emoji, role: roles[i], sorti: false })),
    commence: Math.floor(alea() * joueurs.length), sorti: null, essai: null, voix: [], gagnant: null,
  };
}
export const motDe = (p: Partie, i: number) => (p.joueurs[i].role === 'white' ? null : p.mots[p.joueurs[i].role === 'civil' ? 0 : 1]);
/** Les joueurs encore en jeu, par leur numéro. */
export const enJeu = (p: Partie) => p.joueurs.flatMap((j, i) => (j.sorti ? [] : [i]));

export const carteVue = (p: Partie): Partie => (p.tour + 1 < p.joueurs.length ? { ...p, tour: p.tour + 1 } : { ...p, phase: 'commence', tour: 0 });
export const debattre = (p: Partie, maintenant: number): Partie => ({ ...p, phase: 'debat', finLe: maintenant + p.reglages.minutes * 60e3, sorti: null, essai: null, voix: [], tour: 0 });
export const uneMinute = (p: Partie, maintenant: number): Partie => ({ ...p, finLe: Math.max(p.finLe ?? 0, maintenant) + 60e3 });
export const voterEnSecret = (p: Partie): Partie => ({ ...p, phase: 'secret', tour: 0, voix: [] });
export function voter(p: Partie, cible: number): Partie {
  const voix = [...p.voix, cible];
  return voix.length < enJeu(p).length ? { ...p, voix, tour: p.tour + 1 } : { ...p, voix, phase: 'urne' };
}
/** `qui` sort, ou personne en cas d'égalité. Mr. White a encore une chance. */
export function faireSortir(p: Partie, qui: number | null): Partie {
  if (qui === null) return { ...p, phase: 'sortie', sorti: null };
  const joueurs = p.joueurs.map((j, i) => (i === qui ? { ...j, sorti: true } : j));
  const white = joueurs[qui].role === 'white';
  return { ...p, joueurs, sorti: qui, phase: white ? 'devine' : 'sortie', gagnant: white ? null : issue(joueurs) };
}
export function deviner(p: Partie, essai: string): Partie {
  if (motTrouve(essai, ...p.mots)) return { ...p, essai, phase: 'fin', gagnant: 'white' };
  return { ...p, essai: essai.trim(), phase: 'sortie', gagnant: issue(p.joueurs) };
}
