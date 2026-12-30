import type { SupabaseClient } from '@supabase/supabase-js';
import type { CleJeu, JoueurAmbiance, Reglages as ReglagesAmbiance, Table as TableAmbiance } from '../jeux/ambiance/regles';
import type { Dit as DitLoup, Gagnant as GagnantLoup, Reglages as ReglagesLoup, Role as RoleLoup } from '../jeux/loupgarou/regles';
import type { Reglages as ReglagesPurple, JoueurPurple, Table } from '../jeux/purple/regles';
import type { Gagnant, Reglages, Role } from '../jeux/undercover/regles';
import { local } from './local';

/** Le seul fichier qui parle à Supabase. Il n'est chargé qu'au premier besoin de réseau. */
const URL_ = import.meta.env.VITE_SUPABASE_URL as string;
const CLE = import.meta.env.VITE_SUPABASE_CLE as string;

export class Erreur extends Error {
  constructor(public code: string) { super(code); }
}

let promesse: Promise<SupabaseClient> | undefined;
export function client() {
  promesse ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(URL_, CLE, { auth: { flowType: 'implicit', storageKey: 'glaglagames-session' } }));
  promesse.catch(() => { promesse = undefined; });
  return promesse;
}
export const sessionGardee = () => {
  try { return localStorage.getItem('glaglagames-session') !== null; } catch { return false; }
};

function traduire(e: { message?: string; code?: string; status?: number; name?: string }): Erreur {
  if (/fetch|network|load failed|abort/i.test(e.message ?? '') || e.name === 'AuthRetryableFetchError') return new Erreur('reseau');
  const connu = /^(pas_hote|pas_assez|refuse|trop_essais|non_connecte)$/.exec(e.message ?? '');
  return new Erreur(connu?.[1] ?? e.code ?? 'inconnue');
}

let ouverture: Promise<string> | undefined;
/** Une session suffit pour jouer : sans compte, on en ouvre une d'invité. */
export function session(): Promise<string> {
  ouverture ??= (async () => {
    const c = await client();
    const { data } = await c.auth.getSession();
    if (data.session) return data.session.user.id;
    const r = await c.auth.signInAnonymously();
    if (r.error || !r.data.user) throw traduire(r.error ?? {});
    return r.data.user.id;
  })().finally(() => { ouverture = undefined; });
  return ouverture;
}

async function appeler<T>(nom: string, arguments_: Record<string, unknown> = {}): Promise<T> {
  let id: string;
  try { id = await session(); } catch (e) { throw e instanceof Erreur ? e : traduire(e as Error); }
  void id;
  const { data, error } = await (await client()).rpc(nom, arguments_);
  if (error) throw traduire(error);
  return data as T;
}
const moi = () => { const { prenom, emoji } = local.lire(); return { p_prenom: prenom, p_emoji: emoji }; };

// ------------------------------------------------------------- Salons
export type Place = { id: string; prenom: string; emoji: string; photo: string | null; photo_masquee: boolean; avec_telephone: boolean; hote: boolean; moi: boolean };
export type Salon = { id: string; code: string; jeu: string; statut: 'attente' | 'en_cours' | 'ferme'; version: number; je_suis_hote: boolean; hote_absent: boolean; places: Place[]; partie: PartieSalon | null; purple?: PurpleSalon | null; loup?: LoupSalon | null; ambiance?: AmbianceSalon | null };
export type Entree = 'ok' | 'introuvable' | 'ferme' | 'plein' | 'en_cours' | 'trop_essais' | `meme_prenom:${string}`;

export const creerSalon = (jeu: string) => appeler<string>('creer_salon', { ...moi(), p_jeu: jeu });
export const rejoindreSalon = (code: string, confirme = false, qui = moi()) => appeler<Entree>('rejoindre_salon', { p_code: code, ...qui, p_confirme: confirme });
export const lireSalon = (code: string) => appeler<Salon | null>('lire_salon', { p_code: code });
export const signeDeVie = (salon: string) => appeler<void>('signe_de_vie', { p_salon: salon });
export const quitterSalon = (salon: string) => appeler<void>('quitter_salon', { p_salon: salon });
export const choisirJeu = (salon: string, jeu: string) => appeler<void>('choisir_jeu', { p_salon: salon, p_jeu: jeu });
export const ajouterPlace = (salon: string, prenom: string, emoji: string) => appeler<'ok' | 'plein' | 'meme_prenom'>('ajouter_place', { p_salon: salon, p_prenom: prenom, p_emoji: emoji });
export const retirerPlace = (place: string) => appeler<void>('retirer_place', { p_place: place });
export const donnerHote = (place: string) => appeler<void>('donner_hote', { p_place: place });
export const reprendreHote = (salon: string) => appeler<boolean>('reprendre_hote', { p_salon: salon });
export const masquerPhoto = (place: string, masquee: boolean) => appeler<void>('masquer_photo', { p_place: place, p_masquee: masquee });
export const signaler = (place: string, motif: string) => appeler<void>('signaler', { p_place: place, p_motif: motif });

