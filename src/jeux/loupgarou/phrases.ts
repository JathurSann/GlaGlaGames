/** Le texte de la partie, à lire à voix haute. {…} entoure ce qui change d'une partie à l'autre : un prénom, une carte. */
import type { Gagnant, Role } from './regles';

export const et = (noms: string[]) => (noms.length < 2 ? noms.join('') : `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`);
const marque = (noms: string[]) => et(noms.map((n) => `{${n}}`));
export const sansMarque = (t: string) => t.replace(/[{}]/g, '');

/** `ecrans` : chacun a son téléphone. `voix` : c'est le téléphone qui parle, personne ne peut toucher les épaules à sa place. */
export type Contexte = { tour: number; seul: boolean; fille: boolean; ecrans?: boolean; voix?: boolean };
type Appel = 'fermer' | 'voleur' | 'cupidon' | 'amoureux' | 'voyante' | 'loups' | 'sorciere' | 'lever';

export function ouvre(m: Appel, c: Contexte): string {
  switch (m) {
    case 'fermer': return c.tour > 1 ? 'La nuit retombe sur le village. Fermez les yeux.' : 'C’est la nuit. Tout le village s’endort. Fermez les yeux, et plus un bruit.';
    case 'voleur': return 'Voleur, ouvre les yeux. Regarde les deux cartes du milieu. Tu peux en prendre une, ou garder la tienne.';
    case 'cupidon': return 'Cupidon, ouvre les yeux. Choisis les deux joueurs qui vont s’aimer.';
    case 'amoureux': return c.ecrans ? 'Ouvrez tous les yeux et regardez votre téléphone. Si vous êtes amoureux, il vous le dit. Gardez-le pour vous.'
      : c.voix ? 'Les amoureux, ouvrez les yeux et regardez-vous.' : 'Je touche l’épaule des deux amoureux. Ouvrez les yeux, et regardez-vous.';
    case 'voyante': return 'Voyante, ouvre les yeux. Choisis un joueur, et regarde sa carte.';
    case 'loups': return (c.seul ? 'Loup-garou, ouvre les yeux. Sans un bruit, choisis ta victime.' : `Loups-garous, ouvrez les yeux${c.tour > 1 ? '' : ' et reconnaissez-vous'}. Sans un mot, choisissez votre victime.`) + (c.fille ? ' Petite fille, à toi de voir si tu oses.' : '');
    case 'sorciere': return 'Sorcière, ouvre les yeux. Voici la victime des loups. Tu peux la sauver, empoisonner quelqu’un, ou ne rien faire.';
    case 'lever': return c.voix ? 'Le jour se lève. Ouvrez tous les yeux.' : 'Le jour se lève.';
  }
}
export function ferme(m: Appel | undefined, c: Contexte): string {
  switch (m) {
    case 'voleur': return 'Voleur, referme les yeux.';
    case 'cupidon': return c.voix ? 'Cupidon, touche l’épaule des deux amoureux, puis referme les yeux.' : 'Cupidon, referme les yeux.';
    case 'amoureux': return c.ecrans ? 'Tout le monde referme les yeux.' : 'Les amoureux, refermez les yeux.';
    case 'voyante': return 'Voyante, referme les yeux.';
    case 'loups': return c.seul ? 'Loup-garou, referme les yeux et rendors-toi, le ventre plein.' : 'Loups-garous, refermez les yeux et rendormez-vous, le ventre plein.';
    case 'sorciere': return 'Sorcière, referme les yeux.';
    default: return '';
  }
}

const NOMS: Record<Role, string> = { loup: 'Loup-garou', village: 'Villageois', voyante: 'Voyante', sorciere: 'Sorcière', chasseur: 'Chasseur', cupidon: 'Cupidon', fille: 'Petite fille', voleur: 'Voleur' };
type Sorti = { prenom: string; role: Role };
const cartes = (q: Sorti[]) => (q.length ? ` ${q.length > 1 ? 'Leurs cartes' : 'Sa carte'} : ${marque(q.map((j) => NOMS[j.role]))}.` : '');
const qui = (q: Sorti[]) => marque(q.map((j) => j.prenom));

