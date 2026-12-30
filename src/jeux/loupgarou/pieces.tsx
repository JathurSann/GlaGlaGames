import { Beer, BookOpen, Check, ChevronRight, CircleHelp, Crosshair, DoorOpen, Eye, FlaskRound, Heart, HeartPulse, House, Layers, Medal, MessagesSquare, MoonStar, PawPrint, Share, Skull, Sunrise, Timer, Trophy, VenetianMask, Volume2, Vote, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { local } from '../../lib/local';
import { pluriel } from '../../lib/regles';
import { sentir } from '../../lib/sensations';
import { Avatar, Bloc, Bouton, Etiquette, IconeJeu, Ligne, Nav, Rond, Segments, Titre, useCompteur } from '../../ui/base';
import { dire, Feuille } from '../../ui/calques';
import { Compteur, Etape, Gorgee, type Tete } from '../undercover/pieces';
import { et, ouvre, toutLeTexte } from './phrases';
import { aGagne, conseil, maxLoups, MIN, POUVOIRS, regler, villageois, type Gagnant, type Pouvoir, type Reglages, type Role } from './regles';
import { parler, seTaire, useVoix } from './voix';

export type Joueur = Tete & { id: string; role: Role | null; sorti: boolean; parti?: boolean };
type Connu = Joueur & { role: Role };
export const ROLES: Record<Role, { icone: LucideIcon; nom: string; le: string; texte: string; regle: string }> = {
  loup: { icone: PawPrint, nom: 'Loup-garou', le: 'loup-garou', texte: 'Chaque nuit, les loups choisissent une victime.', regle: 'Une victime par nuit, choisie entre loups.' },
  voyante: { icone: Eye, nom: 'Voyante', le: 'la voyante', texte: 'Chaque nuit, tu regardes la carte d’un joueur.', regle: 'Elle regarde une carte chaque nuit.' },
  sorciere: { icone: FlaskRound, nom: 'Sorcière', le: 'la sorcière', texte: 'Une potion pour sauver, une pour tuer. Une seule fois chacune.', regle: 'Une potion pour sauver, une pour tuer.' },
  chasseur: { icone: Crosshair, nom: 'Chasseur', le: 'le chasseur', texte: 'Si tu sors, tu emportes quelqu’un avec toi.', regle: 'S’il sort, il emporte quelqu’un.' },
  cupidon: { icone: Heart, nom: 'Cupidon', le: 'Cupidon', texte: 'La première nuit, tu choisis deux amoureux.', regle: 'Il lie deux joueurs, qui sortent ensemble.' },
  fille: { icone: DoorOpen, nom: 'Petite fille', le: 'la petite fille', texte: 'Quand les loups se réveillent, tu peux entrouvrir les yeux. Qu’ils ne te voient pas !', regle: 'Elle peut espionner les loups, à ses risques.' },
  voleur: { icone: VenetianMask, nom: 'Voleur', le: 'le voleur', texte: 'La première nuit, tu regardes les deux cartes du milieu. Tu peux prendre l’une des deux.', regle: 'Il peut échanger sa carte au début.' },
  village: { icone: House, nom: 'Villageois', le: 'du village', texte: 'Pas de pouvoir. Écoute, doute et vote.', regle: 'Pas de pouvoir, mais une voix au vote.' },
};
export { et };
const noms = (t: Tete[]) => et(t.map((j) => j.prenom));

// ------------------------------------------------------------- Règles et réglages
function Regles({ fermer }: { fermer: () => void }) {
  return (
    <Etape cle="regles">
      <Nav titre="Les règles" versRetour={fermer} />
      <Etiquette>Les rôles</Etiquette>
      <Bloc>{[...(['loup', ...POUVOIRS, 'village'] as Role[]).map((r) => ROLES[r]), { icone: Medal, nom: 'Maire', regle: 'Élu le premier jour. Sa voix compte double.' }].map(({ icone: I, nom, regle }) => { return (
        <div key={nom} className="sepa regle-role"><span className="rond rose"><I size={20} strokeWidth={1.9} /></span><div><b>{nom}</b><p>{regle}</p></div></div>
      ); })}</Bloc>
      <Etiquette>La partie</Etiquette>
      <ol className="bloc">
        {['La nuit, chacun répond en secret.', 'Le matin, on voit qui manque, et sa carte.', 'Le village débat et fait sortir quelqu’un. Deux amoureux ne votent pas l’un contre l’autre.', 'Sans loup, le village gagne. Les loups gagnent dès qu’ils sont aussi nombreux que les autres.', 'Si un loup et un villageois s’aiment, ils ne gagnent qu’à deux, contre tous.'].map((t, i) => (
          <li key={t} className="sepa regle-partie"><span className="rose">{i + 1}</span><span>{t}</span></li>
        ))}
      </ol>
      <div className="pousse colle"><Bouton onClick={fermer}>J’ai compris</Bouton></div>
    </Etape>
  );
}

const PETITS: [Pouvoir | 'maire', string][] = [['voyante', 'Regarde une carte chaque nuit'], ['sorciere', 'Une potion de vie, une de mort'], ['chasseur', 'S’il sort, il emporte quelqu’un'], ['cupidon', 'Lie deux joueurs la première nuit'], ['fille', 'Peut espionner les loups'], ['voleur', 'Peut échanger sa carte au début'], ['maire', 'Élu, sa voix compte double']];
const iconeDe = (k: Role | 'maire') => (k === 'maire' ? Medal : ROLES[k].icone);
function PageRoles({ r, n, changer, fermer }: { r: Reglages; n: number; changer: (x: Partial<Reglages>) => void; fermer: () => void }) {
  const v = villageois(r, n);
  const mettre = (x: Partial<Reglages>) => {
    const neuf = regler({ ...r, ...x }, n);
    const perdu = POUVOIRS.find((k) => ({ ...r, ...x })[k] && !neuf[k]);
    if (perdu) dire(`Plus de carte pour ${ROLES[perdu].le} : ${n} joueurs, ${n + (neuf.voleur ? 2 : 0)} cartes`);
    changer(x);
  };
  return (
    <Etape cle="roles">
      <Nav titre="Rôles" versRetour={fermer} />
      <div style={{ marginTop: 16 }}><Bloc><div className="ligne" style={{ minHeight: 60 }}><PawPrint className="rose" size={22} strokeWidth={1.8} /><span className="fl">Loups-garous</span><span className="gris">{r.loups}</span><Compteur quoi="Un loup" bas={r.loups <= 1} haut={r.loups >= maxLoups(n)} moins={() => mettre({ loups: r.loups - 1 })} plus={() => mettre({ loups: r.loups + 1 })} /></div></Bloc></div>
      <div style={{ marginTop: 14 }}><Bloc>{PETITS.map(([k, quoi]) => { const I = iconeDe(k); return (
        <button key={k} type="button" role="switch" aria-checked={r[k]} className="ligne potion" style={{ minHeight: 66 }} onClick={() => mettre({ [k]: !r[k] })}>
          <I className="rose" size={22} strokeWidth={1.8} /><span className="fl"><b style={{ fontWeight: 400 }}>{k === 'maire' ? 'Maire' : ROLES[k].nom}</b><small className="plusieurs" style={{ fontSize: 14 }}>{quoi}</small></span><span className="bascule" data-oui={r[k] || undefined}><i /></span>
        </button>
      ); })}</Bloc></div>
      <p className="note">{v > 1 ? `${v} villageois complètent. ` : v ? 'Un villageois complète. ' : ''}{r.voleur ? `Avec le voleur, ${n + 2} cartes pour ${n} joueurs : deux restent au milieu.` : `${n} cartes pour ${n} joueurs.`}</p>
      <div className="pousse colle"><Bouton onClick={fermer}>C’est bon</Bouton></div>
    </Etape>
  );
}
const ICONES = { nuit: MoonStar, jour: Sunrise, maire: Medal, debat: MessagesSquare, vote: Vote, fin: Trophy } as const;
/** Le texte entre accolades change d'une partie à l'autre : il est en rose. */
export const marquer = (t: string) => t.split(/[{}]/).map((x, i) => (i % 2 ? <span key={i} className="rose">{x}</span> : x));
function PageTexte({ r, voix, fermer }: { r: Reglages; voix?: boolean; fermer: () => void }) {
  return (
    <Etape cle="texte">
      <Nav titre="Le texte à lire" versRetour={fermer} />
      <p className="sous" style={{ margin: '18px auto 0', maxWidth: 330 }}>L’app l’affiche phrase par phrase, avec les bons prénoms en rose.</p>
      {toutLeTexte(r, !voix).map(({ titre, role, phrases }) => { const I = role in ICONES ? ICONES[role as keyof typeof ICONES] : ROLES[role as Role].icone; return (
        <section key={titre} style={{ marginTop: 26 }}>
          <h2 className="titre-texte"><I className="rose" size={20} strokeWidth={1.8} />{titre}</h2>
          <Bloc>{phrases.map(({ si, dit }) => <p key={dit} className="sepa phrase">{si && <span className="gris">{si}{si === 'Ensuite' ? ', ' : ' : '}</span>}{marquer(dit)}</p>)}</Bloc>
        </section>
      ); })}
      <div className="pousse colle"><Bouton onClick={fermer}>C’est bon</Bouton></div>
    </Etape>
  );
}

type Personne = Tete & { id: string };
/** Les réglages gardés sur le téléphone, ou ceux conseillés pour ce nombre de joueurs. Il faut quelqu'un de plus pour raconter. */
function depart(total: number, narrateurs: Personne[], defaut?: string): Reglages {
  const { loup: g, sansAlcool } = local.lire();
  const narrateur = total <= MIN || g?.narrateur === null ? null : (narrateurs.find((x) => x.id === g?.narrateur) ?? narrateurs.find((x) => x.id === defaut) ?? narrateurs[0])?.id ?? null;
  const n = total - (narrateur ? 1 : 0);
  return regler({ ...conseil(n), ...(g?.n === n && g), narrateur, minutes: g?.minutes ?? 4, compte: g?.compte ?? (sansAlcool ? 'points' : 'gorgees') }, n);
}
/** `voix` : la partie se joue sur un seul téléphone, qui peut raconter la nuit à voix haute. `narrateurs` : ceux qui peuvent raconter. */
export function Options({ total, narrateurs, defaut, versRetour, lancer, attend, voix }: { total: number; narrateurs: Personne[]; defaut?: string; versRetour: string; lancer: (r: Reglages) => void; attend?: boolean; voix?: boolean }) {
  const [brut, setBrut] = useState(() => depart(total, narrateurs, defaut));
  const [page, setPage] = useState<'regles' | 'roles' | 'qui' | 'texte' | null>(null);
  const [qui, setQui] = useState('');
  const parle = useVoix();
  useEffect(() => seTaire, []);
  // Le narrateur est parti du salon pendant les réglages : l'hôte prend le relais.
  const conteur = brut.narrateur ? narrateurs.find((x) => x.id === brut.narrateur) ?? narrateurs.find((x) => x.id === defaut) ?? narrateurs[0] : undefined;
  const n = total - (conteur ? 1 : 0);
  const r = regler({ ...brut, narrateur: conteur?.id ?? null }, n);
  const noter = (neuf: Reglages, n: number) => { setBrut(neuf); local.changer({ loup: { ...neuf, n } }); };
  const changer = (x: Partial<Reglages>) => noter(regler({ ...r, ...x }, n), n);
  // Le nombre de joueurs change avec le narrateur : on repart des rôles conseillés.
  const raconter = (id: string | null) => { const m = total - (id ? 1 : 0); noter(regler({ ...r, ...(m !== n && conseil(m)), narrateur: id }, m), m); };
  const fermer = () => setPage(null);
  if (page === 'regles') return <Regles fermer={fermer} />;
  if (page === 'roles') return <PageRoles r={r} n={n} changer={changer} fermer={fermer} />;
  if (page === 'texte') return <PageTexte r={r} voix={voix} fermer={fermer} />;
  if (page === 'qui') { const elu = narrateurs.find((x) => x.id === qui); return (
    <Etape cle="qui">
      <Nav titre="Narrateur" versRetour={fermer} />
      <Choisir titre="Qui raconte ?" texte="Cette personne ne joue pas. Elle voit toutes les cartes et lit le texte." bouton={<Bouton desactive={!elu} onClick={() => { raconter(qui); fermer(); }}><span className="coupe">{elu ? `Choisir ${elu.prenom}` : 'Choisis quelqu’un'}</span></Bouton>}>
        <Grille gens={narrateurs} choisis={elu ? [elu.id] : []} choisir={setQui} />
      </Choisir>
    </Etape>
  ); }
  const pouvoirs = POUVOIRS.filter((k) => r[k]).length;
  return (
    <Etape cle="options">
      <Nav titre="Loup-Garou" versRetour={versRetour} droite={<Rond icone={CircleHelp} nom="Règles du jeu" onClick={() => setPage('regles')} />} />
      <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <IconeJeu nom="Loup-Garou" taille={52} />
        <div><h1 style={{ fontSize: 24, lineHeight: '28px', fontWeight: 600, letterSpacing: '-.016em' }}>Vous êtes {total}</h1><p className="petit">{conteur ? `${n} jouent, 1 raconte` : 'Tout le monde joue'}</p></div>
      </div>
      <Etiquette>Qui raconte la nuit ?</Etiquette>
      <Segments choix={[['oui', 'Un narrateur'], ['non', voix ? 'La voix' : 'Personne']]} valeur={conteur ? 'oui' : 'non'} changer={(v) => (v === 'non' ? raconter(null) : total <= MIN ? dire(`Il faut être ${MIN + 1} : ${MIN} joueurs, et quelqu’un pour raconter`) : raconter((narrateurs.find((x) => x.id === defaut) ?? narrateurs[0]).id))} />
      <p className="note">{conteur ? (voix ? `${conteur.prenom} garde le téléphone, lit le texte et ne joue pas.` : `${conteur.prenom} lit le texte et fait avancer la nuit, sans jouer.`) : voix ? 'Le téléphone lit les phrases tout seul, le son monté.' : 'Tout le monde joue. La nuit, chacun répond sur son écran.'}</p>
      {conteur ? <div style={{ marginTop: 12 }}><Bloc>
        <button type="button" className="ligne" onClick={() => { setQui(conteur.id); setPage('qui'); }}><Avatar emoji={conteur.emoji} photo={conteur.photo} taille={30} /><span className="fl">Narrateur</span><span className="gris coupe" style={{ maxWidth: '40%' }}>{conteur.prenom}</span><ChevronRight className="gris chevron" size={19} /></button>
        <Ligne icone={BookOpen} chevron onClick={() => setPage('texte')}>Le texte à lire</Ligne>
      </Bloc></div> : voix && <div style={{ marginTop: 12 }}><Bloc>
        <div className="ligne" style={{ paddingRight: 8 }}><Volume2 size={22} strokeWidth={1.8} /><span className="fl" style={{ whiteSpace: 'normal' }}>{parle === false ? 'Pas de voix française ici : quelqu’un devra lire à voix haute' : 'La voix du téléphone'}</span>{parle !== false && <button type="button" className="lien presse" style={{ flex: 'none' }} disabled={!parle} onClick={() => { parler(ouvre('fermer', { tour: 1, seul: false, fille: false, voix: true })); dire('Pas de son ? Enlève le mode silencieux'); }}>Écouter</button>}</div>
      </Bloc></div>}
      <Etiquette>La partie</Etiquette>
      <Bloc>
        <Ligne icone={Layers} valeur={<span className="combien">{[pluriel(r.loups, 'loup'), pouvoirs && pluriel(pouvoirs, 'pouvoir')].filter(Boolean).join(', ')}</span>} chevron onClick={() => setPage('roles')}>Rôles</Ligne>
        <div className="ligne"><Timer size={22} strokeWidth={1.8} /><span className="fl">Débat</span><span className="gris">{r.minutes} min</span><Compteur quoi="Une minute" bas={r.minutes <= 1} haut={r.minutes >= 10} moins={() => changer({ minutes: r.minutes - 1 })} plus={() => changer({ minutes: r.minutes + 1 })} /></div>
      </Bloc>
      <Etiquette>On compte</Etiquette>
      <Segments choix={[['gorgees', 'Des gorgées'], ['points', 'Des points']]} valeur={r.compte} changer={(compte) => changer({ compte })} />
      <p className="note">{r.compte === 'gorgees' ? 'L’abus d’alcool est dangereux pour la santé.' : 'Personne ne boit, on garde le score.'}</p>
      <div className="pousse colle"><Bouton attend={attend} onClick={() => lancer(r)}>Distribuer les cartes</Bouton></div>
    </Etape>
  );
}

// ------------------------------------------------------------- Morceaux d'écran
export const JEU = 'Loup-Garou';
export function FaceRole({ role, avec = [] }: { role: Role; avec?: Tete[] }) {
  const { icone: I, nom, texte } = ROLES[role];
  return (
    <div className="face face-role">
      <I size={92} strokeWidth={1.2} /><h1>{nom}</h1><p>{texte}</p>
      {avec.length > 0 && <div className="avec">{avec.map((a, i) => <Avatar key={i} emoji={a.emoji} photo={a.photo} taille={34} />)}<span>Avec {noms(avec)}</span></div>}
    </div>
  );
}
export function Puce({ role }: { role: Role }) {
  const { icone: I, nom } = ROLES[role];
  return <div className="role puce"><I size={20} strokeWidth={1.9} />{nom}</div>;
}
export const Puces = ({ roles }: { roles: Role[] }) => <div className="puces">{roles.map((r, i) => <motion.span key={i} initial={{ scale: 0, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 15, delay: 0.6 + i * 0.12 }}><Puce role={r} /></motion.span>)}</div>;

/** Des têtes à toucher. `marques` : ce qu'on ajoute au coin d'une tête (le choix d'un autre loup, une carte déjà vue). */
export function Grille({ gens, choisis, choisir, marques = {}, nom = 'Les joueurs' }: { gens: (Tete & { id: string })[]; choisis: string[]; choisir: (id: string) => void; marques?: Record<string, ReactNode>; nom?: string }) {
  return (
    <div className="bloc grille-tetes" role="group" aria-label={nom}>
      {gens.map((g) => { const oui = choisis.includes(g.id); return (
        <button key={g.id} type="button" className="place presse" aria-pressed={oui} onClick={() => choisir(g.id)}>
          <span className="tete"><Avatar emoji={g.emoji} photo={g.photo} taille={62} />{marques[g.id] && <span className="marque">{marques[g.id]}</span>}{oui && <motion.span className="fait" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 18 }}><Check size={13} strokeWidth={3} /></motion.span>}</span>
          <span className="nom"><span>{g.prenom}</span></span>
        </button>
      ); })}
    </div>
  );
}
/** Deux grandes cases, pour un pari ou un second vote. */
export function Duel({ choix, choisi, choisir }: { choix: { id: string; nom: string; image: ReactNode }[]; choisi: string | null; choisir: (id: string) => void }) {
  return <div className="duel" role="radiogroup">{choix.map((c) => <button key={c.id} type="button" role="radio" aria-checked={c.id === choisi} className="presse" onClick={() => choisir(c.id)}>{c.image}<span>{c.nom}</span></button>)}</div>;
}
/** Une étiquette arrondie, avec l'icône d'un moment du jour. */
export const Repere = ({ icone: I, children }: { icone: LucideIcon; children: ReactNode }) => <div className="role puce"><I size={20} strokeWidth={1.9} />{children}</div>;
/** Les deux cartes du milieu, pour le voleur. `choisir(null)` : il garde la sienne. */
export function Voler({ cartes, oblige, choisir, attend }: { cartes: Role[]; oblige: boolean; choisir: (k: 0 | 1 | null) => void; attend?: boolean }) {
  const deux = cartes.every((r) => r === 'loup');
  return <>
    <div className="puces" style={{ marginTop: 14 }}><Puce role="voleur" /></div>
    <div style={{ margin: '16px 0 28px' }}><Titre sous={deux ? 'Les deux cartes sont des loups. Prends-en une, tu rejoins la meute.' : oblige ? 'Il n’y a aucun loup en jeu. Prends celui-là : ce sera toi.' : 'Touche une carte pour la prendre. Personne ne le saura.'}>{oblige ? 'Pas le choix' : 'Tu en prends une ?'}</Titre></div>
    <div className="duel">{cartes.map((r, i) => { const { icone: I, nom } = ROLES[r]; return <button key={i} type="button" className="presse mini" disabled={attend || (oblige && r !== 'loup')} onClick={() => choisir(i as 0 | 1)}><I size={64} strokeWidth={1.3} /><span>{nom}</span></button>; })}</div>
    {!oblige && <div className="pousse colle"><Bouton genre="sec" attend={attend} onClick={() => choisir(null)}>Garder ma carte</Bouton></div>}
  </>;
}
/** Un écran « touche quelqu'un » : un rôle, une question, les têtes, un bouton. */
export function Choisir({ role, repere, titre, texte, apres, children, bouton }: { role?: Role; repere?: ReactNode; titre: string; texte: ReactNode; apres?: ReactNode; children: ReactNode; bouton: ReactNode }) {
  return <>
    {(role || repere) && <div className="puces" style={{ marginTop: 14 }}>{repere ?? <Puce role={role!} />}</div>}
    <div style={{ margin: '16px 0 20px' }}><Titre sous={texte}>{titre}</Titre></div>
    {children}
    {apres}
    <div className="pousse colle" style={{ gap: 10 }}>{bouton}</div>
  </>;
}
export const MAIRE = <Medal role="img" aria-label="Maire" size={16} strokeWidth={2.2} />;
/** Toutes les cartes connues, avec un cœur pour les amoureux et une médaille pour le maire. */
export function Cartes({ joueurs, amour, estompe, maire }: { joueurs: Joueur[]; amour?: string[] | null; estompe?: boolean; maire?: string | null }) {
  return (
    <div className="bloc grille-tetes grille-roles">
      {joueurs.map((j) => (
        <div key={j.id} className="place" style={{ opacity: estompe && j.sorti ? 0.5 : 1 }}>
          <span className="tete"><Avatar emoji={j.emoji} photo={j.photo} taille={58} />{amour?.includes(j.id) && <span className="marque" role="img" aria-label="En couple"><Heart size={15} strokeWidth={2.4} /></span>}{j.id === maire && <span className="marque maire">{MAIRE}</span>}</span>
          <span className="nom"><span>{j.prenom}</span></span>
          <span className="quoi" data-loup={j.role === 'loup' || undefined}>{j.role ? ROLES[j.role].nom : 'En jeu'}</span>
        </div>
      ))}
    </div>
  );
}
export const Image = ({ icone: I, taille = 132 }: { icone: LucideIcon; taille?: number }) => <motion.span className="rose image" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 18 }}><I size={taille} strokeWidth={1.1} /></motion.span>;
/** Une carte retournée par la voyante. */
export function CarteVue({ qui, role }: { qui: Tete; role: Role }) {
  const { icone: I, le } = ROLES[role];
  return <div className="carte-vue"><motion.div className="carte-face" data-jeu={JEU} initial={{ rotateY: -90 }} animate={{ rotateY: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 24, delay: 0.15 }}><div className="face face-role" style={{ inset: '0 24px' }}><I size={100} strokeWidth={1.2} /><h1>{qui.prenom} est<br />{le}</h1></div></motion.div></div>;
}

