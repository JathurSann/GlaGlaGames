import { Erreur } from '../lib/serveur';
import { dire } from './calques';

/** Une phrase claire pour chaque erreur du serveur. */
export function texteErreur(e: unknown): string {
  const code = e instanceof Erreur ? e.code : '';
  switch (code) {
    case 'reseau': return 'Pas de réseau. Réessaie dans un instant.';
    case 'email_exists': case 'user_already_exists': return 'Cette adresse a déjà un compte.';
    case 'invalid_credentials': return 'Adresse ou mot de passe incorrect.';
    case 'email_not_confirmed': return 'Ouvre d’abord le lien reçu par mail.';
    case 'weak_password': return 'Choisis un mot de passe plus long.';
    case 'same_password': return 'C’est déjà ton mot de passe actuel.';
    case 'email_address_invalid': case 'validation_failed': return 'Cette adresse ne marche pas.';
    case 'over_email_send_rate_limit': return 'Trop de mails envoyés. Réessaie dans une heure.';
    case 'over_request_rate_limit': case 'trop_essais': return 'Trop d’essais. Attends quelques minutes.';
    case 'pas_hote': return 'Seul l’hôte peut faire ça.';
    case 'pas_assez': return 'Il faut être au moins 3 pour jouer.';
    default: return 'Ça n’a pas marché. Réessaie.';
  }
}
export const direErreur = (e: unknown) => { if (!(e instanceof Erreur)) console.error(e); dire(texteErreur(e), true); };
export const emailValide = (e: string) => /^\S+@\S+\.\S{2,}$/.test(e.trim());
