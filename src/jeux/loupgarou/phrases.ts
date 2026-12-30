/** Le texte de la partie, à lire à voix haute. {…} entoure ce qui change d'une partie à l'autre : un prénom, une carte. */
import { POUVOIRS, type Gagnant, type Pouvoir, type Role } from './regles';

export const et = (noms: string[]) => (noms.length < 2 ? noms.join('') : `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`);
const marque = (noms: string[]) => et(noms.map((n) => `{${n}}`));
export const sansMarque = (t: string) => t.replace(/[{}]/g, '');

/** `sauvage` : l'enfant sauvage a pu devenir loup. `ecrans` : chacun a son téléphone. `voix` : c'est le téléphone qui parle, personne ne peut toucher les épaules à sa place. */
export type Contexte = { tour: number; seul: boolean; fille: boolean; sauvage?: boolean; ecrans?: boolean; voix?: boolean };
type Appel = 'fermer' | 'voleur' | 'cupidon' | 'amoureux' | 'sauvage' | 'voyante' | 'renard' | 'salvateur' | 'loups' | 'blanc' | 'sorciere' | 'flute' | 'charmes' | 'corbeau' | 'singe' | 'lever';

export function ouvre(m: Appel, c: Contexte): string {
  switch (m) {
    case 'fermer': return c.tour > 1 ? 'La nuit retombe sur le village. Fermez les yeux.' : 'C’est la nuit. Tout le village s’endort. Fermez les yeux, et plus un bruit.';
    case 'voleur': return 'Voleur, ouvre les yeux. Regarde les deux cartes du milieu. Tu peux en prendre une, ou garder la tienne.';
    case 'cupidon': return 'Cupidon, ouvre les yeux. Choisis les deux joueurs qui vont s’aimer.';
    case 'amoureux': return c.ecrans ? 'Ouvrez tous les yeux et regardez votre téléphone. Si vous êtes amoureux, il vous le dit. Gardez-le pour vous.'
      : c.voix ? 'Les amoureux, ouvrez les yeux et regardez-vous.' : 'Je touche l’épaule des deux amoureux. Ouvrez les yeux, et regardez-vous.';
    case 'voyante': return 'Voyante, ouvre les yeux. Choisis un joueur, et regarde sa carte.';
    case 'loups': return (c.seul ? 'Loup-garou, ouvre les yeux. Sans un bruit, choisis ta victime.' : `Loups-garous, ouvrez les yeux${c.tour > 1 ? '' : ' et reconnaissez-vous'}. Sans un mot, choisissez votre victime.`) + (c.sauvage && c.tour > 1 ? ' Enfant sauvage, si ton modèle n’est plus là, réveille-toi avec eux.' : '') + (c.fille ? ' Petite fille, à toi de voir si tu oses.' : '');
    case 'sorciere': return 'Sorcière, ouvre les yeux. Voici la victime des loups. Tu peux la sauver, empoisonner quelqu’un, ou ne rien faire.';
    case 'sauvage': return 'Enfant sauvage, ouvre les yeux. Choisis la personne que tu prends pour modèle.';
    case 'renard': return `Renard, ouvre les yeux. ${c.voix ? 'Désigne trois joueurs, et vois si ça sent le loup.' : 'Désigne trois joueurs. Je te dirai si ça sent le loup.'}`;
    case 'salvateur': return 'Salvateur, ouvre les yeux. Qui veux-tu protéger cette nuit ?';
    case 'blanc': return 'Loup blanc, ouvre les yeux. Un loup de trop dans ta meute ? C’est le moment.';
    case 'flute': return 'Joueur de flûte, ouvre les yeux. Choisis les deux joueurs à charmer.';
    case 'charmes': return c.ecrans ? 'Ouvrez tous les yeux et regardez votre téléphone. Il vous dit si vous êtes sous le charme.'
      : c.voix ? 'Vous qui êtes sous le charme, ouvrez les yeux et reconnaissez-vous.' : 'Je touche l’épaule de ceux que la flûte tient. Ouvrez les yeux, et reconnaissez-vous.';
    case 'corbeau': return 'Corbeau, ouvre les yeux. Sur qui jettes-tu le doute ?';
    case 'singe': return 'Singe savant, ouvre les yeux. Veux-tu retourner des cartes cette nuit ?';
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
    case 'sauvage': return 'Enfant sauvage, referme les yeux.';
    case 'renard': return 'Renard, referme les yeux.';
    case 'salvateur': return 'Salvateur, referme les yeux.';
    case 'blanc': return 'Loup blanc, referme les yeux.';
    case 'flute': return c.voix ? 'Joueur de flûte, touche l’épaule de ceux que tu charmes, puis referme les yeux.' : 'Joueur de flûte, referme les yeux.';
    case 'charmes': return c.ecrans ? 'Tout le monde referme les yeux.' : 'Vous qui êtes sous le charme, refermez les yeux.';
    case 'corbeau': return 'Corbeau, referme les yeux.';
    case 'singe': return 'Singe savant, referme les yeux.';
    default: return '';
  }
}