export const jour = {
  matin: (q: Sorti[], ecrans = true) => `${ecrans ? 'Le jour se lève. ' : ''}Tout le village ouvre les yeux${q.length ? `, sauf ${qui(q)}.${cartes(q)}` : '. Personne ne manque ce matin.'}`,
  sortie: (q: Sorti[]) => `${qui(q)} ${q.length > 1 ? 'sortent' : 'sort'} de la partie.${cartes(q)}`,
  chasse: (nom: string) => `{${nom}} était le chasseur, et il lui reste une balle. Sur qui tires-tu ?`,
  tir: (nom: string, q: Sorti[]) => (q.length ? `{${nom}} emporte ${qui(q)}.${cartes(q)}` : `{${nom}} n’a pas tiré.`),
  election: (ecrans = true) => `Avant de chercher les loups, il vous faut un maire. Sa voix comptera double, et une égalité se réglera à la mairie. ${ecrans ? 'À vos votes.' : 'Votez à main levée.'}`,
  mairie: (nom: string) => `{${nom}} prend la mairie. Applaudissez !`,
  succession: (nom: string) => `Le village a besoin d’un nouveau maire. {${nom}}, à qui passes-tu la mairie ?`,
  debat: (minutes: number) => `Des loups se cachent parmi vous. Qui ment ? Vous avez {${minutes} minute${minutes > 1 ? 's' : ''}} pour en parler.`,
  vote: (ecrans = true) => (ecrans ? 'Le débat est fini. Chacun vote, en secret, contre la personne à faire sortir.' : 'Le débat est fini. À main levée : contre qui votez-vous ?'),
  revote: (noms: string[]) => `Égalité entre ${marque(noms)}. On revote, seulement entre eux.`,
  resultat: (nom: string) => `Le village a choisi {${nom}}.`,
  tranche: (noms: string[], maire: string) => `Égalité entre ${marque(noms)}. {${maire}}, à toi de trancher.`,
  personne: () => 'Le village n’a pas réussi à choisir. Personne ne sort.',
};
export const finale = (g: Gagnant, amoureux: string[]) => ({
  village: 'Le dernier loup est sorti. Le village peut enfin dormir tranquille.',
  loups: 'Les loups sont maintenant aussi nombreux que vous. Le village est à eux.',
  amoureux: `Il ne reste que ${marque(amoureux)}. L’amour a gagné.`,
  personne: 'Plus un bruit au village. Personne n’a survécu.',
})[g];

/** Tout le texte, pour le lire avant la partie. Un « si » commence les phrases qui dépendent de la suite. */
export function toutLeTexte(r: { loups: number; minutes: number; maire: boolean } & Record<'voyante' | 'sorciere' | 'chasseur' | 'cupidon' | 'fille' | 'voleur', boolean>, ecrans: boolean): { titre: string; role: Role | 'nuit' | 'jour' | 'maire' | 'debat' | 'vote' | 'fin'; phrases: { si?: string; dit: string }[] }[] {
  const c: Contexte = { tour: 1, seul: r.loups === 1, fille: r.fille, ecrans };
  const d = (...t: string[]) => t.map((dit) => ({ dit }));
  const appel = (titre: string, role: Role, m: Appel, oui = true) => (oui ? [{ titre, role, phrases: d(ouvre(m, c), ferme(m, c)) }] : []);
  const tom = { prenom: 'Tom', role: 'chasseur' as Role }, nora = { prenom: 'Nora', role: 'loup' as Role };
  return [
    { titre: 'La première nuit', role: 'nuit', phrases: d(ouvre('fermer', c)) },
    ...appel('Voleur', 'voleur', 'voleur', r.voleur),
    ...(r.cupidon ? [{ titre: 'Cupidon', role: 'cupidon' as Role, phrases: d(ouvre('cupidon', c), ferme('cupidon', c), ouvre('amoureux', c), ferme('amoureux', c)) }] : []),
    ...appel('Voyante', 'voyante', 'voyante', r.voyante),
    ...appel(c.seul ? 'Loup-garou' : 'Loups-garous', 'loup', 'loups'),
    ...appel('Sorcière', 'sorciere', 'sorciere', r.sorciere),
    { titre: 'Le matin', role: 'jour', phrases: [{ si: 'Si quelqu’un manque', dit: jour.matin([{ prenom: 'Hugo', role: 'village' }]) }, { si: 'Si la nuit est calme', dit: jour.matin([]) }] },
    ...(r.maire ? [{ titre: 'L’élection du maire', role: 'maire' as const, phrases: [...d(jour.election(ecrans), jour.mairie('Inès')), { si: 'Si le maire sort', dit: jour.succession('Inès') }] }] : []),
    { titre: 'Le débat', role: 'debat', phrases: d(jour.debat(r.minutes)) },
    { titre: 'Le vote', role: 'vote', phrases: [...d(jour.vote(ecrans), jour.sortie([{ prenom: 'Karim', role: 'loup' }])), ...(ecrans ? [{ si: 'En cas d’égalité', dit: r.maire ? jour.tranche(['Karim', 'Tom'], 'Inès') : jour.revote(['Karim', 'Tom']) }] : [])] },
    ...(r.chasseur ? [{ titre: 'Quand le chasseur sort', role: 'chasseur' as Role, phrases: d(jour.chasse('Tom'), jour.tir(tom.prenom, [nora])) }] : []),
    { titre: 'Les nuits suivantes', role: 'nuit', phrases: [...d(ouvre('fermer', { ...c, tour: 2 })), { si: 'Ensuite', dit: `les ${r.voyante || r.sorciere ? 'mêmes appels' : 'loups'}, dans le même ordre.` }] },
    { titre: 'La fin', role: 'fin', phrases: [{ si: 'Si le village gagne', dit: finale('village', []) }, { si: 'Si les loups gagnent', dit: finale('loups', []) }, ...(r.cupidon ? [{ si: 'Si les amoureux gagnent', dit: finale('amoureux', ['Léa', 'Nora']) }] : []), { si: 'S’il ne reste personne', dit: finale('personne', []) }] },
  ];
}