// ------------------------------------------------------------- Undercover
export type JoueurSalon = { id: string; prenom: string; emoji: string; vu: boolean; a_vote: boolean; sorti: boolean; parti: boolean; demande: boolean; score: number; role: Role | null };
export type CarteSalon = { place: string; white: boolean; mot: string | null; demande: boolean };
/** Ce que ce téléphone a le droit de savoir de la partie. `reste` : millisecondes avant la fin du temps. */
export type PartieSalon = {
  id: string; donne: number; tour: number; phase: 'cartes' | 'commence' | 'debat' | 'vote' | 'devine' | 'sortie' | 'fin'; reglages: Reglages; reste: number | null;
  commence: string; sorti: string | null; egaux: string[] | null; essai: string | null; gagnant: Gagnant | null; infiltres: number | null; mots: [string, string] | null;
  joueurs: JoueurSalon[]; cartes: CarteSalon[];
};
export const undercover = {
  lancer: (salon: string, reglages: Reglages) => appeler<void>('undercover_lancer', { p_salon: salon, p_reglages: reglages }),
  vu: (place: string) => appeler<void>('undercover_vu', { p_place: place }),
  demander: (place: string) => appeler<void>('undercover_demander', { p_place: place }),
  garder: (salon: string) => appeler<void>('undercover_garder', { p_salon: salon }),
  changer: (salon: string, donne: number) => appeler<void>('undercover_changer', { p_salon: salon, p_donne: donne }),
  avancer: (salon: string, vers: 'commence' | 'debat' | 'vote' | 'depouiller' | 'passer' | 'fin') => appeler<void>('undercover_avancer', { p_salon: salon, p_vers: vers }),
  minute: (salon: string) => appeler<void>('undercover_minute', { p_salon: salon }),
  voter: (place: string, cible: string) => appeler<void>('undercover_voter', { p_place: place, p_cible: cible }),
  deviner: (place: string, mot: string) => appeler<void>('undercover_deviner', { p_place: place, p_mot: mot }),
  temps: (salon: string) => appeler<void>('undercover_temps', { p_salon: salon }),
};

// ------------------------------------------------------------- Purple
/** `reste` : millisecondes avant que l'hôte puisse passer le tour. `ici` : ce téléphone tient la place. `comptee` : la partie compte pour les profils. */
export type PurpleSalon = Omit<Table, 'joueurs'> & { id: string; reste: number | null; comptee: boolean; joueurs: (JoueurPurple & { ici: boolean })[] };
export const purple = {
  lancer: (salon: string, reglages: ReglagesPurple) => appeler<void>('purple_lancer', { p_salon: salon, p_reglages: reglages }),
  jouer: (place: string, coup: number, action: string) => appeler<void>('purple_jouer', { p_place: place, p_coup: coup, p_action: action }),
  sauter: (salon: string, coup: number) => appeler<void>('purple_sauter', { p_salon: salon, p_coup: coup }),
  terminer: (salon: string) => appeler<void>('purple_terminer', { p_salon: salon }),
};

// ------------------------------------------------------------- Loup-Garou
export type JoueurLoup = { id: string; prenom: string; emoji: string; vu: boolean; a_vote: boolean; sorti: boolean; parti: boolean; score: number; role: RoleLoup | null; /** Son choix de la nuit, visible du seul narrateur. */ cible: string | null;
  /** Faux : l'idiot gracié, ou ceux que le bouc émissaire a écartés aujourd'hui. */ vote: boolean;
  /** Pour le narrateur : le protégé d'hier ou le modèle, ce que flaire le renard, les cartes du singe savant. */ lien: string | null; trio: string[] | null; flair: boolean | null; vus: string[] | null; pouvoir: boolean | null };