const NOMS: Record<Role, string> = { loup: 'Loup-garou', village: 'Villageois', voyante: 'Voyante', sorciere: 'Sorcière', chasseur: 'Chasseur', cupidon: 'Cupidon', fille: 'Petite fille', voleur: 'Voleur',
  salvateur: 'Salvateur', ancien: 'Ancien', idiot: 'Idiot du village', bouc: 'Bouc émissaire', flute: 'Joueur de flûte', corbeau: 'Corbeau', renard: 'Renard', sauvage: 'Enfant sauvage', blanc: 'Loup blanc', colosse: 'Colosse', singe: 'Singe savant' };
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
  colosse: (colosse: string, loup: string) => `{${colosse}} était le colosse : {${loup}} n’en est pas revenu.`,
  corbeau: (nom: string) => `Le corbeau a croassé sur {${nom}}. Deux voix pèsent déjà contre ce nom.`,
  idiot: (nom: string) => `{${nom}} est l’idiot du village. On lui pardonne, mais son vote ne compte plus.`,
  egalite: () => 'Égalité ! C’est le bouc émissaire qui paie.',
  bouc: (nom: string) => `{${nom}}, avant de partir : qui aura le droit de voter demain ?`,
  memoire: () => 'Le village a perdu son ancien, et tous ses pouvoirs avec.',
  restreint: (noms: string[]) => `Aujourd’hui, ${noms.length > 1 ? `seuls ${marque(noms)} votent` : `seul le vote de ${marque(noms)} compte`}.`,
  personne: () => 'Le village n’a pas réussi à choisir. Personne ne sort.',
};
/** `noms` : les deux amoureux, ou celui qui gagne seul. */
export const finale = (g: Gagnant, noms: string[]) => ({
  village: 'Le dernier loup est sorti. Le village peut enfin dormir tranquille.',
  loups: 'Les loups sont maintenant aussi nombreux que vous. Le village est à eux.',
  amoureux: `Il ne reste que ${marque(noms)}. L’amour a gagné.`,
  flute: `Tout le village danse. ${marque(noms)} vous a tous charmés.`,
  blanc: `Plus personne ne peut arrêter le loup blanc. ${marque(noms)} règne sur la nuit.`,
  personne: 'Plus un bruit au village. Personne n’a survécu.',
})[g];