/** Les deux potions. `victime` est absente s'il n'y a personne à sauver, ou si la potion de vie a servi. */
export function Potions({ victime, vie, mort, gens, bouton }: { victime: Tete | null; vie: boolean; mort: boolean; gens: (Tete & { id: string })[]; bouton: (sauver: boolean, poison: string | null) => ReactNode }) {
  const [sauver, setSauver] = useState(false);
  const [poison, setPoison] = useState<string | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const cible = gens.find((g) => g.id === poison);
  const lu = (a: string, b: string) => <span className="fl"><b>{a}</b><small>{b}</small></span>;
  return <>
    <div className="grande-tete" style={{ padding: '14px 0' }}>
      {victime ? <Avatar emoji={victime.emoji} photo={victime.photo} taille={112} /> : <Image icone={FlaskRound} taille={92} />}
      <h2 className="h1 plus-petit" style={{ marginTop: 16 }}>{victime ? `Les loups ont choisi ${victime.prenom}` : vie ? 'Les loups n’ont choisi personne' : mort ? 'Il te reste la potion de mort' : 'Tu n’as plus de potion'}</h2>
      <p className="sous">{victime || (vie && mort) ? 'Chaque potion ne sert qu’une fois.' : vie || mort ? (vie ? 'Garde ta potion de vie pour une autre nuit.' : 'Sans potion de vie, tu ne vois plus la victime.') : 'Attends un peu avant de te rendormir.'}</p>
    </div>
    <Bloc>
      <button type="button" role="switch" aria-checked={sauver} disabled={!victime} className="ligne potion" onClick={() => setSauver(!sauver)}><span className="rond rose"><HeartPulse size={24} strokeWidth={1.8} /></span>{lu('Potion de vie', victime ? `Sauver ${victime.prenom}` : vie ? 'Personne à sauver' : 'Déjà utilisée')}{victime && <span className="bascule" data-oui={sauver || undefined}><i /></span>}</button>
      <button type="button" disabled={!mort} className="ligne potion" onClick={() => setOuvert(true)}><span className="rond rose"><Skull size={24} strokeWidth={1.8} /></span>{lu('Potion de mort', cible ? `Empoisonner ${cible.prenom}` : mort ? 'Personne' : 'Déjà utilisée')}{mort && <ChevronRight size={20} className="gris chevron" />}</button>
    </Bloc>
    <div className="pousse colle">{bouton(sauver, poison)}</div>
    <Feuille ouverte={ouvert} fermer={() => { setOuvert(false); setPoison(null); }} nom="Qui empoisonner ?" annuler="Personne">
      <h2 style={{ padding: '20px 18px 0', fontSize: 21, lineHeight: '26px', fontWeight: 600, textAlign: 'center' }}>Qui empoisonner ?</h2>
      <div className="dans-feuille"><Grille gens={gens} choisis={poison ? [poison] : []} choisir={(id) => { setPoison(id); setOuvert(false); }} /></div>
    </Feuille>
  </>;
}