/** La carte d'un joueur tenu par ce téléphone. `meute` : les autres loups. `vus` : ce que la voyante a vu. `amour` : son amoureux. `victime` : ce que voit la sorcière. `epie` : ce que la petite fille a vu, vide si les loups l'ont trouvée. `milieu` : ce que voit le voleur, `oblige` s'il doit prendre un loup. */
export type CarteLoup = {
  place: string; role: RoleLoup; cible: string | null; fait: boolean; meute: { id: string; cible: string | null }[] | null; vus: { id: string; role: RoleLoup }[];
  amour: string | null; vie: boolean; mort: boolean; victime: string | null; epie: string[] | null; milieu: RoleLoup[] | null; oblige: boolean;
  /** `epie` : les deux joueurs de la petite fille, ou les trois du renard, et ce qu'il a senti (`flair`). `lien` : le dernier protégé du salvateur, ou le modèle. */
  flair: boolean | null; pouvoir: boolean; lien: string | null;
  /** L'enfant sauvage vient de devenir loup. L'ancien a tenu bon cette nuit. */
  mue: boolean; tenu: boolean;
  /** Ceux que le joueur de flûte tient. `charme` : je suis sous le charme, avec ces joueurs. `neuf` : depuis cette nuit. */
  charmes: string[] | null; charme: string[] | null; neuf: boolean;
};
export type PhaseLoup = 'cartes' | 'nuit' | 'nuit2' | 'recit' | 'matin' | 'chasse' | 'tir' | 'election' | 'mairie' | 'corbeau' | 'debat' | 'vote' | 'resultat' | 'tranche' | 'sortie' | 'succession' | 'bouc' | 'fin';
/** Qui le narrateur appelle, pendant la phase `recit`. `pas` : 0, le rôle joue ; 1, il se rendort. */
export type MomentLoup = 'fermer' | 'voleur' | 'cupidon' | 'amoureux' | 'sauvage' | 'voyante' | 'renard' | 'salvateur' | 'loup' | 'blanc' | 'sorciere' | 'flute' | 'charmes' | 'corbeau' | 'singe';
export type LoupSalon = {
  id: string; reglages: ReglagesLoup; phase: PhaseLoup; tour: number; jour: boolean; reste: number | null; sortis: string[]; tireur: string | null; elu: string | null; egaux: string[] | null; revote: boolean;
  gagnant: GagnantLoup | null; loups: number | null; amour: string[] | null; voix: { de: string; pour: string }[] | null; joueurs: JoueurLoup[]; cartes: CarteLoup[];
  /** La place du narrateur. `conteur` : c'est ce téléphone. */
  narrateur: string | null; conteur: boolean; maire: string | null; moment: MomentLoup | null; pas: number; milieu: RoleLoup[] | null; potions: { vie: boolean; mort: boolean; victime: string | null } | null;
  /** Ce que tout le monde apprend avec la dernière sortie. `perdu` : le village a fait sortir son ancien, ses pouvoirs se taisent. */
  dit: DitLoup; perdu: boolean; /** Égalité, et le bouc émissaire est encore là. */ paie: boolean; bouc: string | null; corbeau: string | null;
  /** Ce que seul le narrateur sait de la nuit. */
  nuit: { protege: string | null; blanc: string | null; pris: string | null; tenu: string | null; charmes: string[]; neufs: string[] } | null;
};
export const loup = {
  lancer: (salon: string, reglages: ReglagesLoup) => appeler<void>('loup_lancer', { p_salon: salon, p_reglages: reglages }),
  vu: (place: string) => appeler<void>('loup_vu', { p_place: place }),
  /** Un choix de nuit, un vote ou un tir. `tour` évite qu'un choix en retard compte pour la suite. */
  agir: (place: string, tour: number, action: 'viser' | 'choisir' | 'dormir' | 'potions' | 'voter' | 'tirer' | 'espionner' | 'elire' | 'trancher' | 'succeder' | 'retourner', a: string | null = null, b: string | null = null, vie = false) =>
    appeler<void>('loup_agir', { p_place: place, p_tour: tour, p_action: action, p_a: a, p_b: b, p_vie: vie }),
  /** Plusieurs joueurs d'un coup : le renard, le joueur de flûte, ou ceux que le bouc émissaire laisse voter. */
  groupe: (place: string, tour: number, action: 'flairer' | 'charmer' | 'votants', ids: string[]) => appeler<void>('loup_groupe', { p_place: place, p_tour: tour, p_action: action, p_ids: ids }),
  /** Le voleur prend la carte 1 ou 2, ou garde la sienne. */
  voler: (place: string, carte: number | null) => appeler<void>('loup_voler', { p_place: place, p_carte: carte }),
  avancer: (salon: string, tour: number, de: PhaseLoup) => appeler<void>('loup_avancer', { p_salon: salon, p_tour: tour, p_de: de }),
  minute: (salon: string) => appeler<void>('loup_minute', { p_salon: salon }),
  temps: (salon: string) => appeler<void>('loup_temps', { p_salon: salon }),
};

