/** Règles du Loup-Garou. En salon, les mêmes sont dans supabase/migrations (loup_garou, loup_garou_narrateur, puis loup_garou_roles) : un changement se fait aux deux endroits. */
export type Role = 'loup' | 'village' | 'voyante' | 'sorciere' | 'chasseur' | 'cupidon' | 'fille' | 'voleur'
  | 'salvateur' | 'ancien' | 'idiot' | 'bouc' | 'flute' | 'corbeau' | 'renard' | 'sauvage' | 'blanc' | 'colosse' | 'singe';
export type Pouvoir = Exclude<Role, 'loup' | 'village'>;
export type Gagnant = 'village' | 'loups' | 'amoureux' | 'flute' | 'blanc' | 'personne';
/** `narrateur` : en salon, la place de celui qui raconte ; sur un seul téléphone, son prénom. Null : personne, ou la voix du téléphone. */
export type Reglages = { loups: number; minutes: number; compte: 'gorgees' | 'points'; maire: boolean; narrateur: string | null } & Record<Pouvoir, boolean>;

export const MIN = 5;
/** Dans l'ordre où ils gardent leur place quand il manque des cartes. */
export const POUVOIRS: Pouvoir[] = ['voyante', 'sorciere', 'chasseur', 'cupidon', 'fille', 'salvateur', 'renard', 'corbeau', 'singe', 'ancien', 'colosse', 'idiot', 'bouc', 'sauvage', 'flute', 'voleur', 'blanc'];
/** Ceux qui se taisent quand le village a fait sortir son ancien. */
const PERDUS: Role[] = ['voyante', 'sorciere', 'chasseur', 'fille', 'salvateur', 'renard', 'corbeau', 'singe', 'ancien', 'colosse', 'idiot', 'bouc'];
export const estLoup = (r: Role | null) => r === 'loup' || r === 'blanc';
export const maxLoups = (n: number) => Math.max(1, Math.floor(n / 3));
/** Le livret officiel conseille un quart de loups au plus, à partir de 8 joueurs. */
export const conseil = (n: number) => ({ loups: n < 6 ? 1 : n < 12 ? 2 : n < 16 ? 3 : 4, voyante: true, sorciere: true, chasseur: n >= 6, cupidon: n >= 7, fille: n >= 8, voleur: false, maire: n >= 8,
  salvateur: false, ancien: false, idiot: false, bouc: false, flute: false, corbeau: false, renard: false, sauvage: false, blanc: false, colosse: false, singe: false });
const entre = (v: number, a: number, b: number) => Math.min(b, Math.max(a, Math.round(v) || a));
/** Il n'y a pas plus de pouvoirs que de cartes : les derniers de la liste sont retirés. Le voleur ajoute deux cartes, au milieu. Le loup blanc remplace un loup, et il lui faut une meute. */
export const regler = (r: Reglages, n: number): Reglages => {
  const loups = entre(r.loups, 1, maxLoups(n));
  let place = n - loups + (r.voleur ? 1 : 0);
  const q = { ...r, loups, minutes: entre(r.minutes, 1, 10), voleur: !!r.voleur, blanc: !!r.blanc && loups > 1, maire: !!r.maire, narrateur: r.narrateur ?? null };
  for (const k of POUVOIRS) if (k !== 'voleur' && k !== 'blanc') { q[k] = !!r[k] && place > 0; if (q[k]) place--; }
  return q;
};
/** Les cartes distribuées, moins le voleur et le milieu. */
export const villageois = (r: Reglages, n: number) => n + (r.voleur ? 2 : 0) - r.loups - POUVOIRS.filter((k) => r[k] && k !== 'blanc').length;

type Issue = { id: string; role: Role; sorti: boolean };
/** Dans l'ordre : la flûte gagne si tous les autres sont charmés, un couple loup et villageois bloque les autres camps jusqu'à n'être plus que deux,
 *  le loup blanc gagne dans les deux derniers. Tant qu'il est là, la meute ne gagne pas au nombre, sauf s'il ne reste que des loups. */
