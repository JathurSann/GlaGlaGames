import { aller } from './chemin';
import { local, type Groupe } from './local';
import { creerMagasin } from './magasin';
import * as serveur from './serveur';
import { dire } from '../ui/calques';

/** `invite` : pas de compte. Les points n'existent que côté serveur. */
export const compte = creerMagasin<{ etat: 'charge' | 'invite' | 'compte'; email: string; attenteMail: string; profil: serveur.Profil | null }>({
  etat: serveur.sessionGardee() || location.hash.includes('access_token') ? 'charge' : 'invite', email: '', attenteMail: '', profil: null,
});

/** Photo choisie avant d'avoir un compte, envoyée dès qu'il existe. */
export const photoEnAttente = creerMagasin<{ image: Blob | null; adresse: string | null }>({ image: null, adresse: null });
export function garderPhoto(image: Blob | null) {
  const { adresse } = photoEnAttente.lire();
  if (adresse) URL.revokeObjectURL(adresse);
  photoEnAttente.changer({ image, adresse: image && URL.createObjectURL(image) });
}

export async function actualiserProfil() {
  const profil = await serveur.monProfil();
  if (profil) {
    compte.changer({ profil });
    if (compte.lire().etat === 'compte') local.changer({ prenom: profil.prenom, emoji: profil.emoji, pret: true });
  }
  return profil;
}

/** À appeler après chaque changement de session. */
export async function relireCompte() {
  try {
    const c = await serveur.client();
    const { data } = await c.auth.getSession();
    const u = data.session?.user;
    if (!u || u.is_anonymous) {
      compte.changer({ etat: 'invite', email: '', attenteMail: u?.new_email ?? '', profil: null });
      return;
    }
    compte.changer({ etat: 'compte', email: u.email ?? '', attenteMail: '' });
    let profil = await actualiserProfil();
    if (!profil) {
      // Première connexion avec Google : le profil n'existe pas encore.
      const nom = String(u.user_metadata.given_name ?? u.user_metadata.name ?? u.email?.split('@')[0] ?? 'Joueur').trim().slice(0, 20);
      if (!local.lire().prenom) local.changer({ prenom: nom || 'Joueur' });
      await serveur.enregistrerProfil();
      profil = await actualiserProfil();
    }
    const { image } = photoEnAttente.lire();
    if (image) {
      await serveur.envoyerPhoto(image, profil?.photo ?? null);
      garderPhoto(null);
      await actualiserProfil();
    }
    await synchroniserGroupes();
  } catch {
    // Hors ligne : on garde ce qu'on sait déjà.
    if (compte.lire().etat === 'charge') compte.changer({ etat: 'invite' });
  }
}

async function synchroniserGroupes() {
  const distants = await serveur.groupesDistants();
  const ici = local.lire().groupes;
  const manquants = ici.filter((g) => !distants.some((d) => d.id === g.id));
  await serveur.garderGroupes(manquants);
  local.changer({ groupes: [...ici, ...distants.filter((d) => !ici.some((g) => g.id === d.id))] });
}

export function garderGroupe(g: Groupe) {
  local.changer((l) => ({ groupes: l.groupes.some((x) => x.id === g.id) ? l.groupes.map((x) => (x.id === g.id ? g : x)) : [g, ...l.groupes] }));
  if (compte.lire().etat === 'compte') void serveur.garderGroupes([g]).catch(() => {});
}
export function supprimerGroupe(id: string) {
  local.changer((l) => ({ groupes: l.groupes.filter((g) => g.id !== id) }));
  if (compte.lire().etat === 'compte') void serveur.effacerGroupe(id).catch(() => {});
}

export async function demarrerCompte() {
  let google = false;
  try { google = serveur.retourDeGoogle(); } catch { /* stockage bloqué */ }
  const rate = /[#&?](error|error_code)=/.test(location.hash + location.search);
  if (google && rate) {
    // Ce compte Google existe déjà : on s'y connecte au lieu de le rattacher à l'invité.
    if ((location.hash + location.search).includes('identity_already_exists')) return serveur.connexionGoogle(false).catch(() => {});
    aller('/connexion', { remplacer: true, sens: 0 });
    dire('La connexion avec Google n’a pas abouti', true);
  } else if (rate) aller('/nouveau-mot-de-passe', { remplacer: true, sens: 0 });
  if (compte.lire().etat !== 'charge') return;
  try {
    const c = await serveur.client();
    c.auth.onAuthStateChange((evenement) => {
      // Lien « mot de passe oublié » ouvert depuis le mail.
      if (evenement === 'PASSWORD_RECOVERY') aller('/nouveau-mot-de-passe', { remplacer: true, sens: 0 });
    });
  } catch { /* hors ligne */ }
  await relireCompte();
  if (google && !rate && compte.lire().etat === 'compte') {
    aller('/profil', { remplacer: true, sens: 0 });
    dire('Tu es connecté');
  }
}