// ------------------------------------------------------------- Je n'ai jamais, Tu préfères, Action ou vérité
/** `reste` et `duree` : le temps pour répondre, ou avant que l'hôte puisse passer le tour. `nombre` : combien l'ont fait, même si les prénoms restent cachés. */
export type AmbianceSalon = TableAmbiance<JoueurAmbiance & { ici: boolean; a_repondu: boolean }> & { id: string; reste: number | null; duree: number; nombre: number | null; comptee: boolean };
export const ambiance = {
  lancer: (salon: string, jeu: CleJeu, reglages: ReglagesAmbiance) => appeler<void>('ambiance_lancer', { p_salon: salon, p_jeu: jeu, p_reglages: reglages }),
  repondre: (place: string, coup: number, reponse: string) => appeler<void>('ambiance_repondre', { p_place: place, p_coup: coup, p_reponse: reponse }),
  jouer: (place: string, coup: number, action: string) => appeler<void>('ambiance_jouer', { p_place: place, p_coup: coup, p_action: action }),
  avancer: (salon: string, coup: number, action: 'voir' | 'suite' | 'changer' | 'sauter') => appeler<void>('ambiance_avancer', { p_salon: salon, p_coup: coup, p_action: action }),
  temps: (salon: string) => appeler<void>('ambiance_temps', { p_salon: salon }),
  terminer: (salon: string) => appeler<void>('ambiance_terminer', { p_salon: salon }),
};

export type Bonjour = { emoji: string; place: string };
/** Écoute un salon. Le canal ne transporte qu'un numéro de version et les emojis de bonjour. */
export async function ecouterSalon(id: string, ma: string, sur: { maj(): void; bonjour(b: Bonjour): void; presents(places: Set<string>): void; relie(ok: boolean): void }) {
  const c = await client();
  await c.realtime.setAuth();
  const canal = c.channel(`salon:${id}`, { config: { private: true, presence: { key: ma } } });
  canal
    .on('broadcast', { event: 'maj' }, () => sur.maj())
    .on('broadcast', { event: 'bonjour' }, ({ payload }) => sur.bonjour(payload as Bonjour))
    .on('presence', { event: 'sync' }, () => sur.presents(new Set(Object.keys(canal.presenceState()))))
    .subscribe((etat) => {
      sur.relie(etat === 'SUBSCRIBED');
      if (etat === 'SUBSCRIBED') void canal.track({ la: true });
    });
  return {
    saluer: (b: Bonjour) => void canal.send({ type: 'broadcast', event: 'bonjour', payload: b }),
    fermer: () => void c.removeChannel(canal),
  };
}

// ------------------------------------------------------------- Compte
export type Profil = { prenom: string; emoji: string; photo: string | null; points: number; parties: number; victoires: number; jeux: number };
export type PartieJouee = { id: string; jeu: string; joueurs: number; finie_le: string; gagne: boolean; points: number };
export type LigneClassement = { prenom: string; emoji: string; photo: string | null; points: number; moi: boolean };

export const enregistrerProfil = () => appeler<void>('enregistrer_profil', moi());
export const monProfil = () => appeler<Profil | null>('mon_profil');
export const mesParties = () => appeler<PartieJouee[]>('mes_parties');
export const classement = () => appeler<LigneClassement[]>('classement');
export const nousEcrire = (genre: string, message: string, email: string) => appeler<void>('nous_ecrire', { ...moi(), p_genre: genre, p_message: message, p_email: email });

/** Transforme l'invité en compte, pour qu'il garde ses parties. `mail` : il reste un lien à ouvrir. */
export async function creerCompte(email: string, motDePasse: string): Promise<'ok' | 'mail'> {
  await enregistrerProfil();
  const c = await client();
  const { data, error } = await c.auth.updateUser({ email, password: motDePasse }, { emailRedirectTo: accueil() });
  if (error) throw traduire(error);
  if (data.user.is_anonymous) return 'mail';
  await c.auth.refreshSession();
  return 'ok';
}
export async function seConnecter(email: string, motDePasse: string) {
  const { error } = await (await client()).auth.signInWithPassword({ email, password: motDePasse });
  if (error) throw traduire(error);
}
const accueil = () => location.origin + import.meta.env.BASE_URL;
const GOOGLE = 'glaglagames-google';
/**
 * Part chez Google, puis revient à l'accueil du site. `lier` : l'invité devient un compte et garde ses parties.
 * Il faut pour ça « Allow manual linking » dans Supabase, sinon on ouvre un compte à part.
 */
