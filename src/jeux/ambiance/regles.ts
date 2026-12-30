/**
 * Les règles de Je n'ai jamais, Tu préfères et Action ou vérité, sans écran ni réseau. Elles font tourner la partie sur un seul téléphone.
 * En salon, les mêmes règles sont dans la base (supabase/migrations/…_ambiance.sql), qui garde les réponses secrètes.
 */
import { melanger } from '../undercover/regles';
import type { NomJeu } from '../catalogue';

export type CleJeu = 'jamais' | 'preferes' | 'action';
export type Genre = 'jamais' | 'prefere' | 'verite' | 'action';
export type Niveau = 'soft' | 'hard' | 'mixte';
/** `n` : le nombre de phrases, ou de tours par joueur dans Action ou vérité. */
export type Reglages = { niveau: Niveau; n: number; montrer: boolean; compte: 'gorgees' | 'points' };
/** `oui` et `non` : Je n'ai jamais. `a` et `b` : le haut et le bas de Tu préfères. */
export type Reponse = 'oui' | 'non' | 'a' | 'b' | 'passe';
/** `score` : « Je l'ai fait », fois avec la majorité, ou points d'Action ou vérité. Nul en salon si les prénoms restent cachés. */
export type JoueurAmbiance = {
  id: string; prenom: string; emoji: string; parti: boolean; reponse: Reponse | null; score: number | null; gorgees: number | null; actions: number; verites: number; refus: number;
};
/** Ce qu'on voit de la partie. Le serveur envoie la même chose en salon. */
export type Table<J extends JoueurAmbiance = JoueurAmbiance> = {
  jeu: CleJeu;
  reglages: Reglages;
  phase: 'question' | 'resultat' | 'choix' | 'phrase' | 'refus' | 'fin';
  /** Augmente à chaque étape : un bouton touché deux fois ne joue pas deux fois. */
  coup: number;
  numero: number;
  total: number;
  /** Phrases dont on a vu les réponses, ou tours joués. */
  jouees: number;
  genre: Genre | null;
  texte: string | null;
  texte_b: string | null;
  /** Action ou vérité : à qui de jouer, qui la phrase nomme, et si on a déjà changé de phrase. */
  joueur: string | null;
  cite: string | null;
  change: boolean;
  joueurs: J[];
};
export type Partie = Table<JoueurAmbiance & { score: number; gorgees: number }> & { file: string[] };
export type Phrase = { cle: string; texte: string; texte_b: string };
/** Donne une phrase. `seul` : une phrase qui ne nomme personne. */
export type Tirage = (genre: Genre, niveau: Niveau, seul?: boolean) => Phrase;

export const MIN = 3;
export const NOMS: Record<CleJeu, NomJeu> = { jamais: 'Je n’ai jamais', preferes: 'Tu préfères', action: 'Action ou vérité' };
export const bornes = (jeu: CleJeu) => (jeu === 'action' ? { min: 1, max: 10, pas: 1, conseil: 3 } : { min: 5, max: 30, pas: 5, conseil: 15 });

export function regler(jeu: CleJeu, r: Partial<Reglages>): Reglages {
  const { min, max, pas, conseil } = bornes(jeu);
  return { niveau: r.niveau ?? 'soft', n: Math.min(max, Math.max(min, Math.round((r.n ?? conseil) / pas) * pas)), montrer: jeu !== 'jamais' || (r.montrer ?? true), compte: r.compte ?? 'gorgees' };
}

const voyelle = (prenom: string) => /^[aeiouyàâéèêëîïôûh]/i.test(prenom);
export const de = (prenom: string) => (voyelle(prenom) ? `d’${prenom}` : `de ${prenom}`);
/** Met un prénom à la place de {autre} : « de Léa », mais « d'Inès ». */
export const nommer = (texte: string, prenom: string) => texte.replace(/(^|\s)de \{autre\}/g, (_, avant: string) => avant + de(prenom)).replaceAll('{autre}', () => prenom);

/** Une phrase pas encore vue au hasard, sinon la plus ancienne. */
export function choisir(liste: Phrase[], vues: Record<string, number>, hasard = Math.random): Phrase {
  const neuves = liste.filter((p) => !vues[p.cle]);
  if (neuves.length) return neuves[Math.floor(hasard() * neuves.length)];
  return liste.reduce((a, b) => (vues[b.cle] < vues[a.cle] ? b : a));
}

const la = <J extends { parti: boolean }>(joueurs: J[]) => joueurs.filter((j) => !j.parti);
export const camps = (joueurs: { id: string; reponse: Reponse | null }[]) => ({ a: joueurs.filter((j) => j.reponse === 'a'), b: joueurs.filter((j) => j.reponse === 'b') });
/** Tu préfères : qui boit et qui est avec la majorité. Avec un seul choix, il n'y a pas de majorité. */
export function depouiller<J extends { id: string; reponse: Reponse | null }>(joueurs: J[]): { boivent: J[]; majorite: J[] } {
  const a = joueurs.filter((j) => j.reponse === 'a');
  const b = joueurs.filter((j) => j.reponse === 'b');
  if (a.length + b.length < 2) return { boivent: [], majorite: [] };
  if (a.length === b.length) return { boivent: [...a, ...b], majorite: [] };
  return a.length > b.length ? { boivent: b, majorite: a } : { boivent: a, majorite: b };
}
export function gagnants<J extends JoueurAmbiance>(jeu: CleJeu, joueurs: J[]): J[] {
  if (jeu === 'jamais') return [];
  const max = Math.max(0, ...la(joueurs).map((j) => j.score ?? 0));
  return max ? la(joueurs).filter((j) => j.score === max) : [];
}