// ------------------------------------------------------------- Qui sort ?
const restent = (n: number | null) => (n === null ? 'Il reste des loups parmi vous.' : n === 1 ? 'Il reste un loup parmi vous.' : `Il reste ${n} loups parmi vous.`);
export type Sorties = { phase: 'matin' | 'chasse' | 'tir' | 'sortie'; jour: boolean; sortis: Connu[]; tireur: Connu | null; chasseur?: Tete; gagnant: Gagnant | null; loups: number | null; amour: string[] | null };
function dites({ phase, jour, sortis, tireur, chasseur, gagnant, loups, amour }: Sorties) {
  const qui = noms(sortis);
  const s = sortis.length > 1;
  const nuit = jour ? `${qui} ne se réveille${s ? 'nt' : ''} pas` : `${qui} ${s ? 'sortent' : 'sort'} de la partie`;
  const titre = phase === 'chasse' && s ? `${tireur?.prenom ?? 'Le chasseur'} choisit sa cible`
    : phase === 'tir' ? (sortis.length ? `${chasseur?.prenom ?? 'Le chasseur'} emporte ${qui}` : 'Le chasseur n’a pas tiré')
    : phase === 'matin' && !sortis.length ? 'Tout le monde se réveille' : nuit;
  const couple = !!amour && amour.every((id) => sortis.some((j) => j.id === id));
  const seul = sortis.length === 1 ? sortis[0].role : null;
  const debut = couple ? 'Cupidon les avait liés. Quand l’un sort, l’autre le suit.'
    : phase === 'matin' && !sortis.length ? 'Personne n’est sorti cette nuit.'
    : phase === 'tir' ? (!sortis.length ? 'Le temps est passé.' : seul === 'loup' ? 'Joli tir.' : 'Raté.')
    : phase === 'sortie' ? (seul === 'loup' ? 'Bien vu.' : 'Raté.')
    : seul === 'loup' ? 'Un loup en moins.' : seul ? 'Le village perd un des siens.' : '';
  const fin = tireur ? 'Et le chasseur ne part jamais seul.'
    : gagnant === 'village' ? 'Il n’y a plus de loup.' : gagnant === 'loups' ? 'Les loups sont aussi nombreux que les autres.' : gagnant === 'amoureux' ? 'Il ne reste que les amoureux.' : gagnant ? 'Il ne reste personne.' : restent(loups);
  return { titre, texte: `${phase === 'chasse' || (tireur && !couple) ? '' : debut} ${fin}`.trim() };
}
export function Sortie({ s, compte, moi, children }: { s: Sorties; compte: Reglages['compte']; moi?: string; children: ReactNode }) {
  const { titre, texte } = dites(s);
  const boivent = compte === 'gorgees' && !(s.phase === 'chasse' && s.sortis.length > 1) ? s.sortis.filter((j) => !j.parti) : [];
  const n = s.sortis.length;
  const vus = s.phase === 'chasse' && s.tireur ? [s.tireur] : s.sortis;
  const t = vus.length > 2 ? 104 : vus.length > 1 ? 132 : 164;
  return <>
    <div className="grande-tete">
      {vus.length ? <div className="egaux">{vus.map((j, i) => <motion.span key={j.id} initial={{ scale: 1.25, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18, delay: i * 0.12 }}><Avatar emoji={j.emoji} photo={j.photo} taille={t} /></motion.span>)}</div>
        : <Image icone={s.phase === 'tir' ? Crosshair : Sunrise} />}
      {vus.length > 0 && <Puces roles={vus.map((j) => j.role)} />}
      <h1 className={`h1${n > 1 ? ' plus-petit' : ''}`} style={{ marginTop: 14 }}>{titre}</h1>
      <p className="sous" style={{ marginTop: 10, maxWidth: 320 }}>{texte}</p>
    </div>
    <div className="pousse colle">
      {boivent.length > 0 && <Gorgee combien={boivent.length > 1 ? '1 gorgée chacun' : undefined}>{boivent.length > 1 ? `Pour ${boivent.length === 2 ? 'eux deux' : `eux ${['trois', 'quatre'][boivent.length - 3] ?? 'tous'}`}` : `Pour ${boivent[0].id === moi ? 'toi' : boivent[0].prenom}, tout de suite`}</Gorgee>}
      {children}
    </div>
  </>;
}
/** Ce qui suit une sortie. `maire` : `elire` s'il en faut un, `suite` s'il vient de sortir. */
export const suiteSortie = (s: { gagnant: Gagnant | null; tireur: unknown; jour: boolean }, maire?: 'elire' | 'suite' | null) => (s.gagnant ? 'Voir le résultat' : s.tireur ? 'Choisir sa cible' : maire === 'suite' ? 'Choisir un nouveau maire' : s.jour ? (maire === 'elire' ? 'Élire le maire' : 'Lancer le débat') : 'La nuit tombe');
/** L'annonce du nouveau maire. */
export function Mairie({ qui, texte, children }: { qui: Tete; texte?: string; children: ReactNode }) {
  return <>
    <div className="grande-tete">
      <motion.span style={{ position: 'relative', display: 'flex' }} initial={{ scale: 1.25, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}><Avatar emoji={qui.emoji} photo={qui.photo} taille={164} /><motion.span className="medaille" initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 14, delay: 0.35 }}><Medal size={26} strokeWidth={2} /></motion.span></motion.span>
      <h1 className="h1 plus-petit" style={{ marginTop: 24 }}>{qui.prenom} prend la mairie</h1>
      <p className="sous" style={{ maxWidth: 330 }}>{texte ?? `Sa voix compte double, et en cas d’égalité, sa décision suffit. Si ${qui.prenom} sort, quelqu’un prend la suite.`}</p>
    </div>
    <div className="pousse">{children}</div>
  </>;
}

