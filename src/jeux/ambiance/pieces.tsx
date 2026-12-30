import { ArrowDown, ArrowUp, Beer, CircleHelp, Flame, Layers, LogOut, MessageCircle, Minus, Plus, RefreshCw, Repeat, Share, Sparkles, Star, Trophy, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { local } from '../../lib/local';
import { pluriel } from '../../lib/regles';
import { sentir } from '../../lib/sensations';
import { Avatar, Bascule, Bloc, Bouton, Etiquette, IconeJeu, Nav, Rond, Segments, useCompteur } from '../../ui/base';
import { dire } from '../../ui/calques';
import { jeuDe } from '../catalogue';
import { Etape, Presence, Question, type Tete } from '../undercover/pieces';
import { bornes, camps, de, depouiller, gagnants, NOMS, regler, type CleJeu, type Coup, type JoueurAmbiance, type Niveau, type Reglages, type Reponse, type Table } from './regles';

export type Trouver = (id: string) => Tete;
const RESSORT = { type: 'spring', stiffness: 380, damping: 26 } as const;
const liste = (t: string[]) => (t.length < 2 ? t.join('') : `${t.slice(0, -1).join(', ')} et ${t.at(-1)}`);
const presents = <J extends { parti: boolean }>(joueurs: J[]) => joueurs.filter((j) => !j.parti);
const couleurs = (jeu: CleJeu) => { const { fond, encre } = jeuDe(NOMS[jeu]); return { background: fond, color: encre }; };

/** Un double appui ne joue qu'une fois : les boutons d'une nouvelle étape attendent un instant. */
export function useUnSeulAppui(coup: number) {
  const depuis = useRef(0);
  const vu = useRef(coup);
  if (vu.current !== coup) { vu.current = coup; depuis.current = Date.now(); }
  return (f: () => void) => () => { if (Date.now() - depuis.current > 420) f(); };
}

// ------------------------------------------------------------- Cadre
/** Où on en est, la sortie, et le temps qui reste. */
export function Haut({ p, part, quitter }: { p: Table; part?: number; quitter: () => void }) {
  return <>
    <header className="nav">
      <span className="reste" role="img" aria-label={`${p.jeu === 'action' ? 'Tour' : 'Phrase'} ${p.numero} sur ${p.total}`}>{p.numero}/{p.total}</span>
      <div className="nav-titre">{NOMS[p.jeu]}</div>
      <span className="reste" style={{ justifyContent: 'flex-end' }}><Rond icone={LogOut} nom="Quitter la partie" onClick={quitter} /></span>
    </header>
    {part !== undefined ? <div className="temps-barre" role="img" aria-label="Temps qui reste"><i data-urgent={part < 0.25 || undefined} style={{ transform: `scaleX(${part})` }} /></div> : <div className="temps-vide" />}
  </>;
}
const Changer = ({ onClick, sec }: { onClick: () => void; sec?: boolean }) => <button type="button" className="changer presse" data-sec={sec || undefined} aria-label="Changer la phrase" onClick={onClick}><RefreshCw size={20} strokeWidth={2} /></button>;
/** La phrase en grand. Sa taille suit sa longueur, pour qu'elle tienne toujours dans la carte. */
export function CartePhrase({ p, intro, changer, basse }: { p: Table; intro: ReactNode; changer?: () => void; basse?: boolean }) {
  const n = p.texte?.length ?? 0;
  const taille = Math.round((n > 64 ? 28 : n > 44 ? 32 : 36) * (basse && n > 30 ? 0.86 : 1));
  return (
    <motion.div key={p.coup} className="carte-phrase" data-basse={basse || undefined} style={{ ...couleurs(p.jeu), '--taille': `${taille}px` } as CSSProperties} initial={{ rotateY: 60, opacity: 0 }} animate={{ rotateY: 0, opacity: 1, transitionEnd: { transform: 'none' } }} transition={RESSORT}>
      <div className="carte-intro">{intro}</div>
      <h1>{p.texte}</h1>
      {changer && <Changer onClick={changer} />}
    </motion.div>
  );
}
/** Pour qui sont la gorgée ou le point. */
const Pour = ({ children, points, rien }: { children: ReactNode; points?: boolean; rien?: boolean }) => { const I = points ? Star : Beer; return <Bloc><div className="ligne" style={{ minHeight: 60 }}><I size={22} strokeWidth={1.8} /><span className="fl" style={{ whiteSpace: 'normal' }}>{children}</span>{!rien && <span className="gris">{points ? '1 point' : '1 gorgée'}</span>}</div></Bloc>; };
export const Attend = ({ children }: { children: ReactNode }) => <p className="gris attend">{children}</p>;

// ------------------------------------------------------------- Une question à tout le monde
const Titre3 = ({ changer }: { changer?: () => void }) => <div className="tu-preferes"><h1>Tu préfères…</h1>{changer && <Changer sec onClick={changer} />}</div>;
export function DeuxChoix({ p, choisir, changer }: { p: Table; choisir?: (r: Reponse) => void; changer?: () => void }) {
  const fonds = { a: 'linear-gradient(150deg,#DB379A,#D61F8C 70%)', b: jeuDe(NOMS.preferes).fond };
  const un = (r: 'a' | 'b', texte: string | null) => {
    const props = { className: 'un-choix', style: { background: fonds[r] } };
    const t = <span>{texte}</span>;
    return choisir ? <button type="button" {...props} className="un-choix presse doux" onClick={() => choisir(r)}>{t}</button> : <div {...props}>{t}</div>;
  };
  return <>
    <Titre3 changer={changer} />
    <motion.div key={p.coup} className="deux-choix" initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1, transitionEnd: { transform: 'none' } }} transition={RESSORT}>{un('a', p.texte)}<span className="ou" aria-hidden>ou</span>{un('b', p.texte_b)}</motion.div>
  </>;
}
/** En salon : la phrase et les réponses secrètes. `qui` : le joueur sans téléphone qui répond ici. */
export function Repondre({ p, qui, repondre, changer }: { p: Table; qui?: string; repondre: (r: Reponse) => void; changer?: () => void }) {
  const passe = <div style={{ display: 'flex' }}><button type="button" className="lien" onClick={() => repondre('passe')}>Je passe</button></div>;
  if (p.jeu === 'preferes') return <><DeuxChoix p={p} choisir={repondre} changer={changer} />{qui && <p className="note">C’est {qui} qui choisit.</p>}<div className="pousse" style={{ paddingTop: 10 }}>{passe}</div></>;
  return <>
    <CartePhrase p={p} intro="Je n’ai jamais…" changer={changer} />
    {qui && <p className="note">C’est {qui} qui répond.</p>}
    <div className="pousse" style={{ gap: 6, paddingTop: 16 }}>
      <div className="grands"><Bouton genre="sec" onClick={() => repondre('non')}>Jamais</Bouton><Bouton onClick={() => repondre('oui')}>Je l’ai fait</Bouton></div>{passe}
    </div>
  </>;
}
export function Attente({ gens, children }: { gens: (Tete & { id: string; fait: boolean; absent?: boolean })[]; children: ReactNode }) {
  const n = gens.filter((g) => g.fait).length;
  return <>
    <h1 className="h1 plus-petit" style={{ marginTop: 24 }}>{pluriel(n, 'réponse')} sur {gens.length}</h1>
    <p className="sous">On découvre tout quand chacun a répondu.</p>
    <Presence gens={gens} />
    <div className="pousse colle">{children}</div>
  </>;
}

