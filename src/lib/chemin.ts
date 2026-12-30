import { creerMagasin } from './magasin';

/** Sens de l'animation : 1 on avance, -1 on revient, 0 fondu, null rien (le téléphone anime déjà son geste). */
export type Sens = 1 | -1 | 0 | null;
type Etat = { chemin: string; cle: number; sens: Sens };

const lireChemin = () => (location.hash.startsWith('#/') ? decodeURI(location.hash.slice(1)) : '/');
const position = () => (history.state?.i as number | undefined) ?? 0;

export const chemin = creerMagasin<Etat>({ chemin: lireChemin(), cle: position(), sens: 0 });
let prochainSens: Sens = null;
let compteur = 0;

// Garde le reste de l'adresse : au retour d'un mail, Supabase y lit la connexion avant nous.
if (history.state?.i === undefined) history.replaceState({ i: 0 }, '');

export function aller(vers: string, options: { remplacer?: boolean; sens?: Sens } = {}) {
  if (vers === chemin.lire().chemin) return;
  const i = position() + (options.remplacer ? 0 : 1);
  history[options.remplacer ? 'replaceState' : 'pushState']({ i }, '', '#' + encodeURI(vers));
  chemin.changer({ chemin: vers, cle: ++compteur, sens: options.sens === undefined ? 1 : options.sens });
}

/** Revient en arrière, ou va à `secours` si la page a été ouverte directement. */
export function retour(secours = '/') {
  if (position() > 0) {
    prochainSens = -1;
    history.back();
  } else aller(secours, { remplacer: true, sens: -1 });
}

function suivre() {
  const c = lireChemin();
  if (c === chemin.lire().chemin) return;
  chemin.changer({ chemin: c, cle: ++compteur, sens: prochainSens });
  prochainSens = null;
}
addEventListener('popstate', suivre);
addEventListener('hashchange', suivre);

export const adresseSalon = (code: string) => `${location.origin}${import.meta.env.BASE_URL}#/r/${code}`;