export async function connexionGoogle(lier: boolean) {
  const { auth } = await client();
  const options = { provider: 'google', options: { redirectTo: accueil() } } as const;
  sessionStorage.setItem(GOOGLE, '1');
  if (lier && (await auth.getSession()).data.session?.user.is_anonymous) {
    await enregistrerProfil();
    const { error } = await auth.linkIdentity(options);
    if (!error) return;
    if (error.code !== 'manual_linking_disabled') throw traduire(error);
  }
  const { error } = await auth.signInWithOAuth(options);
  if (error) throw traduire(error);
}
/** Vrai une seule fois, quand on revient de chez Google. */
export function retourDeGoogle() {
  const oui = sessionStorage.getItem(GOOGLE) !== null;
  sessionStorage.removeItem(GOOGLE);
  return oui;
}
let google: Promise<boolean> | undefined;
/** Le bouton Google n'apparaît que lorsque la connexion Google est activée dans Supabase. */
export const googleActif = () => (google ??= fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: CLE } })
  .then((r) => r.json()).then((r) => r.external?.google === true).catch(() => { google = undefined; return false; }));

export async function motDePasseOublie(email: string) {
  const { error } = await (await client()).auth.resetPasswordForEmail(email, { redirectTo: accueil() });
  if (error) throw traduire(error);
}
export async function changerMotDePasse(motDePasse: string) {
  const { error } = await (await client()).auth.updateUser({ password: motDePasse });
  if (error) throw traduire(error);
}
/** Vrai si un mail de confirmation est parti vers la nouvelle adresse. */
export async function changerEmail(email: string) {
  const { data, error } = await (await client()).auth.updateUser({ email }, { emailRedirectTo: accueil() });
  if (error) throw traduire(error);
  return data.user.email !== email;
}
export async function seDeconnecter() {
  await (await client()).auth.signOut({ scope: 'local' });
}
export async function supprimerCompte(photo: string | null) {
  if (photo) await (await client()).storage.from('photos').remove([photo]);
  await appeler<void>('supprimer_compte');
  await seDeconnecter();
}

// ------------------------------------------------------------- Photos
const adresses = new Map<string, Promise<string>>();
export function photo(chemin: string): Promise<string> {
  let p = adresses.get(chemin);
  if (!p) {
    p = client().then((c) => c.storage.from('photos').download(chemin)).then(({ data, error }) => {
      if (error) throw traduire(error);
      return URL.createObjectURL(data);
    });
    p.catch(() => adresses.delete(chemin));
    adresses.set(chemin, p);
  }
  return p;
}
export async function envoyerPhoto(image: Blob, ancienne: string | null) {
  const id = await session();
  const c = await client();
  const chemin = `${id}/${crypto.randomUUID()}.jpg`;
  const { error } = await c.storage.from('photos').upload(chemin, image, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw traduire(error);
  await appeler<void>('enregistrer_photo', { p_chemin: chemin });
  if (ancienne) void c.storage.from('photos').remove([ancienne]);
}
export async function retirerPhoto(ancienne: string | null) {
  await appeler<void>('enregistrer_photo', { p_chemin: null });
  if (ancienne) void (await client()).storage.from('photos').remove([ancienne]);
}

// ------------------------------------------------------------- Groupes
export type GroupeDistant = { id: string; nom: string; membres: { prenom: string; emoji: string }[] };
export async function groupesDistants() {
  const { data, error } = await (await client()).from('groupes').select('id, nom, membres').order('maj_le', { ascending: false });
  if (error) throw traduire(error);
  return data as GroupeDistant[];
}
export async function garderGroupes(groupes: GroupeDistant[]) {
  if (!groupes.length) return;
  const { error } = await (await client()).from('groupes').upsert(groupes.map(({ id, nom, membres }) => ({ id, nom, membres })));
  if (error) throw traduire(error);
}
export async function effacerGroupe(id: string) {
  await (await client()).from('groupes').delete().eq('id', id);
}