export function issue(joueurs: Issue[], amour: string[] | null, charmes: string[] = []): Gagnant | null {
  const la = joueurs.filter((j) => !j.sorti);
  const loups = la.filter((j) => estLoup(j.role)).length;
  const la2 = (r: Role) => la.some((j) => j.role === r);
  if (!la.length) return 'personne';
  if (la2('flute') && la.every((j) => j.role === 'flute' || charmes.includes(j.id))) return 'flute';
  const couple = la.filter((j) => amour?.includes(j.id));
  if (couple.length === 2 && couple.filter((j) => estLoup(j.role)).length === 1) return la.length === 2 ? 'amoureux' : null;
  if (la2('blanc') && la.length <= 2) return 'blanc';
  return loups === 0 ? 'village' : loups === la.length || (!la2('blanc') && loups >= la.length - loups) ? 'loups' : null;
}
export const aGagne = (j: { id: string; role: Role }, g: Gagnant, amour: string[] | null) =>
  g === 'loups' ? j.role === 'loup' : g === 'village' ? !estLoup(j.role) && j.role !== 'flute' : g === 'flute' || g === 'blanc' ? j.role === g : g === 'amoureux' ? !!amour?.includes(j.id) : false;
export const pointsDe = (g: Gagnant) => ({ village: 1, loups: 2, amoureux: 3, flute: 3, blanc: 3, personne: 0 })[g];

// ------------------------------------------------------------- Partie sur un seul téléphone
export type Joueur = { id: string; prenom: string; emoji: string; role: Role; sorti: boolean };
/** Les moments de la nuit, dans l'ordre où la voix les appelle. */
export type Moment = 'fermer' | 'voleur' | 'cupidon' | 'amoureux' | 'sauvage' | 'voyante' | 'carte' | 'renard' | 'flair' | 'salvateur' | 'loups' | 'blanc' | 'sorciere' | 'flute' | 'charmes' | 'corbeau' | 'singe' | 'lever';
export type Partie = {
  reglages: Reglages;
  joueurs: Joueur[];
  phase: 'cartes' | 'nuit' | 'matin' | 'chasse' | 'tir' | 'election' | 'mairie' | 'corbeau' | 'debat' | 'vote' | 'sortie' | 'succession' | 'bouc' | 'fin';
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
} & Plus;
/** Ce que gardent les onze rôles ajoutés ensuite. Une partie commencée avant n'a pas ces champs : `completer` les ajoute. */
type Plus = {
  /** Cette nuit : le protégé du salvateur, le loup que le loup blanc écarte, le singe savant tombé sur un loup, l'ancien qui a tenu bon. */
  protege: string | null;
  blanc: string | null;
  pris: string | null;
  tenu: string | null;
  /** Le protégé de la nuit d'avant : jamais le même deux fois de suite. */
  avant: string | null;
  /** Celui que le corbeau désigne : deux voix d'avance au prochain vote. */
  corbeau: string | null;
  charmes: string[];
  modele: string | null;
  /** Les trois joueurs que le renard flaire cette nuit. */
  trio: string[];
  /** Les cartes que le singe savant retourne cette nuit. */
  retournees: string[];
  /** Le renard sans flair, l'ancien déjà attaqué, l'idiot gracié, le singe savant qui a joué. */
  uses: Role[];
  /** Le village a fait sortir son ancien : ses rôles n'ont plus de pouvoir. */
  perdu: boolean;
  /** Le bouc émissaire qui doit encore choisir qui vote demain, puis son choix et le jour où il compte. */
  bouc: string | null;
  votants: { tour: number; qui: string[] } | null;
  /** Ce que tout le monde apprend avec la dernière sortie. */
  dit: Dit;
};
export type Dit = { colosse?: string; idiot?: string; bouc?: string; memoire?: boolean };
const PLUS: Plus = { protege: null, blanc: null, pris: null, tenu: null, avant: null, corbeau: null, charmes: [], modele: null, trio: [], retournees: [], uses: [], perdu: false, bouc: null, votants: null, dit: {} };
export const completer = (p: Partie): Partie => ({ ...PLUS, ...p, narrateur: p.narrateur ?? null, milieu: p.milieu ?? [], maire: p.maire ?? null });