// ------------------------------------------------------------- Un seul téléphone
function poser(p: Partie, genre: Genre, tirage: Tirage, seul = false, hasard = Math.random): Partie {
  const f = tirage(genre, p.reglages.niveau, seul);
  const autres = la(p.joueurs).filter((j) => j.id !== p.joueur);
  const cite = f.texte.includes('{autre}') ? autres[Math.floor(hasard() * autres.length)] : null;
  return { ...p, genre, texte: nommer(f.texte, cite?.prenom ?? ''), texte_b: f.texte_b, cite: cite?.id ?? null };
}
const demander = (p: Partie, numero: number, tirage: Tirage) =>
  poser({ ...p, phase: 'question', coup: p.coup + 1, numero, joueurs: p.joueurs.map((j) => ({ ...j, reponse: null })) }, p.jeu === 'jamais' ? 'jamais' : 'prefere', tirage);
export const terminer = (p: Partie): Partie => ({ ...p, phase: 'fin', coup: p.coup + 1 });

function tourner(p: Partie): Partie {
  const [joueur, ...file] = p.file;
  if (!joueur) return terminer(p);
  return { ...p, phase: 'choix', coup: p.coup + 1, numero: p.jouees + 1, total: p.jouees + p.file.length, joueur, file, genre: null, texte: null, texte_b: null, cite: null, change: false };
}
/** Chacun passe une fois par tour, dans le désordre, et jamais deux fois de suite. */
export function ordre(ids: string[], tours: number): string[] {
  const tous: string[] = [];
  for (let i = 0; i < tours; i++) {
    const t = melanger(ids);
    if (t.length > 1 && t[0] === tous.at(-1)) t.push(t.shift()!);
    tous.push(...t);
  }
  return tous;
}

export function distribuer(jeu: CleJeu, joueurs: { prenom: string; emoji: string }[], reglages: Reglages, tirage: Tirage): Partie {
  const file = jeu === 'action' ? ordre(joueurs.map((_, i) => `j${i}`), reglages.n) : [];
  const p: Partie = {
    jeu, reglages, phase: 'question', coup: 0, numero: 1, total: file.length || reglages.n, jouees: 0, genre: null, texte: null, texte_b: null, joueur: null, cite: null, change: false, file,
    joueurs: joueurs.map(({ prenom, emoji }, i) => ({ id: `j${i}`, prenom, emoji, parti: false, reponse: null, score: 0, gorgees: 0, actions: 0, verites: 0, refus: 0 })),
  };
  return jeu === 'action' ? tourner(p) : demander(p, 1, tirage);
}

/** Note la réponse d'un joueur. La même réponse une deuxième fois l'enlève. */
export const noter = (p: Partie, id: string, reponse: Reponse): Partie => ({ ...p, joueurs: p.joueurs.map((j) => (j.id === id ? { ...j, reponse: j.reponse === reponse ? null : reponse } : j)) });
/** Tu préfères : on a montré du doigt, il reste à noter les choix. */
export const reveler = (p: Partie): Partie => (p.phase === 'question' ? { ...p, phase: 'resultat', coup: p.coup + 1 } : p);
/** Compte les réponses notées, puis passe à la phrase suivante ou à la fin. */
export function suivre(p: Partie, tirage: Tirage): Partie {
  const g = p.reglages.compte === 'gorgees' ? 1 : 0;
  const oui = p.joueurs.filter((j) => j.reponse === 'oui');
  const { boivent, majorite } = p.jeu === 'jamais' ? { boivent: oui, majorite: oui } : depouiller(p.joueurs);
  const q: Partie = { ...p, jouees: p.jouees + 1, joueurs: p.joueurs.map((j) => ({ ...j, score: j.score + +majorite.includes(j), gorgees: j.gorgees + (boivent.includes(j) ? g : 0) })) };
  return q.numero >= q.total ? terminer(q) : demander(q, q.numero + 1, tirage);
}
export const changer = (p: Partie, tirage: Tirage): Partie => demander(p, p.numero, tirage);

export type Coup = 'action' | 'verite' | 'fait' | 'refuse' | 'changer' | 'contre' | 'suite';
/** Action ou vérité. `contre` : la personne que la phrase nomme n'est pas d'accord. */
export function jouer(p: Partie, coup: Coup, tirage: Tirage): Partie {
  const plus = (x: (j: Partie['joueurs'][number]) => Partial<Partie['joueurs'][number]>) => p.joueurs.map((j) => (j.id === p.joueur ? { ...j, ...x(j) } : j));
  if (p.phase === 'choix' && (coup === 'action' || coup === 'verite')) return poser({ ...p, phase: 'phrase', coup: p.coup + 1 }, coup, tirage);
  if (p.phase === 'refus' && coup === 'suite') return tourner(p);
  if (p.phase !== 'phrase' || !p.genre) return p;
  const defi = p.genre === 'action' ? 1 : 0;
  if (coup === 'fait') return tourner({ ...p, jouees: p.jouees + 1, joueurs: plus((j) => ({ score: j.score + 1 + defi, actions: j.actions + defi, verites: j.verites + 1 - defi })) });
  if (coup === 'refuse') return { ...p, phase: 'refus', coup: p.coup + 1, jouees: p.jouees + 1, joueurs: plus((j) => ({ refus: j.refus + 1, gorgees: j.gorgees + (p.reglages.compte === 'gorgees' ? 1 : 0) })) };
  if (coup === 'changer' && !p.change) return poser({ ...p, change: true, coup: p.coup + 1 }, p.genre, tirage);
  if (coup === 'contre' && p.cite) return poser({ ...p, coup: p.coup + 1 }, p.genre, tirage, true);
  return p;
}