/** Tout le texte, pour le lire avant la partie. Un « si » commence les phrases qui dépendent de la suite. */
export function toutLeTexte(r: { loups: number; minutes: number; maire: boolean } & Record<Pouvoir, boolean>, ecrans: boolean): { titre: string; role: Role | 'nuit' | 'jour' | 'maire' | 'debat' | 'vote' | 'fin'; phrases: { si?: string; dit: string }[] }[] {
  const c: Contexte = { tour: 1, seul: r.loups === 1, fille: r.fille, sauvage: r.sauvage, ecrans };
  const d = (...t: string[]) => t.map((dit) => ({ dit }));
  const appel = (titre: string, role: Role, m: Appel, oui = true) => (oui ? [{ titre, role, phrases: d(ouvre(m, c), ferme(m, c)) }] : []);
  const tom = { prenom: 'Tom', role: 'chasseur' as Role }, nora = { prenom: 'Nora', role: 'loup' as Role };
  return [
    { titre: 'La première nuit', role: 'nuit', phrases: d(ouvre('fermer', c)) },
    ...appel('Voleur', 'voleur', 'voleur', r.voleur),
    ...(r.cupidon ? [{ titre: 'Cupidon', role: 'cupidon' as Role, phrases: d(ouvre('cupidon', c), ferme('cupidon', c), ouvre('amoureux', c), ferme('amoureux', c)) }] : []),
    ...appel('Enfant sauvage', 'sauvage', 'sauvage', r.sauvage),
    ...appel('Voyante', 'voyante', 'voyante', r.voyante),
    ...appel('Renard', 'renard', 'renard', r.renard),
    ...appel('Salvateur', 'salvateur', 'salvateur', r.salvateur),
    ...appel(c.seul ? 'Loup-garou' : 'Loups-garous', 'loup', 'loups'),
    ...(r.blanc ? [{ titre: 'Loup blanc', role: 'blanc' as Role, phrases: [{ si: 'Une nuit sur deux', dit: ouvre('blanc', c) }, ...d(ferme('blanc', c))] }] : []),
    ...appel('Sorcière', 'sorciere', 'sorciere', r.sorciere),
    ...(r.flute ? [{ titre: 'Joueur de flûte', role: 'flute' as Role, phrases: d(ouvre('flute', c), ferme('flute', c), ouvre('charmes', c), ferme('charmes', c)) }] : []),
    ...appel('Corbeau', 'corbeau', 'corbeau', r.corbeau),
    ...(r.singe ? [{ titre: 'Singe savant', role: 'singe' as Role, phrases: [{ si: 'Tant qu’il n’a pas joué', dit: ouvre('singe', c) }, ...d(ferme('singe', c))] }] : []),
    { titre: 'Le matin', role: 'jour', phrases: [{ si: 'Si quelqu’un manque', dit: jour.matin([{ prenom: 'Hugo', role: 'village' }]) }, { si: 'Si la nuit est calme', dit: jour.matin([]) }, ...(r.colosse ? [{ si: 'Si le colosse est dévoré', dit: jour.colosse('Tom', 'Nora') }] : []), ...(r.corbeau ? [{ si: 'Si le corbeau a parlé', dit: jour.corbeau('Karim') }] : [])] },
    ...(r.maire ? [{ titre: 'L’élection du maire', role: 'maire' as const, phrases: [...d(jour.election(ecrans), jour.mairie('Inès')), { si: 'Si le maire sort', dit: jour.succession('Inès') }] }] : []),
    { titre: 'Le débat', role: 'debat', phrases: d(jour.debat(r.minutes)) },
    { titre: 'Le vote', role: 'vote', phrases: [...d(jour.vote(ecrans), jour.sortie([{ prenom: 'Karim', role: 'loup' }])), ...(ecrans ? [{ si: 'En cas d’égalité', dit: r.maire ? jour.tranche(['Karim', 'Tom'], 'Inès') : jour.revote(['Karim', 'Tom']) }] : []), ...(r.bouc ? [{ si: 'Si le bouc émissaire est là', dit: jour.egalite() }, { si: 'Ensuite', dit: jour.bouc('Tom') }] : []), ...(r.idiot ? [{ si: 'Si l’idiot est choisi', dit: jour.idiot('Hugo') }] : []), ...(r.ancien ? [{ si: 'Si l’ancien sort', dit: jour.memoire() }] : [])] },
    ...(r.chasseur ? [{ titre: 'Quand le chasseur sort', role: 'chasseur' as Role, phrases: d(jour.chasse('Tom'), jour.tir(tom.prenom, [nora])) }] : []),
    { titre: 'Les nuits suivantes', role: 'nuit', phrases: [...d(ouvre('fermer', { ...c, tour: 2 })), { si: 'Ensuite', dit: `les ${POUVOIRS.some((k) => r[k] && !['chasseur', 'cupidon', 'fille', 'voleur', 'ancien', 'idiot', 'bouc', 'sauvage', 'colosse'].includes(k)) ? 'mêmes appels' : 'loups'}, dans le même ordre.` }] },
    { titre: 'La fin', role: 'fin', phrases: [{ si: 'Si le village gagne', dit: finale('village', []) }, { si: 'Si les loups gagnent', dit: finale('loups', []) }, ...(r.cupidon ? [{ si: 'Si les amoureux gagnent', dit: finale('amoureux', ['Léa', 'Nora']) }] : []), ...(r.flute ? [{ si: 'Si la flûte gagne', dit: finale('flute', ['Maud']) }] : []), ...(r.blanc ? [{ si: 'Si le loup blanc gagne', dit: finale('blanc', ['Nora']) }] : []), { si: 'S’il ne reste personne', dit: finale('personne', []) }] },
  ];
}