function melanger<T>(t: T[], alea: () => number) {
  const m = [...t];
  for (let i = m.length - 1; i > 0; i--) { const k = Math.floor(alea() * (i + 1)); [m[i], m[k]] = [m[k], m[i]]; }
  return m;
}
export function distribuer(tous: { prenom: string; emoji: string }[], reglages: Reglages, alea = Math.random): Partie {
  const narrateur = tous.find((j) => j.prenom === reglages.narrateur) ?? null;
  const gens = tous.filter((j) => j !== narrateur);
  const r = regler(reglages, gens.length);
  const cartes: Role[] = [...Array<Role>(r.loups).fill('loup'), ...POUVOIRS.filter((k) => r[k] && k !== 'voleur' && k !== 'blanc')];
  if (r.blanc) cartes[0] = 'blanc';
  while (cartes.length < gens.length + (r.voleur ? 1 : 0)) cartes.push('village');
  // Le voleur est toujours en jeu. Deux des autres cartes restent au milieu.
  const melange = melanger(cartes, alea);
  const milieu = r.voleur ? melange.splice(0, 2) : [];
  const roles = r.voleur ? melanger([...melange, 'voleur' as Role], alea) : melange;
  return {
    ...PLUS, reglages: r, narrateur, milieu, maire: null, joueurs: gens.map((j, i) => ({ id: String(i), prenom: j.prenom, emoji: j.emoji, role: roles[i], sorti: false })),
    phase: 'cartes', rang: 0, tour: 0, moment: 'fermer', jour: false, finLe: null, amour: null, vue: null, victime: null, poison: null, vie: true, mort: true, sortis: [], tireur: null, gagnant: null,
  };
}
export const enJeu = (p: Partie) => p.joueurs.filter((j) => !j.sorti);
const nuit = (p: Partie): Partie => ({ ...p, phase: 'nuit', tour: p.tour + 1, moment: 'fermer', jour: false, vue: null, victime: null, poison: null, sortis: [], finLe: null,
  avant: p.protege, protege: null, blanc: null, pris: null, tenu: null, corbeau: null, trio: [], retournees: [], bouc: null, dit: {} });
export const carteVue = (p: Partie): Partie => (p.rang + 1 < p.joueurs.length ? { ...p, rang: p.rang + 1 } : nuit(p));