const Tetes = ({ gens, tete }: { gens: { id: string }[]; tete: Trouver }) => <div className="tetes">{gens.map((g) => { const t = tete(g.id); return <div key={g.id} className="place"><Avatar emoji={t.emoji} photo={t.photo} taille={gens.length > 8 ? 44 : 52} /><span className="nom"><span>{t.prenom}</span></span></div>; })}</div>;
/** Les réponses de Je n'ai jamais. `moi` : ma place en salon. */
export function ResultatJamais({ p, nombre, moi, tete, children }: { p: Table; nombre: number; moi: string; tete: Trouver; children: ReactNode }) {
  const oui = p.joueurs.filter((j) => j.reponse === 'oui');
  const non = p.joueurs.filter((j) => j.reponse === 'non');
  const passe = p.joueurs.filter((j) => j.reponse === 'passe');
  const points = p.reglages.compte === 'points';
  const noms = (l: { id: string }[]) => l.map((j) => tete(j.id).prenom);
  const cache = !p.reglages.montrer;
  const seul = !cache && nombre === 1 ? tete(oui[0].id) : null;
  const jeLaiFait = oui.some((j) => j.id === moi);
  const bloc = (titre: string, l: { id: string }[]) => l.length > 0 && <div className="bloc bloc-tetes"><h2>{titre}</h2><Tetes gens={l} tete={tete} /></div>;
  return <>
    <div className="rappel" style={couleurs('jamais')}>Je n’ai jamais {p.texte}</div>
    <h1 className="h1 plus-petit" aria-live="polite" style={{ margin: '22px 0 8px' }}>{!nombre ? 'Personne ?' : seul ? (jeLaiFait ? 'Raconte !' : `${seul.prenom}, raconte`) : nombre === 1 ? '1 seule personne l’a fait' : `${nombre} l’ont fait`}</h1>
    {!nombre ? <>
      <motion.div className="rose image-seule" initial={{ scale: 0.5, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }}><Sparkles size={112} strokeWidth={1.1} /></motion.div>
      <p className="sous" style={{ marginTop: 22 }}>Que des anges autour de la table.{p.reglages.compte === 'gorgees' && ' Personne ne boit.'}</p>
    </> : seul ? <>
      <motion.div className="image-seule" style={{ marginTop: 16 }} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 15 }}><Avatar emoji={seul.emoji} photo={seul.photo} taille={128} /></motion.div>
      <p className="sous" style={{ marginTop: 18 }}>Personne d’autre ne l’a fait. {jeLaiFait ? 'On t’écoute.' : 'On écoute.'}</p>
    </> : cache ? (
      <div className="bloc gros-nombre"><div><b>{nombre}</b> sur {p.joueurs.filter((j) => !j.parti || j.reponse).length}</div><p>Les prénoms restent cachés.</p></div>
    ) : <>{bloc('Je l’ai fait', oui)}{bloc('Jamais', non)}</>}
    {!cache && passe.length > 0 && <p className="note">{liste(noms(passe))} {passe.length > 1 ? 'passent' : 'passe'}.</p>}
    <div className="pousse colle" style={{ gap: 10 }}>
      {cache ? jeLaiFait && <Pour points={points}>Pour toi, en secret</Pour>
        : oui.length > 0 && <Pour points={points}>{oui.length === presents(p.joueurs).length ? 'Pour tout le monde' : oui.length > 3 ? `Pour les ${oui.length} qui l’ont fait` : `Pour ${liste(noms(oui))}`}</Pour>}
      {children}
    </div>
  </>;
}

