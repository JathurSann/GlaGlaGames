import { Beer, Check, ChevronRight, CircleHelp, Crosshair, Eye, FlaskRound, Heart, HeartPulse, House, PawPrint, Share, Skull, Sunrise, Timer, Trophy, Volume2, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { local } from '../../lib/local';
import { pluriel } from '../../lib/regles';
import { sentir } from '../../lib/sensations';
import { Avatar, Bascule, Bloc, Bouton, Etiquette, IconeJeu, Nav, Rond, Segments, Titre, useCompteur } from '../../ui/base';
import { dire, Feuille } from '../../ui/calques';
import { Compteur, Etape, Gorgee, type Tete } from '../undercover/pieces';
import { aGagne, conseil, maxLoups, POUVOIRS, regler, type Gagnant, type Reglages, type Role } from './regles';
import { parler, seTaire, useVoix } from './voix';

export type Joueur = Tete & { id: string; role: Role | null; sorti: boolean; parti?: boolean };
type Connu = Joueur & { role: Role };
export const ROLES: Record<Role, { icone: LucideIcon; nom: string; le: string; texte: string; regle: string }> = {
  loup: { icone: PawPrint, nom: 'Loup-garou', le: 'loup-garou', texte: 'Chaque nuit, les loups choisissent une victime.', regle: 'Une victime par nuit, choisie entre loups.' },
  voyante: { icone: Eye, nom: 'Voyante', le: 'la voyante', texte: 'Chaque nuit, tu regardes la carte d’un joueur.', regle: 'Elle regarde une carte chaque nuit.' },
  sorciere: { icone: FlaskRound, nom: 'Sorcière', le: 'la sorcière', texte: 'Une potion pour sauver, une pour tuer. Une seule fois chacune.', regle: 'Une potion pour sauver, une pour tuer.' },
  chasseur: { icone: Crosshair, nom: 'Chasseur', le: 'le chasseur', texte: 'Si tu sors, tu emportes quelqu’un avec toi.', regle: 'S’il sort, il emporte quelqu’un.' },
  cupidon: { icone: Heart, nom: 'Cupidon', le: 'Cupidon', texte: 'La première nuit, tu choisis deux amoureux.', regle: 'Il lie deux joueurs, qui sortent ensemble.' },
  village: { icone: House, nom: 'Villageois', le: 'du village', texte: 'Pas de pouvoir. Écoute, doute et vote.', regle: 'Pas de pouvoir, mais une voix au vote.' },
};
/** « Maud, Tom et Léa » */
export const et = (noms: string[]) => (noms.length < 2 ? noms.join('') : `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`);
const noms = (t: Tete[]) => et(t.map((j) => j.prenom));

// ------------------------------------------------------------- Règles et réglages
function Regles({ fermer }: { fermer: () => void }) {
  return (
    <Etape cle="regles">
      <Nav titre="Les règles" versRetour={fermer} />
      <Etiquette>Les rôles</Etiquette>
      <Bloc>{(['loup', 'voyante', 'sorciere', 'chasseur', 'cupidon', 'village'] as Role[]).map((r) => { const { icone: I, nom, regle } = ROLES[r]; return (
        <div key={r} className="sepa regle-role"><span className="rond rose"><I size={20} strokeWidth={1.9} /></span><div><b>{nom}</b><p>{regle}</p></div></div>
      ); })}</Bloc>
      <Etiquette>La partie</Etiquette>
      <ol className="bloc">
        {['La nuit, chacun répond en secret.', 'Le matin, on voit qui manque, et sa carte.', 'Le village débat et fait sortir quelqu’un.', 'Sans loup, le village gagne. Les loups gagnent dès qu’ils sont aussi nombreux que les autres.', 'Si un loup et un villageois s’aiment, ils ne gagnent qu’à deux, contre tous.'].map((t, i) => (
          <li key={t} className="sepa regle-partie"><span className="rose">{i + 1}</span><span>{t}</span></li>
        ))}
      </ol>
      <div className="pousse"><Bouton onClick={fermer}>J’ai compris</Bouton></div>
    </Etape>
  );
}

/** Les réglages gardés sur le téléphone, ou ceux conseillés pour ce nombre de joueurs. */
function depart(n: number): Reglages {
  const { loup: g, sansAlcool } = local.lire();
  return regler({ ...conseil(n), ...(g?.n === n && g), minutes: g?.minutes ?? 4, compte: g?.compte ?? (sansAlcool ? 'points' : 'gorgees') }, n);
}
/** `voix` : la partie se joue sur un seul téléphone, qui raconte la nuit à voix haute. */
export function Options({ n, versRetour, lancer, attend, voix }: { n: number; versRetour: string; lancer: (r: Reglages) => void; attend?: boolean; voix?: boolean }) {
  const [brut, setBrut] = useState(() => depart(n));
  const [regles, setRegles] = useState(false);
  const parle = useVoix();
  useEffect(() => seTaire, []);
  const r = regler(brut, n);
  const changer = (x: Partial<Reglages>) => { const neuf = regler({ ...r, ...x }, n); setBrut(neuf); local.changer({ loup: { ...neuf, n } }); };
  if (regles) return <Regles fermer={() => setRegles(false)} />;
  const pouvoirs = POUVOIRS.filter((k) => r[k]).length;
  const reste = n - r.loups - pouvoirs;
  return (
    <Etape cle="options">
      <Nav titre="Loup-Garou" versRetour={versRetour} droite={<Rond icone={CircleHelp} nom="Règles du jeu" onClick={() => setRegles(true)} />} />
      <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <IconeJeu nom="Loup-Garou" taille={52} />
        <div><h1 style={{ fontSize: 24, lineHeight: '28px', fontWeight: 600, letterSpacing: '-.016em' }}>Vous êtes {n}</h1><p className="petit">{[pluriel(r.loups, 'loup'), pouvoirs && pluriel(pouvoirs, 'pouvoir'), reste && `${reste} villageois`].filter(Boolean).join(', ')}</p></div>
      </div>
      <Etiquette>Rôles</Etiquette>
      <Bloc>
        <div className="ligne"><PawPrint size={22} strokeWidth={1.8} /><span className="fl">Loups-garous</span><span className="gris">{r.loups}</span><Compteur quoi="Un loup" bas={r.loups <= 1} haut={r.loups >= maxLoups(n)} moins={() => changer({ loups: r.loups - 1 })} plus={() => changer({ loups: r.loups + 1 })} /></div>
        {POUVOIRS.map((k) => <Bascule key={k} icone={ROLES[k].icone} oui={r[k]} changer={(v) => changer({ [k]: v })}>{ROLES[k].nom}</Bascule>)}
      </Bloc>
      <Etiquette>Règles</Etiquette>
      <Bloc>
        <div className="ligne"><Timer size={22} strokeWidth={1.8} /><span className="fl">Débat</span><span className="gris">{r.minutes} min</span><Compteur quoi="Une minute" bas={r.minutes <= 1} haut={r.minutes >= 10} moins={() => changer({ minutes: r.minutes - 1 })} plus={() => changer({ minutes: r.minutes + 1 })} /></div>
        {voix && <div className="ligne" style={{ paddingRight: 8 }}><Volume2 size={22} strokeWidth={1.8} /><span className="fl" style={{ whiteSpace: 'normal' }}>La voix raconte la nuit</span>{parle !== false && <button type="button" className="lien presse" style={{ flex: 'none' }} disabled={!parle} onClick={() => { parler('La nuit tombe sur le village. Fermez les yeux.'); dire('Pas de son ? Enlève le mode silencieux'); }}>Écouter</button>}</div>}
      </Bloc>
      {voix && parle === false && <p className="note">Ce téléphone n’a pas de voix française : quelqu’un devra lire les phrases à voix haute.</p>}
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
/** Un écran « touche quelqu'un » : un rôle, une question, les têtes, un bouton. */
export function Choisir({ role, titre, texte, apres, children, bouton }: { role?: Role; titre: string; texte: ReactNode; apres?: ReactNode; children: ReactNode; bouton: ReactNode }) {
  return <>
    {role && <div className="puces" style={{ marginTop: 14 }}><Puce role={role} /></div>}
    <div style={{ margin: '16px 0 20px' }}><Titre sous={texte}>{titre}</Titre></div>
    {children}
    {apres}
    <div className="pousse colle" style={{ gap: 10 }}>{bouton}</div>
  </>;
}
/** Toutes les cartes connues, avec un cœur pour les amoureux. */
export function Cartes({ joueurs, amour, estompe }: { joueurs: Joueur[]; amour?: string[] | null; estompe?: boolean }) {
  return (
    <div className="bloc grille-tetes grille-roles">
      {joueurs.map((j) => (
        <div key={j.id} className="place" style={{ opacity: estompe && j.sorti ? 0.5 : 1 }}>
          <span className="tete"><Avatar emoji={j.emoji} photo={j.photo} taille={58} />{amour?.includes(j.id) && <span className="marque" role="img" aria-label="En couple"><Heart size={15} strokeWidth={2.4} /></span>}</span>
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
const restent = (n: number) => (n === 1 ? 'Il reste un loup parmi vous.' : `Il reste ${n} loups parmi vous.`);
export type Sorties = { phase: 'matin' | 'chasse' | 'tir' | 'sortie'; jour: boolean; sortis: Connu[]; tireur: Connu | null; chasseur?: Tete; gagnant: Gagnant | null; loups: number; amour: string[] | null };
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
export const suiteSortie = (s: { gagnant: Gagnant | null; tireur: unknown; jour: boolean }) => (s.gagnant ? 'Voir le résultat' : s.tireur ? 'Choisir sa cible' : s.jour ? 'Lancer le débat' : 'La nuit tombe');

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