/** Un rôle resté au milieu est appelé quand même : sinon, tout le monde saurait qu'il manque. La sorcière est appelée même sans potion. */
export const auMilieu = (p: Partie, r: Role) => p.milieu.includes(r) && !enJeu(p).some((j) => j.role === r);
const ORDRE: Moment[] = ['fermer', 'voleur', 'cupidon', 'amoureux', 'sauvage', 'voyante', 'carte', 'renard', 'flair', 'salvateur', 'loups', 'blanc', 'sorciere', 'flute', 'charmes', 'corbeau', 'singe', 'lever'];
function appele(p: Partie, m: Moment) {
  const la = (r: Role) => p.milieu.includes(r) || enJeu(p).some((j) => j.role === r);
  if (m === 'voleur') return p.tour === 1 && p.reglages.voleur;
  if (m === 'cupidon' || m === 'amoureux') return p.tour === 1 && la('cupidon');
  if (m === 'carte') return !!p.vue;
  if (m === 'flair') return p.trio.length > 0;
  if (m === 'charmes') return la('flute');
  if (m === 'sauvage') return p.tour === 1 && la(m);
  if (m === 'blanc') return p.tour % 2 === 0 && la(m);
  if (m === 'fermer' || m === 'loups' || m === 'lever') return true;
  if (p.perdu && PERDUS.includes(m)) return false;
  return la(m) && !(m === 'singe' && p.uses.includes(m) && !p.retournees.length);
}
/** Le rôle appelé juste avant : c'est lui qu'on endort. */
export const precedent = (p: Partie) => ORDRE.slice(0, ORDRE.indexOf(p.moment)).filter((m) => m !== 'carte' && m !== 'flair' && appele(p, m)).pop();
/** Le voleur doit prendre un loup si les deux cartes en sont, ou s'il n'y en a aucun en jeu. */
export const oblige = (p: Partie) => p.milieu.some(estLoup) && (p.milieu.every(estLoup) || !enJeu(p).some((j) => estLoup(j.role)));
/** Le voleur prend une des deux cartes, ou garde la sienne (null). */
export function voler(p: Partie, carte: 0 | 1 | null): Partie {
  const k = carte === null && oblige(p) ? p.milieu.findIndex(estLoup) : carte;
  const role = k === null ? 'village' : p.milieu[k];
  return suivant({ ...p, joueurs: p.joueurs.map((j) => (j.role === 'voleur' ? { ...j, role } : j)), milieu: k === null ? p.milieu : p.milieu.map((r, i) => (i === k ? 'voleur' : r)) });
}
/** Passe au moment suivant de la nuit, avec ce qui vient d'être choisi. Après le dernier, c'est le matin. */
export function suivant(p: Partie, choix: Partial<Pick<Partie, 'amour' | 'vue' | 'victime' | 'poison' | 'vie' | 'mort' | 'protege' | 'blanc' | 'pris' | 'corbeau' | 'charmes' | 'modele' | 'trio' | 'retournees' | 'uses'>> = {}, alea = Math.random): Partie {
  const q = { ...p, ...choix };
  const apres = ORDRE.slice(ORDRE.indexOf(q.moment) + 1).find((m) => appele(q, m));
  return apres ? { ...q, moment: apres } : matin({ ...q, jour: true }, alea);
}
/** Ce que le renard sent : au moins un loup parmi les trois. Sinon, il perd son flair. */
export const sent = (p: Partie) => p.trio.some((id) => estLoup(p.joueurs.find((j) => j.id === id)!.role));
/** Ce que la nuit a décidé, tous rôles confondus. */
function matin(p: Partie, alea: () => number): Partie {
  const role = (id: string | null) => p.joueurs.find((j) => j.id === id)?.role;
  const r = role(p.victime);
  let q = p;
  let victime = p.victime;
  let emporte: string | null = null;
  // La protection du salvateur ne vaut pas pour la petite fille.
  if (victime && victime === p.protege && r !== 'fille') victime = null;
  else if (r === 'ancien' && !p.uses.includes('ancien') && !p.perdu) {
    q = { ...q, uses: [...p.uses, 'ancien'], tenu: victime === p.poison ? null : victime };
    victime = null;
  } else if (r === 'colosse' && !p.perdu) {
    const loups = enJeu(p).filter((j) => estLoup(j.role));
    emporte = loups[Math.floor(alea() * loups.length)]?.id ?? null;
  }
  const memoire = !p.perdu && role(p.poison) === 'ancien';
  return sortir({ ...q, perdu: p.perdu || memoire }, [victime, emporte, p.blanc, p.poison, p.pris].filter((x) => x !== null), 'matin', { ...(emporte && { colosse: emporte }), ...(memoire && { memoire }) });
}
/** Fait sortir des joueurs, et leur amoureux avec eux. Si le chasseur en fait partie, il tire avant qu'on compte les camps. */
function sortir(p: Partie, qui: string[], phase: Partie['phase'], dit: Dit = {}): Partie {
  // L'ancien sort par la main du village (le matin, le poison est déjà compté).
  const memoire = phase !== 'matin' && !p.perdu && p.joueurs.some((j) => qui.includes(j.id) && j.role === 'ancien' && !j.sorti);
  const perdu = p.perdu || memoire;
  const tous = new Set(p.amour?.some((x) => qui.includes(x)) ? [...qui, ...p.amour] : qui);
  const sortis = [...tous].filter((id) => p.joueurs.some((j) => j.id === id && !j.sorti));
  const partis = p.joueurs.map((j) => (tous.has(j.id) ? { ...j, sorti: true } : j));
  // Le modèle de l'enfant sauvage n'est plus là : il rejoint les loups.
  const seul = partis.find((j) => j.id === p.modele)?.sorti;
  const joueurs = partis.map((j) => (seul && j.role === 'sauvage' && !j.sorti ? { ...j, role: 'loup' as Role } : j));
  const tireur = (!perdu && joueurs.some((j) => !j.sorti) && joueurs.find((j) => sortis.includes(j.id) && j.role === 'chasseur')?.id) || null;
  return { ...p, joueurs, sortis, tireur, phase, perdu, dit: memoire ? { ...dit, memoire } : dit, gagnant: tireur ? null : issue(joueurs, p.amour, p.charmes) };
}
export const gracie = (p: Partie, j: Joueur) => j.role === 'idiot' && p.uses.includes('idiot');
/** Le village a choisi. L'idiot est gracié une fois : il reste, mais ne vote plus. */
export function voter(p: Partie, qui: string | null): Partie {
  if (qui === null) return nuit(p);
  const j = p.joueurs.find((x) => x.id === qui)!;
  if (j.role === 'idiot' && !p.perdu && !gracie(p, j)) return { ...p, phase: 'sortie', uses: [...p.uses, 'idiot'], sortis: [], tireur: null, gagnant: null, dit: { idiot: qui }, maire: p.maire === qui ? null : p.maire };
  return sortir(p, [qui], 'sortie');
}
/** Le bouc émissaire encore là : il paie pour les ex æquo. */
export const boucDe = (p: Partie) => (p.perdu ? undefined : enJeu(p).find((j) => j.role === 'bouc'));
export const payer = (p: Partie): Partie => { const b = boucDe(p)!; return { ...sortir({ ...p, bouc: b.id }, [b.id], 'sortie', { bouc: b.id }) }; };
/** Le bouc émissaire désigne ceux qui voteront demain. */
export const designer = (p: Partie, qui: string[]): Partie => nuit({ ...p, votants: { tour: p.tour + 1, qui } });
/** Ceux qui votent aujourd'hui. */
export const votants = (p: Partie) => enJeu(p).filter((j) => !gracie(p, j) && (p.votants?.tour !== p.tour || p.votants.qui.includes(j.id)));
export const tirer = (p: Partie, qui: string): Partie => sortir(p, [qui], 'tir');
/** Après une sortie : le résultat, le tir du chasseur, le débat ou la nuit. */
export function apres(p: Partie, maintenant: number): Partie {
  if (p.gagnant) return { ...p, phase: 'fin' };
  if (p.tireur) return { ...p, phase: 'chasse' };
  if (p.maire && p.joueurs.find((j) => j.id === p.maire)?.sorti) return { ...p, phase: 'succession' };
  if (p.bouc) return { ...p, phase: 'bouc' };
  if (p.jour && p.reglages.maire && !p.maire) return { ...p, phase: 'election', sortis: [] };
  if (p.jour && p.phase !== 'corbeau' && enJeu(p).some((j) => j.id === p.corbeau)) return { ...p, phase: 'corbeau', sortis: [] };
  return p.jour ? { ...p, phase: 'debat', jour: false, sortis: [], finLe: maintenant + p.reglages.minutes * 60e3 } : nuit(p);
}
export const uneMinute = (p: Partie, maintenant: number): Partie => ({ ...p, finLe: Math.max(p.finLe ?? 0, maintenant) + 60e3 });
/** Le village élit son maire, ou le maire sorti choisit la suite. */
export const elire = (p: Partie, qui: string, maintenant: number): Partie => (p.phase === 'election' ? { ...p, maire: qui, phase: 'mairie' } : apres({ ...p, maire: qui }, maintenant));
/** Ce que chacun sait des loups qui restent. Avec le voleur ou l'enfant sauvage, personne ne sait combien sont en jeu. */
export const loupsConnus = (p: Partie) => (p.reglages.voleur || p.reglages.sauvage ? null : enJeu(p).filter((j) => estLoup(j.role)).length);