/** Qui boit, ou qui marque, à Tu préfères. */
function Bilan({ p, tete }: { p: Table; tete: Trouver }) {
  const { boivent, majorite } = depouiller(p.joueurs);
  const gorgees = p.reglages.compte === 'gorgees';
  const l = gorgees ? boivent : majorite;
  if (!l.length) return null;
  const tous = l.length === presents(p.joueurs).length;
  return <Pour points={!gorgees}>{tous ? 'Pour tout le monde' : l.length > 3 ? (gorgees ? `Pour ces ${l.length} joueurs` : 'Pour la majorité') : `Pour ${liste(l.map((j) => tete(j.id).prenom))}`}</Pour>;
}
export function ResultatPreferes({ p, tete, children }: { p: Table; tete: Trouver; children: ReactNode }) {
  const { a, b } = camps(p.joueurs);
  const passe = p.joueurs.filter((j) => j.reponse === 'passe');
  const votes = a.length + b.length;
  const titre = !votes ? 'Personne n’a choisi' : votes === 1 ? 'Un seul choix' : a.length === b.length ? `${a.length} partout` : !a.length || !b.length ? 'Tous d’accord' : `${Math.max(a.length, b.length)} contre ${Math.min(a.length, b.length)}`;
  const gorgees = p.reglages.compte === 'gorgees';
  const camp = (texte: string | null, l: { id: string }[], fond: string, cote: number) => (
    <motion.div className="camp" style={{ background: fond }} initial={{ x: cote, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={RESSORT}>
      <h2>{texte}</h2>
      {l.length ? <><div className="votants" data-serre={l.length > 7 || undefined}>{l.map((j) => { const t = tete(j.id); return <Avatar key={j.id} emoji={t.emoji} photo={t.photo} taille={46} />; })}</div><p>{l.map((j) => tete(j.id).prenom).join(', ')}</p></> : <p>Personne</p>}
    </motion.div>
  );
  return <>
    <h1 className="h1 plus-petit" aria-live="polite" style={{ margin: '4px 0 18px' }}>{titre}</h1>
    {camp(p.texte, a, 'linear-gradient(150deg,#DB379A,#D61F8C 70%)', -60)}<div style={{ height: 10, flex: 'none' }} />{camp(p.texte_b, b, jeuDe(NOMS.preferes).fond, 60)}
    {votes > 1 && (!a.length || !b.length) && gorgees && <p className="sous" style={{ marginTop: 18 }}>Pas de minorité, personne ne boit.</p>}
    {votes > 1 && a.length === b.length && !gorgees && <p className="sous" style={{ marginTop: 18 }}>Pas de majorité, pas de point.</p>}
    {passe.length > 0 && <p className="note">{liste(passe.map((j) => tete(j.id).prenom))} {passe.length > 1 ? 'passent' : 'passe'}.</p>}
    <div className="pousse colle" style={{ gap: 10 }}><Bilan p={p} tete={tete} />{children}</div>
  </>;
}

// ------------------------------------------------------------- Les deux premiers jeux sur un seul téléphone
export function JamaisIci({ p, tete, toucher, changer, suite }: { p: Table; tete: Trouver; toucher: (id: string) => void; changer: () => void; suite: () => void }) {
  const un = useUnSeulAppui(p.coup);
  const oui = p.joueurs.filter((j) => j.reponse === 'oui');
  return <>
    <CartePhrase p={p} intro="Je n’ai jamais…" changer={un(changer)} basse />
    <p className="sous consigne">Levez la main, puis touche ceux qui l’ont fait.</p>
    <div className="bloc grille-tetes grille-main" data-serre={p.joueurs.length === 4 || p.joueurs.length > 6 || undefined} role="group" aria-label="Qui l’a fait ?">
      {p.joueurs.map((j) => <button key={j.id} type="button" className="place presse" aria-pressed={j.reponse === 'oui'} onClick={() => { toucher(j.id); sentir('emoji'); }}><span className="tete"><Avatar emoji={j.emoji} taille={p.joueurs.length > 6 ? 46 : 56} /></span><span className="nom"><span>{tete(j.id).prenom}</span></span></button>)}
    </div>
    <div className="pousse colle" style={{ gap: 10, paddingTop: 14 }}>
      <Pour points={p.reglages.compte === 'points'} rien={!oui.length}>{!oui.length ? 'Personne pour l’instant' : oui.length === p.joueurs.length ? 'Pour tout le monde' : oui.length > 2 ? `Pour ces ${oui.length} joueurs` : `Pour ${liste(oui.map((j) => j.prenom))}`}</Pour>
      <Bouton onClick={un(suite)}>{p.numero === p.total ? 'Voir le résultat' : 'Phrase suivante'}</Bouton>
    </div>
  </>;
}
export function PreferesIci({ p, noter, reveler, changer, suite }: { p: Table; noter: (id: string, r: Reponse) => void; reveler: () => void; changer: () => void; suite: () => void }) {
  const un = useUnSeulAppui(p.coup);
  if (p.phase === 'question') return <>
    <DeuxChoix p={p} changer={un(changer)} />
    <p className="sous consigne">Comptez jusqu’à trois, puis montrez le haut ou le bas.</p>
    <div className="pousse"><Bouton onClick={un(reveler)}>Noter les choix</Bouton></div>
  </>;
  const { a, b } = camps(p.joueurs);
  const reste = p.joueurs.length - a.length - b.length;
  const { boivent, majorite } = depouiller(p.joueurs);
  const gorgees = p.reglages.compte === 'gorgees';
  const l = gorgees ? boivent : majorite;
  const fonds = { a: 'linear-gradient(150deg,#DB379A,#D61F8C 70%)', b: jeuDe(NOMS.preferes).fond };
  const bilan = a.length + b.length < 2 ? 'Touche une flèche par joueur' : !l.length ? (gorgees ? 'Tous d’accord, personne ne boit' : 'Égalité, pas de point') : l.length === p.joueurs.length ? 'Pour tout le monde' : l.length > 2 ? `Pour ces ${l.length} joueurs` : `Pour ${liste(l.map((j) => j.prenom))}`;
  return <>
    <div className="deux-petits">{([['a', ArrowUp, p.texte], ['b', ArrowDown, p.texte_b]] as const).map(([r, I, t]) => <div key={r} style={{ background: fonds[r] }}><I size={18} strokeWidth={2.4} /><span>{t}</span></div>)}</div>
    <div className="bloc">
      {p.joueurs.map((j) => (
        <div key={j.id} className="ligne ligne-choix"><Avatar emoji={j.emoji} taille={36} /><span className="fl">{j.prenom}</span>
          {([['a', ArrowUp, 'en haut'], ['b', ArrowDown, 'en bas']] as const).map(([r, I, ou]) => <button key={r} type="button" className="fleche presse" aria-pressed={j.reponse === r} aria-label={`${j.prenom}, ${ou}`} style={j.reponse === r ? { background: fonds[r] } : undefined} onClick={() => { noter(j.id, r); sentir('emoji'); }}><I size={20} strokeWidth={2.4} /></button>)}
        </div>
      ))}
    </div>
    {reste > 0 && a.length + b.length > 1 && <p className="note">Sans flèche, on passe.</p>}
    <div className="pousse colle" style={{ gap: 10, paddingTop: 14 }}>
      <Pour points={!gorgees} rien={!l.length}>{bilan}</Pour>
      <Bouton onClick={un(suite)}>{p.numero === p.total ? 'Voir le résultat' : 'Phrase suivante'}</Bouton>
    </div>
  </>;
}

// ------------------------------------------------------------- Action ou vérité
/** `ici` : ce téléphone tient la place de qui joue. `citeIci` : celle de la personne nommée. `moi` : ma place, null sur un seul téléphone. */
export function ActionVerite({ p, ici, citeIci, moi, hote, tete, faire }: { p: Table; ici: boolean; citeIci: boolean; moi: string | null; hote?: boolean; tete: Trouver; faire: (c: Coup) => void }) {
  const un = useUnSeulAppui(p.coup);
  const j = tete(p.joueur!);
  const amoi = p.joueur === moi;
  useEffect(() => { if (p.phase === 'choix' && (amoi || moi === null)) sentir('arrivee'); if (p.phase === 'refus') sentir('erreur'); }, [p.coup]); // eslint-disable-line
  const grand = (titre: string, texte: string) => <div className="tire">
    <motion.div key={p.numero} initial={{ scale: 0.4, rotate: -25, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 15 }}><Avatar emoji={j.emoji} photo={j.photo} taille={168} /></motion.div>
    <h1 className="h1">{titre}</h1><p className="sous">{texte}</p>
  </div>;
  if (p.phase === 'choix') {
    const tuile = (c: 'action' | 'verite', titre: string, points: string, I: typeof Flame, style: CSSProperties) => <button type="button" className="presse" style={style} onClick={un(() => faire(c))}><I size={72} strokeWidth={1.4} /><b>{titre}</b><span>{points}</span></button>;
    return <>
      {grand(amoi ? 'C’est tombé sur toi' : `C’est tombé sur ${j.prenom}`, ici ? 'Action ou vérité ?' : `${j.prenom} choisit : action ou vérité ?`)}
      <div className="pousse">{ici ? <div className="action-verite">{tuile('action', 'Action', '2 points', Flame, couleurs('action'))}{tuile('verite', 'Vérité', '1 point', MessageCircle, { background: 'linear-gradient(150deg,#DB379A,#D61F8C 70%)', color: '#fff' })}</div> : <Attend>Son choix s’affiche ici.</Attend>}</div>
    </>;
  }
  if (p.phase === 'refus') return <>
    {grand(amoi ? 'Tu refuses' : `${j.prenom} refuse`, 'Pas de point pour ce tour.')}
    <div className="pousse" style={{ gap: 10 }}>
      {p.reglages.compte === 'gorgees' && <Pour>Pour {amoi ? 'toi' : j.prenom}</Pour>}
      {ici || hote ? <Bouton onClick={un(() => faire('suite'))}>{p.numero === p.total ? 'Voir le résultat' : 'Au suivant'}</Bouton> : <Attend>La suite arrive.</Attend>}
    </div>
  </>;
  const defi = p.genre === 'action';
  const cite = p.cite ? tete(p.cite).prenom : '';
  const intro = <>{defi ? <Flame size={24} strokeWidth={2} /> : <MessageCircle size={24} strokeWidth={2} />}{defi ? 'Action' : 'Vérité'}</>;
  return <>
    {!amoi && <div className="qui-joue"><Avatar emoji={j.emoji} photo={j.photo} taille={54} /><h1>{moi === null || ici ? j.prenom : `${j.prenom} ${defi ? 'joue' : 'répond'}`}</h1></div>}
    <CartePhrase p={p} intro={intro} changer={ici && !p.change ? un(() => faire('changer')) : undefined} />
    {ici && !p.change && <p className="note note-changer">{amoi ? 'Tu peux' : 'On peut'} changer de phrase une fois.</p>}
    {!ici && citeIci && <p className="sous consigne">{defi ? 'Ce défi' : 'Cette question'} parle {p.cite === moi ? 'de toi. Si tu dis' : `${de(cite)}. Si ${cite} dit`} non, {j.prenom} en tire {defi ? 'un' : 'une'} autre et personne ne boit.</p>}
    <div className="pousse" style={{ gap: 10, paddingTop: 14 }}>
      {ici ? <>
        {citeIci && <div style={{ display: 'flex' }}><button type="button" className="lien" onClick={un(() => faire('contre'))}>{p.cite === moi ? 'Je ne veux pas' : `${cite} ne veut pas`} : {defi ? 'autre défi' : 'autre question'}</button></div>}
        <Bouton onClick={un(() => faire('fait'))}>{defi ? 'C’est fait' : amoi ? 'J’ai répondu' : 'C’est répondu'}</Bouton>
        <Bouton genre="sec serre" onClick={un(() => faire('refuse'))}><span className="coupe">{amoi ? 'Je refuse' : `${j.prenom} refuse`}</span></Bouton>
      </> : citeIci ? <Bouton genre="sec serre" onClick={un(() => faire('contre'))}><span className="coupe">{p.cite === moi ? 'Je préfère' : `${cite} préfère`} {defi ? 'un autre défi' : 'une autre question'}</span></Bouton>
        : <Attend>{j.prenom} touche « {defi ? 'C’est fait' : 'J’ai répondu'} » quand c’est fini.</Attend>}
    </div>
  </>;
}

// ------------------------------------------------------------- Règles et réglages
const REGLES: Record<CleJeu, { pitch: string; etapes: string[]; note: string }> = {
  jamais: {
    pitch: 'Une phrase s’affiche. Ceux qui l’ont déjà fait boivent.',
    etapes: ['Une phrase s’affiche sur tous les téléphones.', 'Réponds en secret : « Je l’ai fait » ou « Jamais ».', 'Tout le monde voit les réponses en même temps. Qui l’a fait boit une gorgée.', 'Tu l’as fait sans personne d’autre ? Raconte.'],
    note: '« Je passe » est toujours possible, sans gorgée. Ce jeu n’a pas de gagnant.',
  },
  preferes: {
    pitch: 'Deux choix, aucun de bon. Le groupe vote.',
    etapes: ['Deux choix s’affichent sur tous les téléphones.', 'Choisis en secret, tu as 20 secondes.', 'Le camp le moins nombreux boit une gorgée. À égalité, tout le monde boit.', 'Qui a été le plus souvent avec la majorité gagne la partie.'],
    note: '« Je passe » est toujours possible, sans gorgée et sans point.',
  },
  action: {
    pitch: 'Le hasard désigne un joueur, qui choisit entre les deux.',
    etapes: ['Le hasard désigne un joueur. À la fin, tout le monde a joué autant de fois.', 'Ce joueur choisit : action ou vérité.', 'Une vérité rapporte 1 point, une action 2.', 'La phrase ne te va pas ? Tu peux en changer une fois par tour, puis refuser : une gorgée, aucun point.'],
    note: 'Si un défi parle de toi, tu peux dire non. On en tire un autre, et personne ne boit.',
  },
};
/** Sur un seul téléphone, on répond à main levée. */
const ICI: Partial<Record<CleJeu, string[]>> = {
  jamais: ['Lis la phrase à voix haute.', 'Ceux qui l’ont déjà fait lèvent la main.', 'Touche leur tête : une gorgée chacun.', 'Une seule main levée ? Cette personne raconte.'],
  preferes: ['Lis les deux choix à voix haute.', 'Comptez jusqu’à trois, puis montrez le haut ou le bas.', ...REGLES.preferes.etapes.slice(2)],
};
function Regles({ jeu, tel, fermer }: { jeu: CleJeu; tel: boolean; fermer: () => void }) {
  const { etapes, note } = REGLES[jeu];
  return (
    <Etape cle="regles">
      <Nav titre="Les règles" versRetour={fermer} />
      <div style={{ margin: 'min(26px, 3vh) 0 min(22px, 2.6vh)', display: 'flex', justifyContent: 'center' }}><IconeJeu nom={NOMS[jeu]} taille={84} /></div>
      <ol className="bloc">{((tel && ICI[jeu]) || etapes).map((t, i) => <li key={t} className="sepa" style={{ display: 'flex', gap: 14, padding: '13px 18px 14px', lineHeight: '22px' }}><span className="rose" style={{ width: 14, fontWeight: 600 }}>{i + 1}</span><span style={{ flex: 1 }}>{t}</span></li>)}</ol>
      <p className="note" style={{ fontSize: 16, lineHeight: '22px', textWrap: 'balance' }}>{tel && jeu !== 'action' ? (jeu === 'jamais' ? 'On peut toujours passer. Ce jeu n’a pas de gagnant.' : 'On peut toujours passer, sans gorgée et sans point.') : note}</p>
      <div className="pousse"><Bouton onClick={fermer}>J’ai compris</Bouton></div>
    </Etape>
  );
}
const NOTES: Record<Niveau, string> = { soft: 'Des phrases pour tout le monde.', hard: 'Des phrases osées, entre adultes.', mixte: 'Des phrases soft et hard mélangées.' };
const NOTES_ACTION: Record<Niveau, string> = { soft: 'Pour tout le monde.', hard: 'Osé, entre adultes. Rien de dangereux.', mixte: 'Du soft et du hard mélangés.' };
const POINTS: Record<CleJeu, string> = { jamais: 'Personne ne boit, chaque « Je l’ai fait » vaut un point.', preferes: 'Personne ne boit, être avec la majorité vaut un point.', action: 'Personne ne boit, refuser ne rapporte rien.' };

/** Le niveau n'est pas gardé d'une partie à l'autre : on repart toujours en Soft. */
export function Options({ jeu, n, tel = false, versRetour, lancer, attend }: { jeu: CleJeu; n: number; tel?: boolean; versRetour: string; lancer: (r: Reglages) => void; attend?: boolean }) {
  const l = local.utiliser();
  const [regles, setRegles] = useState(false);
  const [niveau, setNiveau] = useState<Niveau>('soft');
  const [majeurs, setMajeurs] = useState(false);
  const [veut, setVeut] = useState<Niveau | null>(null);
  const r = regler(jeu, { compte: l.sansAlcool ? 'points' : 'gorgees', ...l.ambiance[jeu], niveau });
  const changer = (x: Partial<Reglages>) => { const { niveau: _, ...garde } = regler(jeu, { ...r, ...x }); local.changer({ ambiance: { ...l.ambiance, [jeu]: garde } }); };
  const { min, max, pas } = bornes(jeu);
  const action = jeu === 'action';
  if (regles) return <Regles jeu={jeu} tel={tel} fermer={() => setRegles(false)} />;
  return (
    <Etape cle="options">
      <Nav titre={NOMS[jeu]} versRetour={versRetour} droite={<Rond icone={CircleHelp} nom="Règles du jeu" onClick={() => setRegles(true)} />} />
      <div style={{ marginTop: 'min(26px, 3vh)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}><IconeJeu nom={NOMS[jeu]} taille={84} /><h1 style={{ fontSize: 28, lineHeight: '34px', fontWeight: 600, letterSpacing: '-.02em' }}>Vous êtes {n}</h1></div>
      <p className="sous" style={{ width: 320, maxWidth: '100%', margin: '4px auto 4px' }}>{jeu === 'jamais' && r.compte === 'points' ? 'Une phrase s’affiche. Ceux qui l’ont déjà fait se dénoncent.' : REGLES[jeu].pitch}</p>
      <Etiquette>{action ? 'Les questions et les défis' : 'Les phrases'}</Etiquette>
      <Segments choix={[['soft', 'Soft'], ['hard', 'Hard'], ['mixte', 'Mixte']]} valeur={niveau} changer={(v) => (v === 'soft' || majeurs ? setNiveau(v) : setVeut(v))} />
      <p className="note">{(action ? NOTES_ACTION : NOTES)[niveau]}</p>
      <Etiquette>Règles</Etiquette>
      <Bloc>
        <div className="ligne">{action ? <Repeat size={22} strokeWidth={1.8} /> : <Layers size={22} strokeWidth={1.8} />}<span className="fl">{action ? 'Tours par joueur' : 'Phrases'}</span><span className="gris">{r.n}</span>
          <span className="compteur"><button type="button" className="presse" aria-label="Moins" disabled={r.n <= min} onClick={() => changer({ n: r.n - pas })}><Minus size={18} /></button><button type="button" className="presse" aria-label="Plus" disabled={r.n >= max} onClick={() => changer({ n: r.n + pas })}><Plus size={18} /></button></span>
        </div>
        {jeu === 'jamais' && !tel && <Bascule icone={Users} oui={r.montrer} changer={(montrer) => changer({ montrer })}>Montrer qui l’a fait</Bascule>}
      </Bloc>
      <Etiquette>On compte</Etiquette>
      <Segments choix={[['gorgees', 'Des gorgées'], ['points', 'Des points']]} valeur={r.compte} changer={(compte) => changer({ compte })} />
      <p className="note">{r.compte === 'gorgees' ? 'L’abus d’alcool est dangereux pour la santé.' : POINTS[jeu]}</p>
      <div className="pousse colle"><Bouton attend={attend} onClick={() => lancer(r)}>Lancer la partie</Bouton></div>
      <Question ouverte={veut !== null} fermer={() => setVeut(null)} titre="Tout le monde est majeur ?" texte="Les phrases Hard parlent de sexe. Elles sont réservées aux adultes." action="Oui, tout le monde" annuler="Rester en Soft" faire={() => { setMajeurs(true); setNiveau(veut!); setVeut(null); }} />
    </Etape>
  );
}

// ------------------------------------------------------------- Fin
/** Ce qu'on dit du résultat, et les têtes à montrer. */
export function resume(p: Table): { titre: string; sous: string; tetes: JoueurAmbiance[] } {
  const connus = presents(p.joueurs).filter((j) => j.score !== null);
  const max = Math.max(0, ...connus.map((j) => j.score!));
  const sur = p.jeu === 'action' ? '' : ` sur ${p.jouees}`;
  if (p.jeu === 'jamais' && !p.reglages.montrer) return { titre: 'Partie terminée', sous: 'Les prénoms restent cachés. Voici ton compte à toi.', tetes: [] };
  if (!max) return { titre: 'Partie terminée', sous: p.jeu === 'jamais' && p.jouees ? 'Personne n’a rien fait. On vous croit.' : 'Personne n’a marqué de point.', tetes: [] };
  const premiers = connus.filter((j) => j.score === max);
  const noms = premiers.length > 3 ? `${premiers.length} personnes` : liste(premiers.map((j) => j.prenom));
  const ont = premiers.length > 1 ? 'ont' : 'a';
  if (p.jeu === 'jamais') {
    const min = Math.min(...connus.map((j) => j.score!));
    const derniers = connus.filter((j) => j.score === min);
    return { titre: premiers.length === connus.length ? 'Tous à égalité' : `${noms} ${ont} tout vécu`, tetes: premiers,
      sous: derniers.length === 1 && min < max ? `Et ${derniers[0].prenom}, presque rien : ${min ? pluriel(min, 'phrase') : 'aucune phrase'}${sur}.` : `${pluriel(max, 'phrase')}${sur}.` };
  }
  const seul = premiers.length === 1 ? premiers[0] : null;
  const detail = seul && [seul.actions && pluriel(seul.actions, 'action'), seul.verites && pluriel(seul.verites, 'vérité'), seul.refus ? `${seul.refus} refus` : 'aucun refus'].filter(Boolean).join(', ');
  return { titre: `${noms} ${ont} gagné`, tetes: premiers, sous: p.jeu === 'preferes' ? `${max} fois${sur} avec la majorité.` : seul ? `${detail}.` : `Avec ${pluriel(max, 'point')}.` };
}
/** `profil` : points gagnés, null si la partie ne compte pas, undefined sur un seul téléphone. */
export function Fin({ p, profil, tete, children }: { p: Table; profil?: number | null; tete: Trouver; children: ReactNode }) {
  useEffect(() => {
    // Première partie finie : l'accueil proposera d'ajouter l'app à l'écran d'accueil.
    if (local.lire().installer === 'non') local.changer({ installer: 'propose' });
    sentir('succes');
  }, []);
  const gorgees = p.reglages.compte === 'gorgees';
  const points = Math.round(useCompteur(profil ?? 0));
  const { titre, sous, tetes } = resume(p);
  const t = Math.min(84, Math.floor(320 / (Math.max(1, tetes.length) * 0.8 + 0.2)));
  const partager = async () => {
    const text = `${NOMS[p.jeu]} : ${titre}. ${sous}`;
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); dire('Résultat copié'); } } catch (e) { if ((e as Error).name !== 'AbortError') dire('Le résultat n’a pas pu être copié', true); }
  };
  const valeur = (n: number) => (p.jeu === 'preferes' ? `${n} fois` : p.jeu === 'action' || !gorgees ? pluriel(n, 'point') : '');
  const forts = p.jeu === 'jamais' ? tetes : gagnants(p.jeu, p.joueurs);
  const lignes = p.joueurs.filter((j) => j.score !== null).sort((a, b) => +a.parti - +b.parti || b.score! - a.score!);
  return (
    <>
      <Nav titre="Fin de partie" sansRetour droite={<Rond icone={Share} nom="Partager le résultat" onClick={() => void partager()} />} />
      {tetes.length > 0 && <div className="pile" style={{ marginTop: 14, justifyContent: 'center', '--t': `${t}px`, '--sur': 'var(--fond)' } as CSSProperties}>
        {tetes.map((j, i) => <motion.span key={j.id} style={{ display: 'flex' }} initial={{ y: 40, scale: 0.4, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 14, delay: 0.15 + i * 0.09 }}><Avatar emoji={j.emoji} photo={tete(j.id).photo} taille={t} /></motion.span>)}
      </div>}
      <h1 className="h1 plus-petit" style={{ margin: tetes.length ? '10px 0 4px' : '28px 0 4px' }}>{titre}</h1>
      <p style={{ marginBottom: 16, textAlign: 'center', textWrap: 'balance' }}>{sous}</p>
      <Bloc>
        {lignes.map((j) => (
          <div key={j.id} className="ligne classement" style={{ fontWeight: forts.some((x) => x.id === j.id) ? 600 : 400, opacity: j.parti ? 0.5 : 1 }}>
            <Avatar emoji={j.emoji} photo={tete(j.id).photo} taille={34} /><span className="fl">{j.prenom}</span>{valeur(j.score!) && <span>{valeur(j.score!)}</span>}
            {gorgees && <span className="gris" style={{ width: 92, textAlign: 'right', fontWeight: 400 }}>{pluriel(j.gorgees ?? 0, 'gorgée')}</span>}
          </div>
        ))}
      </Bloc>
      {profil === null && <p className="note">{p.jeu === 'action' ? 'Tout le monde n’a pas joué' : 'Moins de 5 phrases'} : cette partie ne compte pas pour ton profil.</p>}
      {typeof profil === 'number' && <><div style={{ height: 12 }} /><Bloc><div className="ligne"><span className="rond rose" style={{ width: 36, height: 36 }}><Trophy size={19} strokeWidth={1.8} /></span><span className="fl">Sur ton profil</span><span className="gris">+{points} points</span></div></Bloc></>}
      <div className="pousse colle" style={{ gap: 10 }}>{children}</div>
    </>
  );
}