// ------------------------------------------------------------- Fin de partie
const FINS: Record<Gagnant, { titre: string; texte: (amoureux: string) => string }> = {
  village: { titre: 'Le village a gagné', texte: () => 'Tous les loups sont sortis.' },
  loups: { titre: 'Les loups ont gagné', texte: () => 'Ils sont aussi nombreux que les autres.' },
  amoureux: { titre: 'L’amour a gagné', texte: (a) => `${a} restent en tête à tête.` },
  personne: { titre: 'Personne n’a survécu', texte: () => 'Il n’y a plus de village, ni de loups.' },
};
export function Fin({ gagnant, joueurs, amour, compte, profil, children }: { gagnant: Gagnant; joueurs: (Connu & { score: number })[]; amour: string[] | null; compte: Reglages['compte']; profil?: number; children: ReactNode }) {
  // Première partie finie : l'accueil proposera d'ajouter l'app à l'écran d'accueil.
  useEffect(() => { if (local.lire().installer === 'non') local.changer({ installer: 'propose' }); sentir('succes'); }, []);
  const { titre, texte } = FINS[gagnant];
  const la = joueurs.filter((j) => !j.parti);
  const gagnants = la.filter((j) => aGagne(j, gagnant, amour));
  const perdants = la.filter((j) => !aGagne(j, gagnant, amour));
  const scores = la.filter((j) => j.score > 0).sort((a, b) => b.score - a.score);
  const t = Math.min(gagnants.length < 4 ? 72 : 58, Math.floor(320 / (gagnants.length * 0.72 + 0.28)));
  const points = Math.round(useCompteur(profil ?? 0));
  const partager = async () => {
    const text = `Loup-Garou : ${titre.toLowerCase()}. Les loups étaient ${noms(joueurs.filter((j) => j.role === 'loup'))}.`.replace('Les loups étaient', joueurs.filter((j) => j.role === 'loup').length > 1 ? 'Les loups étaient' : 'Le loup était');
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); dire('Résultat copié'); } } catch (e) { if ((e as Error).name !== 'AbortError') dire('Le résultat n’a pas pu être copié', true); }
  };
  return <>
    <Nav titre="Fin de partie" sansRetour droite={<Rond icone={Share} nom="Partager le résultat" onClick={() => void partager()} />} />
    <div className="pile" style={{ marginTop: 12, minHeight: 60, justifyContent: 'center', '--t': `${t}px`, '--sur': 'var(--fond)' } as object}>
      {gagnants.length ? gagnants.map((g, i) => <motion.span key={g.id} style={{ display: 'flex' }} initial={{ y: 40, scale: 0.4, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 14, delay: 0.15 + i * 0.07 }}><Avatar emoji={g.emoji} photo={g.photo} taille={t} /></motion.span>) : <span className="rose" style={{ border: 0 }}><Skull size={72} strokeWidth={1.2} /></span>}
    </div>
    <h1 className="h1 plus-petit" style={{ margin: '10px 0 0' }}>{titre}</h1>
    <p className="sous" style={{ margin: '3px 0 16px', fontSize: 17, lineHeight: '22px' }}>{texte(noms(joueurs.filter((j) => amour?.includes(j.id))))}</p>
    <Cartes joueurs={joueurs} amour={amour} />
    {compte === 'points' && scores.length > 0 && <>
      <Etiquette>Le score de la soirée</Etiquette>
      <Bloc>{scores.map((j) => <div key={j.id} className="ligne"><Avatar emoji={j.emoji} photo={j.photo} taille={38} /><span className="fl">{j.prenom}</span><span className="gris">{pluriel(j.score, 'point')}</span></div>)}</Bloc>
    </>}
    {((compte === 'gorgees' && perdants.length > 0) || profil !== undefined) && <div style={{ marginTop: 12 }}><Bloc>
      {compte === 'gorgees' && perdants.length > 0 && <div className="ligne"><Beer size={22} strokeWidth={1.8} /><span className="fl" style={{ whiteSpace: 'normal' }}>{perdants.length < 4 ? `Pour ${noms(perdants)}` : gagnants.length ? 'Pour tous les autres' : 'Pour tout le monde'}</span><span className="gris">2 gorgées</span></div>}
      {profil !== undefined && <div className="ligne"><Trophy size={21} strokeWidth={1.8} /><span className="fl">Sur ton profil</span><span className="gris">+{points} points</span></div>}
    </Bloc></div>}
    <div className="pousse" style={{ gap: 10 }}>{children}</div>
  </>;
}
