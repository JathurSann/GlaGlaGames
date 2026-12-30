import { Bird, Crosshair, DoorOpen, Eye, EyeOff, Heart, Layers, LogOut, Medal, Moon, MoonStar, Plus, Skull, Timer, Vote } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FeuillePerdue, Perdu, SalonQuitte } from '../../ecrans/salon';
import { aller, chemin } from '../../lib/chemin';
import { actualiserProfil } from '../../lib/compte';
import { local } from '../../lib/local';
import { pluriel } from '../../lib/regles';
import { jeuEnCours, photoMasqueePourMoi, relire, salonEnCours } from '../../lib/salon';
import { sentir } from '../../lib/sensations';
import * as serveur from '../../lib/serveur';
import { Avatar, Bloc, Bouton, Nav, Rond, Titre } from '../../ui/base';
import { direErreur } from '../../ui/erreurs';
import { Annonces } from '../annonces';
import { commencerEau, pauseEau } from '../undercover/eau';
import { CarteSecrete, ChoisirCarte, Chrono, Etape, Gorgee, GrandeTete, Presence, Question, RevoirMaCarte, Temps, useEcranAllume, useReste } from '../undercover/pieces';
import { AU_MILIEU, Fiche, Lire, Raconte, ToutesLesCartes } from './narrateur';
import { ferme, finale, jour as dits, ouvre, type Contexte } from './phrases';
import { Cartes, CarteVue, Choisir, Duel, et, FaceRole, Fin, Flair, Grille, Image, JEU, Croasse, Mairie, MAIRE, Message, Options, Potions, Puce, Repere, Retourner, ROLES, Sortie, suiteSortie, Voler } from './pieces';
import { aGagne, estLoup, MIN, type Role } from './regles';

const { loup } = serveur;
/** Les loups, loup blanc compris, jouent ensemble. Le loup blanc est rappelé seul. */
const joue = (role: Role | null, m: string | null) => (m === 'loup' ? estLoup(role) : role === m);
const vide = <span className="tourne" style={{ position: 'static', margin: '34vh auto 0', width: 30, height: 30 }} />;

export function OptionsSalon({ code }: { code: string }) {
  const { salon, etat } = salonEnCours.utiliser();
  const [attend, setAttend] = useState(false);
  const permis = !salon || (salon.je_suis_hote && salon.places.length >= MIN);
  useEffect(() => { if (etat === 'parti' || !permis) aller(`/salon/${code}`, { remplacer: true, sens: -1 }); }, [permis, etat, code]);
  if (!salon || !permis) return <div className="corps"><Nav titre={JEU} versRetour={`/salon/${code}`} />{vide}</div>;
  const narrateurs = salon.places.filter((x) => x.avec_telephone).map((x) => ({ ...x, photo: photoMasqueePourMoi(x) ? null : x.photo }));
  return <Options key={salon.places.length} total={salon.places.length} narrateurs={narrateurs} defaut={salon.places.find((x) => x.moi)?.id} versRetour={`/salon/${code}`} attend={attend} lancer={(r) => {
    setAttend(true);
    loup.lancer(salon.id, r).then(relire).catch(direErreur).finally(() => setAttend(false));
  }} />;
}

export function PartieSalon({ code }: { code: string }) {
  const { salon, etat } = salonEnCours.utiliser();
  const absente = !!salon && !jeuEnCours(salon) && etat !== 'parti';
  useEffect(() => { if (absente && chemin.lire().chemin === `/salon/${code}/loup-garou/partie`) aller(`/salon/${code}`, { remplacer: true, sens: -1 }); }, [absente, code]);
  if (etat === 'parti') return <SalonQuitte />;
  if (!salon?.loup) return <div className="corps">{etat === 'perdu' ? <Perdu /> : vide}</div>;
  return <EnJeu salon={salon} p={salon.loup} />;
}

function EnJeu({ salon, p }: { salon: serveur.Salon; p: serveur.LoupSalon }) {
  useEcranAllume();
  const { presents, finLe } = salonEnCours.utiliser();
  local.utiliser();
  const [question, setQuestion] = useState<'quitter' | 'carte' | 'toutes' | null>(null);
  /** La place à qui le téléphone vient d'être passé, pour cette étape. */
  const [passe, setPasse] = useState('');
  const [revoir, setRevoir] = useState<string | null>(null);
  const [choisis, setChoisis] = useState<string[]>([]);
  /** L'amoureux qui a déjà lu l'annonce de Cupidon. */
  const [annonce, setAnnonce] = useState('');
  const [attend, setAttend] = useState(false);
  /** Le voleur regarde les deux cartes. Le narrateur choisit à la place de quelqu'un. */
  const [main, setMain] = useState(false);
  const code = salon.code;
  const hote = salon.je_suis_hote;
  const conteur = p.conteur;
  const nuit = p.phase === 'nuit' || p.phase === 'nuit2';
  const recit = p.phase === 'recit';
  const etape = `${p.id}/${p.tour}/${p.phase}/${p.revote}/${p.moment ?? ''}`;
  useEffect(() => { setPasse(''); setRevoir(null); setChoisis([]); setAnnonce(''); setMain(false); setQuestion((q) => (q === 'quitter' || q === 'toutes' ? q : null)); }, [etape]);
  useEffect(() => { commencerEau(p.reglages.compte); }, [p.id]); // eslint-disable-line
  // Une vibration au début de chaque temps de la nuit, sur tous les téléphones à la fois : elle ne trahit personne.
  useEffect(() => { if (nuit && local.lire().vibrations) navigator.vibrate?.(30); }, [etape]); // eslint-disable-line

  // Le nouveau maire choisi par celui qui sort : le narrateur l'annonce avec la phrase suivante.
  const maires = useRef({ maire: p.maire, phase: p.phase, etape, neuf: false });
  if (maires.current.etape !== etape) maires.current = { maire: p.maire, phase: p.phase, etape, neuf: maires.current.phase === 'succession' && !!p.maire };

  const ms = useReste(p.phase !== 'cartes' && p.phase !== 'fin' && !recit ? finLe : null, () => {
    if (p.phase === 'debat') sentir('temps');
    else signaler();
  });
  // Tous les téléphones signalent la fin du temps, un peu décalés : le premier suffit, le serveur vérifie.
  const essais = useRef<ReturnType<typeof setTimeout>>(undefined);
  const signaler = () => { essais.current = setTimeout(() => { loup.temps(salon.id).then(relire).catch(() => {}); essais.current = setTimeout(signaler, 4000); }, 250 + Math.random() * 700); };
  useEffect(() => () => clearTimeout(essais.current), [etape]);

  const places = new Map(salon.places.map((x) => [x.id, x]));
  const photo = (id: string) => { const l = places.get(id); return l && !photoMasqueePourMoi(l) ? l.photo : null; };
  const joueurs = p.joueurs.map((j) => ({ ...j, photo: photo(j.id) }));
  const tete = (id: string) => joueurs.find((x) => x.id === id)!;
  const connu = (id: string) => { const j = tete(id); return { ...j, role: j.role ?? ('village' as Role) }; };
  const maPlace = salon.places.find((x) => x.moi);
  const moi = joueurs.find((x) => x.id === maPlace?.id);
  const vivants = joueurs.filter((j) => !j.sorti);
  const cartes = p.cartes.filter((c) => vivants.some((j) => j.id === c.place));
  /** L'idiot du village, une fois gracié : on ne vote plus contre lui. */
  const gracie = (j: (typeof joueurs)[number]) => j.role === 'idiot' && !j.vote && j.pouvoir !== true;
  const votants = vivants.filter((j) => j.vote);
  const restreint = votants.length < vivants.filter((j) => !gracie(j)).length ? votants.map((j) => j.prenom) : null;
  /** Le corbeau, posé sur la tête de celui qu'il désigne. */
  const marques = { ...(p.maire && { [p.maire]: MAIRE }), ...(p.corbeau && !p.revote && { [p.corbeau]: <Bird role="img" aria-label="Deux voix du corbeau" size={16} strokeWidth={2.2} /> }) };
  /** Pour la dernière phrase : les amoureux, ou celui qui gagne seul. */
  const vainqueurs = () => (p.gagnant === 'amoureux' ? (p.amour ?? []).map((id) => tete(id).prenom) : joueurs.filter((j) => j.role === p.gagnant).map((j) => j.prenom));
  const absent = (id: string) => !!presents && !!places.get(id)?.avec_telephone && !places.get(id)?.moi && !presents.has(id);
  // Le narrateur fait avancer la partie. S'il n'est plus là, l'hôte reprend la main.
  const seulHote = hote && !!p.narrateur && !conteur && absent(p.narrateur);
  const mene = conteur || (hote && !p.narrateur) || seulHote;
  const nomHote = places.get(p.narrateur ?? '')?.prenom ?? salon.places.find((x) => x.hote)?.prenom ?? 'L’hôte';
  const meute = (c: serveur.CarteLoup) => (c.meute ?? []).map((m) => tete(m.id));

  const agir = (f: () => Promise<unknown>) => { setQuestion(null); setAttend(true); f().then(relire).catch(direErreur).finally(() => setAttend(false)); };
  const avancer = () => agir(() => loup.avancer(salon.id, p.tour, p.phase));
  const demanderSortie = () => setQuestion('quitter');
  const partir = <Rond icone={LogOut} nom="Quitter la partie" onClick={demanderSortie} />;
  const attendre = (t: string) => <p className="sous" style={{ minHeight: 50, margin: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{t}</p>;

  const cadre = (cle: string, contenu: ReactNode) => <>
    <Etape cle={`${etape}/${cle}`}>{(nuit || recit) && <span className="nuit" />}{contenu}</Etape>
    <Question ouverte={question === 'quitter'} fermer={() => setQuestion(null)} titre="Quitter la partie ?" texte={conteur ? 'Les autres continuent sans narrateur : la nuit, chacun répond sur son écran.' : moi && !moi.sorti ? 'Les autres verront ta carte et continuent sans toi.' : 'Les autres continuent sans toi.'} action="Quitter" annuler="Rester" faire={() => { setQuestion(null); local.changer({ salon: '' }); aller('/', { remplacer: true, sens: -1 }); serveur.quitterSalon(salon.id).catch(() => {}); }} />
    <ChoisirCarte ouverte={question === 'carte'} fermer={() => setQuestion(null)} gens={cartes.map((c) => tete(c.place))} choisir={(id) => { setQuestion(null); setRevoir(id); }} />
    {conteur && <ToutesLesCartes ouverte={question === 'toutes'} fermer={() => setQuestion(null)} joueurs={joueurs} amour={p.amour} maire={p.maire} milieu={p.milieu ?? []} />}
    <FeuillePerdue />
    <Annonces salon={salon} partie={p.id} joueurs={p.joueurs} fini={p.phase === 'fin'} agir={agir} tete={tete}
      suite={p.phase === 'fin' ? 'La partie est finie.' : p.phase === 'debat' ? 'Le débat continue.' : 'La partie continue.'}
      role={(id) => { const r = p.joueurs.find((j) => j.id === id)?.role; return !r ? '' : `C’était ${r === 'loup' ? 'un loup-garou' : r === 'village' ? 'un villageois' : ROLES[r].le}.`; }} />
  </>;
  const passer = (c: serveur.CarteLoup, titre: string, droite: ReactNode, texte: string) => { const j = tete(c.place); return cadre(`passe${c.place}`, <>
    <Nav titre={titre} sansRetour={titre !== JEU} versRetour={demanderSortie} droite={droite} />
    <GrandeTete qui={j} titre={`Passe ton téléphone à ${j.prenom}`} texte={texte}><Bouton onClick={() => { setChoisis([]); setPasse(c.place); }}>C’est moi, {j.prenom}</Bouton></GrandeTete>
  </>); };
  const face = (c: serveur.CarteLoup) => <FaceRole role={c.role} avec={meute(c)} note={[c.role === 'sauvage' && c.lien && `Modèle : ${tete(c.lien).prenom}`, c.charme && 'Sous le charme'].filter(Boolean).join('. ') || undefined} />;

  // Une carte rouverte : seule la personne qui la demande doit regarder.
  if (revoir && (p.phase === 'cartes' || p.phase === 'debat')) {
    const c = p.cartes.find((x) => x.place === revoir);
    if (c) return cadre(`revoir${revoir}`, <><Nav titre={revoir === moi?.id ? 'Ta carte' : tete(revoir).prenom} versRetour={() => setRevoir(null)} /><CarteSecrete titre={JEU} face={face(c)} boutons={<Bouton onClick={() => setRevoir(null)}>{p.phase === 'cartes' ? 'C’est bon' : 'Revenir au débat'}</Bouton>} /></>);
  }

  if (p.phase === 'cartes') {
    const c = cartes.find((x) => !tete(x.place).vu);
    if (c) {
      const amoi = c.place === moi?.id;
      if (!amoi && passe !== c.place) return passer(c, JEU, undefined, 'Regarde ailleurs pendant ce temps.');
      if (c.milieu && main) return cadre(`voler${c.place}`, <><Nav titre={amoi ? 'Ta carte' : tete(c.place).prenom} versRetour={() => setMain(false)} /><Voler cartes={c.milieu} oblige={c.oblige} attend={attend} choisir={(k) => { setMain(false); agir(() => loup.voler(c.place, k === null ? null : k + 1)); }} /></>);
      return cadre(`carte${c.place}${c.role}`, <><Nav titre={amoi ? 'Ta carte' : tete(c.place).prenom} versRetour={demanderSortie} /><CarteSecrete titre={JEU} face={face(c)} boutons={c.milieu ? <Bouton attend={attend} onClick={() => setMain(true)}>Voir les deux cartes</Bouton> : <Bouton attend={attend} onClick={() => agir(() => loup.vu(c.place))}>C’est bon</Bouton>} /></>);
    }
    const vus = vivants.filter((j) => j.vu).length;
    return cadre('prets', <>
      <Nav titre={JEU} versRetour={demanderSortie} droite={conteur ? <Rond icone={Layers} nom="Toutes les cartes" onClick={() => setQuestion('toutes')} /> : cartes.length > 0 && <Rond icone={Eye} nom="Revoir ma carte" onClick={() => (cartes.length > 1 ? setQuestion('carte') : setRevoir(cartes[0].place))} />} />
      <div style={{ marginTop: 18 }}><Titre sous={conteur ? 'Tu racontes. Le texte s’affiche dès que tout le monde est prêt.' : 'La nuit tombe quand tout le monde est prêt.'}>{vus} sur {vivants.length} ont vu leur carte</Titre></div>
      <Presence gens={vivants.map((j) => ({ ...j, fait: j.vu, absent: absent(j.id) }))} />
      {mene && <div className="pousse"><Bouton attend={attend} onClick={avancer}>Lancer sans attendre</Bouton></div>}
    </>);
  }

  /** Ce que voit un joueur sorti pendant que les autres jouent : toutes les cartes, s'il n'en tient plus aucune. */
  const tout = p.joueurs.every((j) => j.role);
  const horsJeu = (titre: string, droite: ReactNode, bas?: ReactNode) => cadre('hors', <>
    <Nav titre={titre} sansRetour droite={droite} />
    {moi && <div style={{ marginTop: 18, display: 'flex', justifyContent: 'center' }}><Avatar emoji={moi.emoji} photo={moi.photo} taille={84} /></div>}
    <h1 className="h1 plus-petit" style={{ margin: '14px 0 0' }}>Tu es hors jeu</h1>
    <p className="sous" style={{ marginBottom: 22 }}>{tout ? 'Tu vois maintenant toutes les cartes. Garde-les pour toi, et ne vote plus.' : 'Regarde la suite. Tu ne votes plus.'}</p>
    <Cartes joueurs={joueurs.filter((j) => j.id !== moi?.id)} amour={p.amour} maire={p.maire} estompe />
    <div className="pousse">{bas ?? (p.reglages.compte === 'gorgees' && <Gorgee>Pour toi, à ta sortie</Gorgee>)}</div>
  </>);

  if (recit && conteur) return raconterNuit();
  if (recit) {
    // Chacun garde les yeux fermés. Seul l'écran du rôle appelé s'allume, et celui de tous pour l'annonce aux amoureux.
    const c = cartes.find((x) => x.place === moi?.id);
    if (c && p.pas === 0 && p.moment === 'amoureux') return cadre('amour', <><Nav titre="Nuit 1" sansRetour />{c.amour ? couple(c.place, c.amour)
      : <div className="grande-tete"><Image icone={MoonStar} taille={120} /><h1 className="h1 plus-petit" style={{ marginTop: 24 }}>Tu n’es pas amoureux</h1><p className="sous" style={{ maxWidth: 310 }}>Garde ton visage de tous les jours, puis referme les yeux.</p></div>}</>);
    if (c && p.moment === 'fermer' && c.mue) return cadre('mue', <><Nav titre={`Nuit ${p.tour}`} sansRetour />{devenuLoup(c)}</>);
    if (c && p.pas === 0 && p.moment === 'charmes') return cadre('charmes', <><Nav titre={`Nuit ${p.tour}`} sansRetour />{c.charme ? charme(c)
      : <Message image={<Image icone={ROLES.flute.icone} taille={110} />} titre="Tu n’es pas sous le charme" texte="Garde ton visage de tous les jours, puis referme les yeux." />}</>);
    if (c && p.pas === 0 && joue(c.role, p.moment) && !c.fait) return cadre(`${c.place}/${c.cible && c.role === 'voyante' ? 'vue' : c.role === 'renard' && c.epie ? 'flair' : ''}`, <><Nav titre={`Nuit ${p.tour}`} sansRetour />{maNuit(c)}</>);
    if (moi?.sorti && !cartes.length) return horsJeu(`Nuit ${p.tour}`, partir, seulHote ? <Bouton attend={attend} onClick={avancer}>Continuer la nuit</Bouton> : undefined);
    return cadre('yeux', <><div className="aveugle"><EyeOff size={72} strokeWidth={1.1} /><h1>Ferme les yeux</h1><p>{seulHote ? `${nomHote} n’a plus de réseau. Tu peux continuer sans attendre son retour.` : `Écoute ${nomHote}. Ton écran reste sombre pour ne gêner personne.`}</p></div>
      {seulHote && <Bouton genre="sec" attend={attend} onClick={() => agir(() => serveur.retirerPlace(p.narrateur!))}>Continuer sans narrateur</Bouton>}</>);
  }
  if (nuit) {
    const titre = `Nuit ${p.tour}`;
    const temps = <Temps ms={ms} />;
    const c = cartes.find((x) => !x.fait);
    if (!c) return moi?.sorti && !cartes.length ? horsJeu(titre, partir) : cadre('dort', <>
      <Nav titre={titre} sansRetour droite={temps} />
      <div className="grande-tete"><Image icone={MoonStar} taille={150} /><h1 className="h1" style={{ marginTop: 26 }}>Le village dort</h1><p className="sous" style={{ maxWidth: 310 }}>La nuit se termine quand tout le monde a répondu.</p></div>
    </>);
    if (c.place !== moi?.id && passe !== c.place) return passer(c, titre, temps, moi?.sorti ? 'Regarde ailleurs pendant son tour.' : 'Tu as répondu. Regarde ailleurs pendant son tour.');
    if (c.mue && p.phase === 'nuit' && annonce !== `mue${c.place}`) return cadre(`mue${c.place}`, <><Nav titre={titre} sansRetour droite={temps} />{devenuLoup(c, <Bouton onClick={() => setAnnonce(`mue${c.place}`)}>J’ai compris</Bouton>)}</>);
    return cadre(`${c.place}/${c.cible && c.role === 'voyante' ? 'vue' : c.epie ? 'epie' : annonce}`, <><Nav titre={titre} sansRetour droite={temps} />{maNuit(c)}</>);
  }

  function devenuLoup(c: serveur.CarteLoup, bouton?: ReactNode) {
    const amis = meute(c).map((j) => j.prenom);
    return <Message role="sauvage" image={<Image icone={ROLES.loup.icone} taille={130} />} titre="Tu deviens loup" texte={`${c.lien ? tete(c.lien).prenom : 'Ton modèle'}, ton modèle, n’est plus là. À partir de cette nuit, tu chasses ${amis.length ? `avec ${et(amis)}` : 'avec les loups'}.`}>{bouton}</Message>;
  }
  function charme(c: serveur.CarteLoup, bouton?: ReactNode) {
    return <Message image={<Image icone={ROLES.flute.icone} taille={100} />} titre="La flûte t’appelle" texte="Tu es sous le charme. Tu gardes ta carte, ton pouvoir et ton camp." entete="Avec toi" gens={(c.charme ?? []).map(tete)}>{bouton}</Message>;
  }

  function couple(a: string, b: string) {
    return <div className="grande-tete">
      <div className="egaux">{[a, b].map((id) => <span key={id}><Avatar emoji={tete(id).emoji} photo={tete(id).photo} taille={118} /></span>)}</div>
      <h1 className="h1 plus-petit" style={{ marginTop: 22 }}>{tete(b).prenom} et toi, c’est l’amour</h1>
      <p className="sous" style={{ maxWidth: 330 }}>Si l’un de vous sort, l’autre sort aussi. Vous ne pouvez pas voter l’un contre l’autre. Et si l’un de vous est loup, vous gagnez à deux contre tous.</p>
    </div>;
  }
  function maNuit(c: serveur.CarteLoup) {
    const faire = (...a: [Parameters<typeof loup.agir>[2], (string | null)?, (string | null)?, boolean?]) => agir(() => loup.agir(c.place, p.tour, ...a));
    const autres = vivants.filter((j) => j.id !== c.place);
    const la = choisis.filter((id) => vivants.some((j) => j.id === id));
    const vise = la[0] ? tete(la[0]) : null;
    const bouton = (verbe: string, action: () => void) => <Bouton attend={attend} desactive={!vise} onClick={action}><span className="coupe">{vise ? `${verbe} ${vise.prenom}` : 'Choisis quelqu’un'}</span></Bouton>;

    const dormir = p.narrateur ? 'J’ai vu' : 'Se rendormir';
    if (c.role === 'voleur' && c.milieu) return <Voler cartes={c.milieu} oblige={c.oblige} attend={attend} choisir={(k) => agir(() => loup.voler(c.place, k === null ? null : k + 1))} />;
    const fermer = p.narrateur ? 'Refermer les yeux' : 'Se rendormir';
    if (p.phase === 'nuit2' || p.moment === 'sorciere' || p.moment === 'blanc') {
      if (p.tour === 1 && c.amour && annonce !== c.place) return <>
        {couple(c.place, c.amour)}
        <div className="pousse"><Bouton onClick={() => { setChoisis([]); setAnnonce(c.place); }}>J’ai compris</Bouton></div>
      </>;
      if (c.role === 'blanc' && p.tour % 2 === 0) {
        const loups = meute(c);
        return <Choisir role="blanc" titre={loups.length ? 'Un loup de trop ?' : 'Tu es le dernier loup'} texte={loups.length ? 'Une nuit sur deux, tu peux faire sortir un loup. Il ne saura pas que c’est toi.' : 'Il n’y a plus personne à écarter dans la meute.'}
          bouton={<><Bouton genre="sec" attend={attend} onClick={() => faire('dormir')}>{loups.length ? 'Garder la meute' : fermer}</Bouton>{loups.length > 0 && bouton('Faire sortir', () => faire('choisir', la[0]))}</>}>
          {loups.length > 0 && <Grille gens={loups} choisis={la} choisir={(id) => setChoisis([id])} />}
        </Choisir>;
      }
      if (c.role === 'sorciere' && c.pouvoir) return <>
        <div className="puces" style={{ marginTop: 14 }}><Puce role="sorciere" /></div>
        <Potions key={c.victime} victime={c.victime ? tete(c.victime) : null} vie={c.vie} mort={c.mort} gens={autres.filter((j) => j.id !== c.victime)} bouton={(sauver, poison) => <Bouton attend={attend} onClick={() => faire('potions', poison, null, sauver)}>Se rendormir</Bouton>} />
      </>;
      return <>
        <div style={{ margin: 'min(56px, 6vh) 0 28px' }}><Titre sous="Un simple pari, pour que tout le monde touche son écran.">La nuit sera calme ?</Titre></div>
        <Duel choix={[{ id: 'calme', nom: 'Oui, calme', image: <Moon size={46} strokeWidth={1.5} /> }, { id: 'mort', nom: 'Non, un mort', image: <Skull size={46} strokeWidth={1.5} /> }]} choisi={choisis[0] ?? null} choisir={(id) => setChoisis([id])} />
        <div className="pousse"><Bouton attend={attend} desactive={!choisis.length} onClick={() => faire('dormir')}>{choisis.length ? 'Se rendormir' : 'Fais ton pari'}</Bouton></div>
      </>;
    }

    if (estLoup(c.role)) {
      const amis = c.meute ?? [];
      const avis = amis.filter((m) => m.cible);
      const contre = avis.filter((m) => m.cible !== c.cible);
      const note = !avis.length ? (amis.length ? `${et(amis.map((m) => tete(m.id).prenom))} ${amis.length > 1 ? 'n’ont' : 'n’a'} pas encore choisi.` : '')
        : !c.cible || contre.length === 0 ? (c.cible && avis.length === amis.length ? (amis.length > 1 ? 'Vous êtes tous d’accord.' : `${tete(amis[0].id).prenom} et toi êtes d’accord.`) : avis.map((m) => `${tete(m.id).prenom} a choisi ${tete(m.cible!).prenom}.`).join(' '))
        : `${contre.map((m) => `${tete(m.id).prenom} préfère ${tete(m.cible!).prenom}.`).join(' ')} ${amis.length > 1 ? 'Le plus choisi l’emporte, ou le hasard.' : 'Sans accord, le hasard choisira entre les deux.'}`;
      const marques: Record<string, ReactNode> = {};
      for (const m of avis) marques[m.cible!] = <>{marques[m.cible!]}<Avatar emoji={tete(m.id).emoji} photo={tete(m.id).photo} taille={26} /></>;
      const cible = c.cible ? tete(c.cible) : null;
      return <Choisir role={c.role} titre="Qui dévorer ?" texte={amis.length ? `Tu vois ${amis.length > 1 ? 'les choix des autres' : `le choix de ${tete(amis[0].id).prenom}`} en direct.` : 'Tu es loup, sans complice.'}
        apres={<p className="petit avis" aria-live="polite">{note}</p>}
        bouton={<Bouton attend={attend} desactive={!cible} onClick={() => faire('choisir', c.cible)}><span className="coupe">{cible ? `Dévorer ${cible.prenom}` : 'Choisis quelqu’un'}</span></Bouton>}>
        <Grille gens={autres.filter((j) => !amis.some((m) => m.id === j.id))} choisis={c.cible ? [c.cible] : []} marques={marques} choisir={(id) => faire('viser', id)} />
      </Choisir>;
    }
    const plusieurs = (nb: number, gens: typeof vivants) => <Grille gens={gens} choisis={la} choisir={(id) => setChoisis(la.includes(id) ? la.filter((x) => x !== id) : [...la, id].slice(-nb))} />;
    if (c.role === 'renard' && c.epie) return <Flair gens={c.epie.map(tete)} oui={!!c.flair}><Bouton attend={attend} onClick={() => faire('dormir')}>{fermer}</Bouton></Flair>;
    if (c.role === 'renard' && c.pouvoir) { const nb = Math.min(3, autres.length); return <Choisir role="renard" titre="Qui flairer ?" texte="Choisis trois joueurs. S’il n’y a aucun loup, tu perds ton flair."
      bouton={<><Bouton genre="sec" attend={attend} onClick={() => faire('dormir')}>Pas cette nuit</Bouton><Bouton attend={attend} desactive={la.length < nb} onClick={() => agir(() => loup.groupe(c.place, p.tour, 'flairer', la))}>{la.length < nb ? 'Choisis trois joueurs' : 'Flairer ces trois-là'}</Bouton></>}>{plusieurs(nb, autres)}</Choisir>; }
    if (c.role === 'flute') {
      const libres = autres.filter((j) => !c.charmes?.includes(j.id));
      const nb = Math.min(2, libres.length);
      const deja = autres.filter((j) => c.charmes?.includes(j.id)).map((j) => j.prenom);
      return <Choisir role="flute" titre="Qui charmer ?" texte={deja.length ? `${deja.length > 3 ? `${deja.length} joueurs le sont` : `${et(deja)} ${deja.length > 1 ? 'le sont' : 'l’est'}`} déjà. Il t’en reste ${libres.length}.` : 'Choisis deux joueurs. Tu gagnes quand tous les autres sont charmés.'}
        bouton={nb ? <Bouton attend={attend} desactive={la.length < nb} onClick={() => agir(() => loup.groupe(c.place, p.tour, 'charmer', la))}><span className="coupe">{la.length < nb ? (nb > 1 ? 'Choisis deux joueurs' : 'Choisis quelqu’un') : `Charmer ${et(la.map((id) => tete(id).prenom))}`}</span></Bouton> : <Bouton attend={attend} onClick={() => faire('dormir')}>{fermer}</Bouton>}>{plusieurs(nb, libres)}</Choisir>;
    }
    if (c.role === 'salvateur' && c.pouvoir) return <Choisir role="salvateur" titre="Qui protéger ?" texte={c.lien && vivants.some((j) => j.id === c.lien) ? (c.lien === c.place ? 'Pas toi cette fois : tu t’es déjà protégé la nuit dernière.' : `Toi aussi, tu peux. Pas ${tete(c.lien).prenom} : c’était la nuit dernière.`) : 'Toi aussi, tu peux. Mais jamais le même deux nuits de suite.'} bouton={bouton('Protéger', () => faire('choisir', la[0]))}><Grille gens={vivants.filter((j) => j.id !== c.lien)} choisis={la} choisir={(id) => setChoisis([id])} /></Choisir>;
    if (c.role === 'corbeau' && c.pouvoir) return <Choisir role="corbeau" titre="Sur qui croasser ?" texte="Au prochain vote, cette personne aura déjà deux voix contre elle." bouton={<><Bouton genre="sec" attend={attend} onClick={() => faire('dormir')}>Personne cette nuit</Bouton>{bouton('Désigner', () => faire('choisir', la[0]))}</>}><Grille gens={autres.filter((j) => !gracie(j))} choisis={la} choisir={(id) => setChoisis([id])} /></Choisir>;
    if (c.role === 'singe' && c.pouvoir) return <Choisir role="singe" titre={c.vus.length ? 'Une carte de plus ?' : 'Retourner des cartes ?'} texte="Touche un joueur pour voir sa carte. Un loup, et tu sors. Tu ne joues qu’une nuit dans la partie." bouton={<Bouton genre={c.vus.length ? undefined : 'sec'} attend={attend} onClick={() => faire('dormir')}>{c.vus.length ? 'M’arrêter là' : 'Pas cette nuit'}</Bouton>}><Retourner gens={autres} vus={c.vus} bloque={attend} choisir={(id) => faire('retourner', id)} /></Choisir>;
    if (c.role === 'sauvage' && p.tour === 1) return <Choisir role="sauvage" titre="Qui est ton modèle ?" texte="Tant que cette personne joue, tu es du village. Si elle sort, tu deviens loup." bouton={bouton('Prendre', () => faire('choisir', la[0]))}><Grille gens={autres} choisis={la} choisir={(id) => setChoisis([id])} /></Choisir>;
    if (c.role === 'voyante' && c.pouvoir) {
      const vue = c.cible && c.vus.find((v) => v.id === c.cible);
      if (vue) return <><div className="puces" style={{ marginTop: 14 }}><Puce role="voyante" /></div><CarteVue qui={tete(vue.id)} role={vue.role} /><p className="sous" style={{ marginTop: 20 }}>{p.narrateur ? 'Retiens cette carte, puis referme les yeux.' : 'Au village de le croire, si tu en parles.'}</p><div className="pousse"><Bouton attend={attend} onClick={() => faire('dormir')}>{dormir}</Bouton></div></>;
      const marques = Object.fromEntries(c.vus.map((v) => { const I = ROLES[v.role].icone; return [v.id, <span key={v.id} className="deja" role="img" aria-label={`Déjà vu : ${ROLES[v.role].nom}`}><I size={15} strokeWidth={2.2} /></span>]; }));
      return <Choisir role="voyante" titre="Quelle carte voir ?" texte="Personne d’autre ne la verra." bouton={bouton('Voir la carte de', () => faire('choisir', la[0]))}><Grille gens={autres} choisis={la} marques={marques} choisir={(id) => setChoisis([id])} /></Choisir>;
    }
    if (c.role === 'cupidon' && p.tour === 1) {
      return <Choisir role="cupidon" titre="Qui s’aime ?" texte="Choisis deux joueurs, toi compris. Si l’un sort, l’autre sort aussi."
        bouton={<Bouton attend={attend} desactive={la.length < 2} onClick={() => faire('choisir', la[0], la[1])}><span className="coupe">{la.length < 2 ? 'Choisis deux joueurs' : `Lier ${et(la.map((id) => tete(id).prenom))}`}</span></Bouton>}>
        <Grille gens={vivants} choisis={la} choisir={(id) => setChoisis(la.includes(id) ? la.filter((x) => x !== id) : [...la, id].slice(-2))} />
      </Choisir>;
    }
    if (c.role === 'fille' && c.epie) return <>
      <div className="puces" style={{ marginTop: 14 }}><Puce role="fille" /></div>
      <div className="grande-tete">
        {c.epie.length ? <div className="egaux">{c.epie.map((id) => <span key={id}><Avatar emoji={tete(id).emoji} photo={tete(id).photo} taille={132} /></span>)}</div> : <Image icone={ROLES.loup.icone} />}
        <h1 className="h1 plus-petit" style={{ marginTop: 24 }}>{c.epie.length ? c.epie.map((id) => tete(id).prenom).join(' ou ') : 'Une latte a grincé'}</h1>
        <p className="sous" style={{ maxWidth: 310 }}>{c.epie.length ? 'L’un des deux est un loup-garou. Tu n’as pas pu voir lequel.' : 'Les loups savent que tu es là. Cette nuit, ils te choisissent, toi.'}</p>
      </div>
      <div className="pousse"><Bouton attend={attend} onClick={() => faire('dormir')}>Se rendormir</Bouton></div>
    </>;
    const fille = c.role === 'fille' && c.pouvoir;
    return <Choisir role={c.role} titre="Qui est un loup ?" texte={fille ? 'Donne ton avis, comme les autres, ou espionne : une fois sur trois, les loups te trouvent.' : 'À ton avis. Tout le monde répond, donc rien ne trahit les rôles.'} bouton={<>{fille && <Bouton genre="sec" icone={DoorOpen} attend={attend} onClick={() => faire('espionner')}>Espionner les loups</Bouton>}{bouton('Je soupçonne', () => faire('choisir', la[0]))}</>}><Grille gens={autres} choisis={la} choisir={(id) => setChoisis([id])} /></Choisir>;
  }

  /** Le téléphone du narrateur, la nuit : la phrase, qui joue, ce qui est choisi. */
  function raconterNuit() {
    const m = p.moment ?? 'fermer';
    const milieu = p.milieu ?? [];
    const c: Contexte = { tour: p.tour, seul: p.reglages.loups === 1, fille: !p.perdu && (milieu.includes('fille') || vivants.some((j) => j.role === 'fille')), sauvage: p.reglages.sauvage, ecrans: true };
    const appel = m === 'loup' ? 'loups' : m;
    const la = vivants.filter((j) => joue(j.role, m));
    const reste = la.filter((j) => !j.a_vote);
    const nom = (id: string | null | undefined) => (id ? tete(id).prenom : '');
    const noms = et(la.map((j) => j.prenom));
    const pas1 = p.pas === 1 && m !== 'fermer';
    const textes = pas1 ? [ferme(appel, c)] : [...(m === 'fermer' && maires.current.neuf ? [dits.mairie(nom(p.maire))] : []), ouvre(appel, c)];
    const deuxCartes = et(milieu.map((r) => ROLES[r].nom));
    const sans = (id: string) => !places.get(id)?.avec_telephone;
    // Personne parmi eux n'a de téléphone : le narrateur choisit tout de suite pour eux.
    const doigt = p.pas === 0 && reste.length > 0 && (main || la.every((j) => sans(j.id)));
    const cadreNuit = (cle: string, boutons: ReactNode, dessous?: ReactNode, petit?: boolean) => cadre(`conte${p.pas}${cle}`, <Raconte titre={`Nuit ${p.tour}`} quitter={demanderSortie} voirCartes={() => setQuestion('toutes')} moment={m === 'fermer' ? (p.tour > 1 ? 'lune' : 'nuit') : m} pluriel={!c.seul} textes={textes} petit={petit} boutons={boutons}>{dessous}</Raconte>);
    const suivante = <Bouton attend={attend} onClick={avancer}>Phrase suivante</Bouton>;

    if (doigt) {
      const un = reste[0];
      const faire = (...a: [Parameters<typeof loup.agir>[2], (string | null)?, (string | null)?, boolean?]) => agir(async () => { for (const j of reste) await loup.agir(j.id, p.tour, ...a); });
      const la2 = choisis.filter((id) => vivants.some((j) => j.id === id));
      const charmes = p.nuit?.charmes ?? [];
      const autres = m === 'blanc' ? vivants.filter((j) => estLoup(j.role) && j.role !== 'blanc') : m === 'salvateur' ? vivants.filter((j) => j.id !== un.lien)
        : m === 'flute' ? vivants.filter((j) => j.role !== m && !charmes.includes(j.id)) : m === 'corbeau' ? vivants.filter((j) => j.role !== m && !gracie(j)) : vivants.filter((j) => !joue(j.role, m) || m === 'cupidon');
      const montrer = (cle: string, x: ReactNode) => cadre(cle, <><Nav titre={`Nuit ${p.tour}`} versRetour={demanderSortie} />{x}</>);
      if (m === 'renard' && un.trio) return montrer('flair', <><Flair gens={un.trio.map(tete)} oui={!!un.flair}><Bouton attend={attend} onClick={() => faire('dormir')}>C’est vu</Bouton></Flair></>);
      if (m === 'renard' && !un.pouvoir) return cadreNuit('sansflair', <Bouton attend={attend} onClick={() => faire('dormir')}>Continuer</Bouton>, <Fiche gens={la} titre={un.prenom} texte="N’a plus de flair. Lis quand même et attends dix secondes." />);
      if (m === 'singe') { const vus = (un.vus ?? []).map((id) => ({ id, role: connu(id).role })); return cadreNuit('retourne', <Bouton genre={vus.length ? undefined : 'sec'} attend={attend} onClick={() => faire('dormir')}>{vus.length ? `${un.prenom} s’arrête là` : 'Pas cette nuit'}</Bouton>, <><p className="petit" style={{ margin: '12px 0' }}>{un.prenom} te montre un joueur : touche-le, puis tourne l’écran.</p><Retourner gens={autres} vus={vus} bloque={attend} choisir={(id) => faire('retourner', id)} /></>, true); }
      const passerTour = <button type="button" className="lien" style={{ flex: 'none' }} onClick={avancer}>{m === 'renard' ? 'Pas cette nuit' : m === 'blanc' ? 'Garder la meute' : m === 'corbeau' ? 'Personne cette nuit' : 'Passer son tour'}</button>;
      const retourDoigt = la.every((j) => sans(j.id)) ? null : <button type="button" className="lien" style={{ flex: 'none' }} onClick={() => setMain(false)}>Laisser {noms} choisir</button>;
      if (m === 'voleur') return cadre('voler', <><Nav titre="Nuit 1" versRetour={demanderSortie} droite={<Rond icone={Layers} nom="Toutes les cartes" onClick={() => setQuestion('toutes')} />} /><Lire petit textes={textes} /><p className="petit" style={{ marginTop: 8 }}>Tourne l’écran vers {un.prenom}, sans un mot.</p><Voler cartes={milieu} oblige={milieu.some(estLoup) && (milieu.every(estLoup) || !vivants.some((j) => estLoup(j.role)))} attend={attend} choisir={(k) => agir(() => loup.voler(un.id, k === null ? null : k + 1))} /></>);
      if (m === 'voyante' && un.cible) return cadre('montre', <><Nav titre={`Nuit ${p.tour}`} versRetour={demanderSortie} /><div className="puces" style={{ marginTop: 14 }}><Puce role="voyante" /></div><CarteVue qui={tete(un.cible)} role={connu(un.cible).role} /><p className="sous" style={{ marginTop: 20 }}>Tourne l’écran vers {un.prenom}, sans un mot. Continue quand c’est vu.</p><div className="pousse"><Bouton attend={attend} onClick={() => faire('dormir')}>C’est vu</Bouton></div></>);
      if (m === 'sorciere') { const v = p.potions?.vie ? p.potions.victime : null; return cadre('potions', <><Nav titre={`Nuit ${p.tour}`} versRetour={demanderSortie} droite={<Rond icone={Layers} nom="Toutes les cartes" onClick={() => setQuestion('toutes')} />} /><Lire petit textes={textes} /><p className="petit" style={{ marginTop: 8 }}>{un.prenom} te répond par gestes. Montre-lui la victime.</p><Potions victime={v ? tete(v) : null} vie={!!p.potions?.vie} mort={!!p.potions?.mort} gens={autres.filter((j) => j.id !== v)} bouton={(sauver, poison) => <Bouton attend={attend} onClick={() => faire('potions', poison, null, sauver)}>C’est fait</Bouton>} /></>); }
      const nb = Math.min({ cupidon: 2, flute: 2, renard: 3 }[m as string] ?? 1, autres.length);
      const pret = nb > 0 && la2.length >= nb;
      const combien = { 2: 'deux', 3: 'trois' }[nb];
      const verbe = { cupidon: `Lier ${et(la2.map(nom))}`, flute: `Charmer ${et(la2.map(nom))}`, renard: 'Flairer ces trois-là', voyante: `Montrer la carte de ${nom(la2[0])}`, salvateur: `Protéger ${nom(la2[0])}`, blanc: `Faire sortir ${nom(la2[0])}`, corbeau: `Désigner ${nom(la2[0])}` }[m as string] ?? `C’est ${nom(la2[0])}`;
      const valider = () => (m === 'flute' || m === 'renard' ? agir(() => loup.groupe(un.id, p.tour, m === 'flute' ? 'charmer' : 'flairer', la2)) : faire('choisir', la2[0], m === 'cupidon' ? la2[1] : null));
      return cadreNuit('doigt', <>
        <Bouton attend={attend} desactive={!pret} onClick={valider}><span className="coupe">{pret ? verbe : combien ? `Touche ${combien} prénoms` : 'Touche un prénom'}</span></Bouton>
        {retourDoigt ?? passerTour}
      </>, <>
        <p className="petit" style={{ margin: '12px 0' }}>{noms} {la.length > 1 ? 'te montrent' : 'te montre'} {combien ? `${combien} joueurs` : 'quelqu’un'} du doigt{m === 'renard' || m === 'corbeau' || m === 'blanc' ? ', ou fait non de la tête' : ''}.</p>
        <Grille gens={autres} choisis={la2} choisir={(id) => setChoisis(nb < 2 ? [id] : la2.includes(id) ? la2.filter((x) => x !== id) : [...la2, id].slice(-nb))} />
      </>, true);
    }

    let fiche: ReactNode = null;
    if (m === 'voleur') fiche = pas1 ? <Fiche titre={milieu.includes('voleur') ? 'Le voleur a pris une carte' : 'Le voleur garde sa carte'} texte={`Au milieu : ${deuxCartes}`} /> : <Fiche gens={la} titre={noms} texte={`Regarde les deux cartes : ${deuxCartes}`} />;
    else if (m === 'amoureux') {
      const loin = (p.amour ?? []).filter(sans).map(nom);
      fiche = p.amour ? <Fiche gens={p.amour.map(tete)} titre={`${et(p.amour.map(nom))} s’aiment`} texte={loin.length ? `Touche l’épaule de ${et(loin)} : pas de téléphone pour le savoir.` : 'Leur téléphone le leur dit.'} />
        : <Fiche icone={Heart} titre="Personne n’est amoureux" texte="Lis quand même et attends dix secondes, pour ne rien dévoiler." />;
    } else if (m === 'charmes') {
      const tenus = vivants.filter((j) => p.nuit?.charmes.includes(j.id));
      const libres = vivants.filter((j) => j.role !== 'flute' && !tenus.includes(j)).length;
      const loin = tenus.filter((j) => sans(j.id)).map((j) => j.prenom);
      fiche = tenus.length ? <Fiche gens={tenus} titre={`${tenus.length} sous le charme`} texte={loin.length ? `Touche l’épaule de ${et(loin)} : pas de téléphone pour le savoir.` : libres ? `Il en reste ${libres}` : 'Tout le village est charmé'} />
        : <Fiche icone={ROLES.flute.icone} titre="Personne n’est sous le charme" texte="Lis quand même et attends dix secondes, pour ne rien dévoiler." />;
    } else if (m !== 'fermer' && !la.length) fiche = <Fiche {...AU_MILIEU} />;
    else if (m === 'cupidon') fiche = <Fiche gens={la} titre={noms} texte={p.amour ? `A lié ${et(p.amour.map(nom))}` : pas1 ? 'N’a choisi personne' : 'Choisit sur son téléphone'} />;
    else if (m === 'voyante') { const v = la[0].cible; fiche = <Fiche gens={la} titre={noms} texte={v ? `${pas1 ? 'A vu' : 'Regarde'} la carte de ${nom(v)} : ${ROLES[connu(v).role].nom.toLowerCase()}` : pas1 ? 'N’a rien regardé' : 'Choisit sur son téléphone'} />; }
    else if (m === 'loup') {
      const cibles = [...new Set(la.map((j) => j.cible).filter((x): x is string => !!x))];
      fiche = <Fiche gens={la} titre={noms} texte={pas1 ? (cibles.length > 1 ? `Pas d’accord : ${cibles.map(nom).join(' ou ')}, au hasard` : cibles.length ? `${la.length > 1 ? 'Ont' : 'A'} choisi ${nom(cibles[0])}` : 'Aucune victime') : cibles.length ? `Pour l’instant : ${cibles.map(nom).join(' ou ')}` : la.some((j) => sans(j.id)) ? `${et(la.filter((j) => sans(j.id)).map((j) => j.prenom))} sans téléphone : choisis à leur place` : la.length > 1 ? 'Choisissent sur leur téléphone' : 'Choisit sur son téléphone'} />;
    } else if (m === 'sorciere') {
      // Protégée par le salvateur, ou ancien à sa première attaque : la victime ne sortira pas.
      const v = p.potions?.victime ? connu(p.potions.victime) : null;
      const sauve = v && ((v.id === p.nuit?.protege && v.role !== 'fille') ? 'protégé par le salvateur' : v.role === 'ancien' && v.pouvoir && !p.perdu ? 'l’ancien résiste' : '');
      const sortent = [...new Set([sauve ? null : p.potions?.victime, la[0].cible].filter((x): x is string => !!x))];
      fiche = <Fiche gens={la} titre={noms} texte={pas1 ? (sortent.length ? `Cette nuit, ${et(sortent.map(nom))} ${sortent.length > 1 ? 'sortent' : 'sort'}` : 'Personne ne sort cette nuit') : p.potions?.victime ? `Regarde ses potions. Victime : ${nom(p.potions.victime)}${sauve ? `, ${sauve}` : ''}` : 'Regarde ses potions'} />;
    } else if (m === 'sauvage') fiche = <Fiche gens={la} titre={noms} texte={la[0].lien ? `A pris ${nom(la[0].lien)} pour modèle` : pas1 ? 'N’a pas de modèle' : 'Choisit sur son téléphone'} />;
    else if (m === 'salvateur') fiche = <Fiche gens={la} titre={noms} texte={p.nuit?.protege ? `Protège ${nom(p.nuit.protege)}` : pas1 ? 'Ne protège personne' : 'Choisit sur son téléphone'} />;
    else if (m === 'renard') fiche = la[0].trio ? <Fiche gens={la[0].trio.map(tete)} titre={la[0].flair ? 'Ça sent le loup' : 'Aucun loup'} texte={`Dans le trio choisi par ${noms}`} /> : <Fiche gens={la} titre={noms} texte={pas1 ? 'N’a rien flairé' : la[0].pouvoir ? 'Choisit sur son téléphone' : 'N’a plus de flair'} />;
    else if (m === 'blanc') fiche = <Fiche gens={la} titre={noms} texte={p.nuit?.blanc ? `Fait sortir ${nom(p.nuit.blanc)}` : pas1 ? 'Garde la meute' : 'Choisit sur son téléphone'} />;
    else if (m === 'flute') fiche = <Fiche gens={la} titre={noms} texte={p.nuit?.neufs.length ? `A charmé ${et(p.nuit.neufs.map(nom))}` : pas1 ? 'N’a charmé personne' : 'Choisit sur son téléphone'} />;
    else if (m === 'corbeau') fiche = <Fiche gens={la} titre={noms} texte={p.corbeau ? `A désigné ${nom(p.corbeau)}` : pas1 ? 'N’a désigné personne' : 'Choisit sur son téléphone'} />;
    else if (m === 'singe') { const vus = la[0].vus ?? []; const pris = p.nuit?.pris === la[0].id; fiche = <Fiche gens={la} titre={pris ? `${noms} sortira ce matin` : noms} texte={vus.length ? `A vu ${et(vus.map(nom))}${pris ? ', et le dernier est un loup' : ''}` : pas1 ? 'N’a rien retourné' : 'Choisit sur son téléphone'} />; }
    if (p.pas === 0 && reste.length > 0) return cadreNuit('', <>
      <Bouton genre="sec" desactive>On attend {et(reste.map((j) => j.prenom))}</Bouton>
      <button type="button" className="lien" style={{ flex: 'none' }} onClick={() => { setChoisis([]); setMain(true); }}>Choisir à {reste.length > 1 ? 'leur' : 'sa'} place</button>
    </>, fiche);
    return cadreNuit('', suivante, fiche);
  }
  /** Le téléphone du narrateur, le jour. */
  const raconterJour = (titre: string, moment: Parameters<typeof Raconte>[0]['moment'], textes: string[], dessous: ReactNode, boutons: ReactNode, droite?: ReactNode) =>
    cadre('conte', <Raconte titre={titre} quitter={demanderSortie} voirCartes={() => setQuestion('toutes')} moment={moment} textes={[...(maires.current.neuf && p.maire ? [dits.mairie(tete(p.maire).prenom)] : []), ...textes]} boutons={boutons} droite={droite}>{dessous}</Raconte>);
  const minuteur = <div className="fiche"><Bloc><div className="ligne"><Timer className="rose" size={24} strokeWidth={1.8} /><span className="fl temps-lu"><Temps ms={ms} /></span><button type="button" className="bouton sec presse" style={{ flex: 'none', width: 'auto', minHeight: 44, padding: '0 18px' }} onClick={() => agir(() => loup.minute(salon.id))}><span><Plus size={18} strokeWidth={1.8} />1 min</span></button></div></Bloc></div>;
  const decompte = (quoi: string) => { const n = votants.filter((j) => j.a_vote).length; return [
    <Fiche key="f" icone={Vote} titre={`${pluriel(n, 'vote')} sur ${votants.length}`} texte={votants.length - n < 4 ? `On attend ${et(votants.filter((j) => !j.a_vote).map((j) => j.prenom))}` : 'Chacun vote sur son téléphone'} droite={<Temps ms={ms} />} />,
    <Bouton key="b" genre="sec" attend={attend} onClick={avancer}>{quoi}</Bouton>] as const; };
  const jour = p.jour || p.phase === 'debat' || p.phase === 'election' || p.phase === 'mairie' ? `Jour ${p.tour}` : 'Vote';
  if (p.phase === 'matin' || p.phase === 'tir' || p.phase === 'sortie' || p.phase === 'chasse') {
    const chasseur = joueurs.find((j) => j.role === 'chasseur');
    const idiot = p.phase === 'sortie' && p.dit.idiot ? connu(p.dit.idiot) : null;
    const s = { dit: p.dit, idiot, phase: p.phase, jour: p.jour, sortis: p.sortis.map(connu), tireur: p.tireur ? connu(p.tireur) : null, chasseur, gagnant: p.gagnant, loups: p.loups, amour: p.amour };
    const sansMaire = !!p.maire && tete(p.maire).sorti;
    const suiteMaire = sansMaire ? 'suite' : p.bouc ? 'bouc' : p.reglages.maire && !p.maire ? 'elire' : null;
    // L'ancien attaqué, ou ceux que la flûte a charmés cette nuit : leur téléphone le leur dit avant le reste.
    const mot = p.phase === 'matin' && p.cartes.find((x) => x.place === moi?.id && (x.tenu || (!p.narrateur && x.neuf && x.charme && !moi.sorti)));
    if (mot && annonce !== 'lu') return cadre('mot', <><Nav titre={jour} sansRetour />{mot.tenu ? <Message role="ancien" image={<Avatar emoji={moi!.emoji} photo={moi!.photo} taille={150} />} titre="Tu as tenu bon" texte="Les loups sont venus chez toi cette nuit. La prochaine fois, tu sortiras. Personne d’autre ne le sait."><Bouton onClick={() => setAnnonce('lu')}>J’ai compris</Bouton></Message> : charme(mot, <Bouton onClick={() => setAnnonce('lu')}>J’ai compris</Bouton>)}</>);
    if (p.phase === 'chasse' && p.tireur) {
      const c = p.cartes.find((x) => x.place === p.tireur);
      const temps = <Temps ms={ms} />;
      const cible = vivants.find((j) => j.id === choisis[0]);
      if (c && c.place !== moi?.id && passe !== c.place) return passer(c, jour, temps, 'Le chasseur a droit à un dernier tir.');
      if (c) return cadre('tir', <><Nav titre={jour} sansRetour droite={temps} />
        <Choisir role="chasseur" titre="Dernier tir" texte="Tu sors, mais tu emportes quelqu’un avec toi." bouton={<Bouton attend={attend} desactive={!cible} onClick={() => agir(() => loup.agir(c.place, p.tour, 'tirer', cible!.id))}><span className="coupe">{cible ? `Tirer sur ${cible.prenom}` : 'Choisis quelqu’un'}</span></Bouton>}>
          <Grille gens={vivants} choisis={cible ? [cible.id] : []} choisir={(id) => setChoisis([id])} />
        </Choisir></>);
      if (conteur) return raconterJour(jour, 'chasseur', [dits.chasse(tete(p.tireur).prenom)], <Fiche gens={[tete(p.tireur)]} titre={tete(p.tireur).prenom} texte="Choisit sa cible sur son téléphone" droite={temps} />, <Bouton genre="sec" desactive>On attend {tete(p.tireur).prenom}</Bouton>);
      return cadre('', <><Nav titre={jour} sansRetour droite={partir} /><Sortie s={s} compte={p.reglages.compte} moi={moi?.id}><Bloc><div className="ligne" style={{ minHeight: 60 }}><Crosshair size={22} strokeWidth={1.8} /><span className="fl">{tete(p.tireur).prenom} choisit sa cible…</span><Temps ms={ms} /></div></Bloc></Sortie></>);
    }
    if (conteur) {
      const q = s.sortis;
      const boivent = p.reglages.compte === 'gorgees' ? q.filter((j) => !j.parti) : [];
      const suitePhrases = [p.dit.colosse && q.find((j) => j.role === 'colosse') ? dits.colosse(q.find((j) => j.role === 'colosse')!.prenom, tete(p.dit.colosse).prenom) : '', p.dit.memoire ? dits.memoire() : ''];
      const phrase = idiot ? dits.idiot(idiot.prenom) : p.phase === 'matin' ? dits.matin(q) : p.phase === 'tir' ? dits.tir(chasseur?.prenom ?? 'Le chasseur', q) : dits.sortie(q);
      return raconterJour(jour, p.phase === 'matin' ? 'jour' : p.phase === 'tir' ? 'chasseur' : 'sortie', [phrase, ...suitePhrases, ...(p.gagnant ? [finale(p.gagnant, vainqueurs())] : [])],
        idiot ? <Fiche gens={[idiot]} titre={`${idiot.prenom} reste en jeu`} texte="Ne vote plus, et on ne vote plus contre lui" /> : q.length > 0 && <Fiche gens={q} titre={`${et(q.map((j) => j.prenom))} ${q.length > 1 ? 'sortent' : 'sort'}`} texte={p.amour && q.length > 1 && p.amour.every((id) => q.some((j) => j.id === id)) ? 'Cupidon les avait liés' : boivent.length ? (boivent.length > 1 ? '1 gorgée chacun, tout de suite' : '1 gorgée, tout de suite') : q.map((j) => ROLES[j.role].nom).join(', ')} />,
        <Bouton attend={attend} onClick={avancer}>{p.gagnant ? 'Voir le résultat' : 'Phrase suivante'}</Bouton>);
    }
    const suite = p.gagnant ? `${nomHote} affiche le résultat.` : p.tireur ? `${tete(p.tireur).prenom} va choisir sa cible.` : sansMaire ? `${tete(p.maire!).prenom} va choisir la suite.` : p.bouc ? `${tete(p.bouc).prenom} va choisir qui votera demain.` : p.jour ? (suiteMaire ? 'Le village va élire son maire.' : `${nomHote} lance le débat.`) : `${nomHote} lance la nuit.`;
    return cadre('', <><Nav titre={jour} sansRetour droite={partir} /><Sortie s={s} compte={p.reglages.compte} moi={moi?.id}>
      {mene ? <Bouton attend={attend} onClick={avancer}>{p.tireur && !p.gagnant ? 'Au chasseur de tirer' : suiteSortie(p, suiteMaire)}</Bouton> : attendre(suite)}
    </Sortie></>);
  }

  if (p.phase === 'succession' && p.maire) {
    const c = p.cartes.find((x) => x.place === p.maire);
    const temps = <Temps ms={ms} />;
    const cible = vivants.find((j) => j.id === choisis[0]);
    const m = tete(p.maire);
    if (c && c.place !== moi?.id && passe !== c.place) return passer(c, jour, temps, 'Le maire choisit qui prend la suite.');
    if (c) return cadre('suite', <><Nav titre={jour} sansRetour droite={temps} />
      <Choisir repere={<Repere icone={Medal}>Maire</Repere>} titre="À qui la mairie ?" texte="Tu sors de la partie. Choisis qui aura la voix double." bouton={<Bouton attend={attend} desactive={!cible} onClick={() => agir(() => loup.agir(c.place, p.tour, 'succeder', cible!.id))}><span className="coupe">{cible ? `Choisir ${cible.prenom}` : 'Choisis quelqu’un'}</span></Bouton>}>
        <Grille gens={vivants} choisis={cible ? [cible.id] : []} choisir={(id) => setChoisis([id])} />
      </Choisir></>);
    if (conteur) return raconterJour(jour, 'maire', [dits.succession(m.prenom)], <Fiche gens={[m]} titre={m.prenom} texte="Choisit la suite sur son téléphone" droite={temps} />, <Bouton genre="sec" desactive>On attend {m.prenom}</Bouton>);
    return cadre('', <><Nav titre={jour} sansRetour droite={temps} /><div className="grande-tete"><Avatar emoji={m.emoji} photo={m.photo} taille={140} /><h1 className="h1 plus-petit" style={{ marginTop: 22 }}>{m.prenom} quitte la mairie</h1><p className="sous" style={{ maxWidth: 310 }}>Son dernier geste : choisir qui prend la suite.</p></div></>);
  }

  if (p.phase === 'bouc' && p.bouc) {
    const c = p.cartes.find((x) => x.place === p.bouc);
    const temps = <Temps ms={ms} />;
    const b = tete(p.bouc);
    const gens = vivants.filter((j) => !gracie(j));
    const la = choisis.filter((id) => gens.some((j) => j.id === id));
    if (c && c.place !== moi?.id && passe !== c.place) return passer(c, 'Vote', temps, 'Le bouc émissaire choisit qui votera demain.');
    if (c) return cadre('votants', <><Nav titre="Vote" sansRetour droite={temps} />
      <Choisir role="bouc" titre="Qui votera demain ?" texte="Avant de partir, tu choisis qui aura le droit de voter demain." bouton={<Bouton attend={attend} desactive={!la.length} onClick={() => agir(() => loup.groupe(c.place, p.tour, 'votants', la))}>{la.length ? `${pluriel(la.length, 'joueur')} ${la.length > 1 ? 'voteront' : 'votera'}` : 'Choisis au moins un joueur'}</Bouton>}>
        <Grille gens={gens} choisis={la} choisir={(id) => setChoisis(la.includes(id) ? la.filter((x) => x !== id) : [...la, id])} />
      </Choisir></>);
    if (conteur) return raconterJour('Vote', 'bouc', [dits.bouc(b.prenom)], <Fiche gens={[b]} titre={b.prenom} texte="Choisit sur son téléphone" droite={temps} />, <Bouton genre="sec" desactive>On attend {b.prenom}</Bouton>);
    return cadre('', <><Nav titre="Vote" sansRetour droite={temps} /><div className="grande-tete"><Avatar emoji={b.emoji} photo={b.photo} taille={140} /><h1 className="h1 plus-petit" style={{ marginTop: 22 }}>{b.prenom} se venge</h1><p className="sous" style={{ maxWidth: 310 }}>Le bouc émissaire choisit qui aura le droit de voter demain.</p></div></>);
  }
  if (p.phase === 'corbeau' && p.corbeau) {
    const v = tete(p.corbeau);
    if (conteur) return raconterJour(jour, 'corbeau', [dits.corbeau(v.prenom)], <Fiche gens={[v]} titre={v.prenom} texte="Commence le vote avec deux voix" />, <Bouton attend={attend} onClick={avancer}>Phrase suivante</Bouton>);
    return cadre('', <><Nav titre={jour} sansRetour droite={partir} /><Croasse qui={v}>{mene ? <Bouton attend={attend} onClick={avancer}>Lancer le débat</Bouton> : attendre(`${nomHote} lance le débat.`)}</Croasse></>);
  }

  if (p.phase === 'election') {
    const temps = <Temps ms={ms} />;
    const c = cartes.find((x) => tete(x.place).vote && !tete(x.place).a_vote);
    const repere = <Repere icone={Medal}>Élection du maire</Repere>;
    if (c) {
      const amoi = c.place === moi?.id;
      if (!amoi && passe !== c.place) return passer(c, jour, temps, moi && !moi.sorti ? 'Tu as voté, c’est son tour.' : 'C’est son tour de voter.');
      const cible = vivants.find((x) => x.id === choisis[0]);
      return cadre(`elire${c.place}`, <><Nav titre={amoi ? jour : tete(c.place).prenom} sansRetour droite={temps} />
        <Choisir repere={repere} titre="Qui pour maire ?" texte="Sa voix comptera double. Tu peux voter pour toi." bouton={<Bouton attend={attend} desactive={!cible} onClick={() => { agir(() => loup.agir(c.place, p.tour, 'elire', cible!.id)); setChoisis([]); }}><span className="coupe">{cible ? `Voter pour ${cible.prenom}` : 'Choisis quelqu’un'}</span></Bouton>}>
          <Grille gens={vivants} choisis={cible ? [cible.id] : []} choisir={(id) => setChoisis([id])} />
        </Choisir></>);
    }
    if (conteur) { const [fiche, bouton] = decompte('Fermer le vote'); return raconterJour(jour, 'election', [dits.election()], fiche, bouton); }
    return cadre('attente', <>
      <Nav titre={jour} sansRetour droite={temps} />
      <div style={{ marginTop: 18 }}><Titre sous="Le village élit son maire.">{pluriel(votants.filter((j) => j.a_vote).length, 'vote')} sur {votants.length}</Titre></div>
      <Presence gens={votants.map((j) => ({ ...j, fait: j.a_vote, absent: absent(j.id) }))} />
      {mene && <div className="pousse"><Bouton attend={attend} onClick={avancer}>Fermer le vote</Bouton></div>}
    </>);
  }
  if (p.phase === 'mairie' && p.maire) {
    const m = tete(p.maire);
    const n = (p.voix ?? []).filter((v) => v.pour === m.id).length;
    if (conteur) return raconterJour(jour, 'election', [dits.mairie(m.prenom)], <Fiche gens={[m]} titre={`${m.prenom}, maire`} texte={n ? `${n} voix sur ${(p.voix ?? []).length}` : 'Personne n’a voté : le hasard a choisi'} />, <Bouton attend={attend} onClick={avancer}>Phrase suivante</Bouton>);
    return cadre('', <><Nav titre={jour} sansRetour droite={partir} /><Mairie qui={m} texte={m.id === moi?.id ? 'Ta voix compte double, et en cas d’égalité, ta décision suffit. Si tu sors, tu choisis qui prend la suite.' : undefined}>{mene ? <Bouton attend={attend} onClick={avancer}>Lancer le débat</Bouton> : attendre(`${nomHote} lance le débat.`)}</Mairie></>);
  }
  if (p.phase === 'tranche' && p.maire) {
    const c = cartes.find((x) => x.place === p.maire);
    const temps = <Temps ms={ms} />;
    const m = tete(p.maire);
    const gens = (p.egaux ?? []).map(tete);
    const cible = gens.find((j) => j.id === choisis[0]);
    if (c && c.place !== moi?.id && passe !== c.place) return passer(c, 'Vote', temps, 'Égalité : le maire tranche.');
    if (c) return cadre('tranche', <><Nav titre="Vote" sansRetour droite={temps} />
      <Choisir repere={<Repere icone={Medal}>Maire</Repere>} titre="À toi de trancher" texte={`${et(gens.map((j) => j.prenom))} ont autant de voix. Qui sort ?`} bouton={<Bouton attend={attend} desactive={!cible} onClick={() => agir(() => loup.agir(c.place, p.tour, 'trancher', cible!.id))}><span className="coupe">{cible ? `Faire sortir ${cible.prenom}` : 'Choisis quelqu’un'}</span></Bouton>}>
        {gens.length === 2 ? <Duel choix={gens.map((g) => ({ id: g.id, nom: g.prenom, image: <Avatar emoji={g.emoji} photo={g.photo} taille={96} /> }))} choisi={cible?.id ?? null} choisir={(id) => setChoisis([id])} /> : <Grille gens={gens} choisis={cible ? [cible.id] : []} choisir={(id) => setChoisis([id])} />}
      </Choisir></>);
    if (conteur) return raconterJour('Vote', 'maire', [dits.tranche(gens.map((j) => j.prenom), m.prenom)], <Fiche gens={[m]} titre={m.prenom} texte="Choisit sur son téléphone" droite={temps} />, <Bouton genre="sec" desactive>On attend {m.prenom}</Bouton>);
    return cadre('', <><Nav titre="Vote" sansRetour droite={temps} /><div className="grande-tete"><div className="egaux">{gens.slice(0, 3).map((g) => <span key={g.id}><Avatar emoji={g.emoji} photo={g.photo} taille={gens.length > 2 ? 96 : 124} /></span>)}</div><h1 className="h1 plus-petit" style={{ marginTop: 22 }}>{m.prenom} tranche</h1><p className="sous" style={{ maxWidth: 310 }}>Le maire choisit entre {et(gens.map((j) => j.prenom))}.</p></div></>);
  }

  if (p.phase === 'debat') {
    const m = `${Math.floor(Math.ceil(ms / 1000) / 60)}:${String(Math.ceil(ms / 1000) % 60).padStart(2, '0')}`;
    const boutons = (cartes.length > 0 || mene) && <>
      <div style={{ display: 'flex', gap: 12 }}>
        {cartes.length > 1 || (cartes.length === 1 && cartes[0].place !== moi?.id) ? <Bouton genre="sec" icone={Eye} onClick={() => setQuestion('carte')}>Une carte</Bouton> : cartes.length === 1 && <RevoirMaCarte jeu={JEU} face={face(cartes[0])} />}
        {mene && !conteur && <Bouton genre="sec" icone={Plus} onClick={() => agir(() => loup.minute(salon.id))}>1 min</Bouton>}
      </div>
      {mene && <Bouton attend={attend} onClick={avancer}>Passer au vote</Bouton>}
    </>;
    if (conteur) return raconterJour(jour, 'debat', [ms ? dits.debat(p.reglages.minutes) : 'C’est l’heure. On passe au vote.'], minuteur, boutons);
    if (moi?.sorti) return horsJeu(`${jour}, ${m}`, partir, boutons || undefined);
    return cadre('', <>
      <Nav titre={jour} sansRetour droite={partir} />
      <Chrono ms={ms} total={p.reglages.minutes * 60e3} />
      <p className="sous" style={{ marginTop: 28 }}>{ms ? `${p.loups === null ? `${pluriel(vivants.length, 'joueur')}, dont des loups` : `${pluriel(vivants.length, 'joueur')}, dont ${pluriel(p.loups, 'loup')}`}.${p.maire ? ` Maire : ${tete(p.maire).prenom}.` : ''}${restreint?.length ? ` ${restreint.length > 1 ? `Seuls ${et(restreint)} votent` : `Seul le vote de ${restreint[0]} compte`} aujourd’hui.` : ''}${p.corbeau ? ` Corbeau : deux voix contre ${tete(p.corbeau).prenom}.` : ''} Qui ment ?` : mene ? 'C’est l’heure. Passez au vote.' : `C’est l’heure. ${nomHote} lance le vote.`}</p>
      <div className="pousse">{boutons}</div>
    </>);
  }

  if (p.phase === 'vote') {
    const temps = <Temps ms={ms} />;
    const c = cartes.find((x) => tete(x.place).vote && !tete(x.place).a_vote);
    if (c) {
      const amoi = c.place === moi?.id;
      if (!amoi && passe !== c.place) return passer(c, 'Vote', temps, moi?.sorti ? 'C’est son tour de voter.' : 'Tu as voté, c’est son tour.');
      const gens = vivants.filter((x) => x.id !== c.place && x.id !== c.amour && !gracie(x) && (!p.revote || p.egaux?.includes(x.id)));
      const cible = gens.find((x) => x.id === choisis[0]);
      const bouton = <Bouton attend={attend} desactive={!cible} onClick={() => { agir(() => loup.agir(c.place, p.tour, 'voter', cible!.id)); setChoisis([]); }}><span className="coupe">{cible ? `Voter contre ${cible.prenom}` : 'Choisis quelqu’un'}</span></Bouton>;
      const double = c.place === p.maire;
      if (!gens.length) return cadre(`vote${c.place}`, <><Nav titre={amoi ? 'Vote' : tete(c.place).prenom} sansRetour droite={temps} />
        <div className="grande-tete"><Image icone={Heart} taille={110} /><h1 className="h1 plus-petit" style={{ marginTop: 24 }}>Pas contre {c.amour ? tete(c.amour).prenom : 'ton amour'}</h1><p className="sous" style={{ maxWidth: 310 }}>Deux amoureux ne votent pas l’un contre l’autre. Cette fois, tu ne votes pas.</p></div>
        <div className="pousse"><Bouton attend={attend} onClick={() => agir(() => loup.agir(c.place, p.tour, 'voter', null))}>D’accord</Bouton></div></>);
      return cadre(`vote${c.place}`, <>
        <Nav titre={amoi ? 'Vote' : tete(c.place).prenom} sansRetour droite={temps} />
        <Choisir titre={p.revote ? 'Égalité' : 'Qui sort ?'} texte={p.revote ? `On revote entre ${et((p.egaux ?? []).map((id) => tete(id).prenom))}. Encore égalité ? Personne ne sort.` : p.corbeau ? `Le corbeau a déjà mis deux voix contre ${c.place === p.corbeau ? 'toi' : tete(p.corbeau).prenom}.${double ? ' Ta voix de maire compte double.' : ''}` : double ? 'Tu es maire, ta voix compte double.' : 'Personne ne voit ton vote avant la fin.'} bouton={bouton}>
          {gens.length === 2 ? <Duel choix={gens.map((g) => ({ id: g.id, nom: g.prenom, image: <Avatar emoji={g.emoji} photo={g.photo} taille={96} /> }))} choisi={cible?.id ?? null} choisir={(id) => setChoisis([id])} />
            : <Grille gens={gens} choisis={cible ? [cible.id] : []} marques={marques} choisir={(id) => setChoisis([id])} />}
        </Choisir>
      </>);
    }
    if (conteur) { const [fiche, bouton] = decompte('Fermer le vote'); return raconterJour('Vote', 'vote', p.revote ? [dits.revote((p.egaux ?? []).map((id) => tete(id).prenom))] : [dits.vote(), restreint ? dits.restreint(restreint) : ''], fiche, bouton); }
    const faits = votants.filter((j) => j.a_vote).length;
    const spectateur = !!moi && !moi.sorti && !moi.vote;
    return cadre('attente', <>
      <Nav titre="Vote" sansRetour droite={temps} />
      <div style={{ marginTop: 18 }}><Titre sous={spectateur ? (gracie(moi) ? 'Le village t’a gracié : tu ne votes plus.' : 'Le bouc émissaire a choisi : tu ne votes pas aujourd’hui.') : 'Le vote se ferme tout seul à la fin du temps.'}>{pluriel(faits, 'vote')} sur {votants.length}</Titre></div>
      <Presence gens={votants.map((j) => ({ ...j, fait: j.a_vote, absent: absent(j.id) }))} />
      {mene && <div className="pousse"><Bouton attend={attend} onClick={avancer}>Fermer le vote</Bouton></div>}
    </>);
  }

  if (p.phase === 'resultat') {
    const poids = (qui: { id: string }[]) => qui.reduce((n, j) => n + (j.id === p.maire ? 2 : 1), 0);
    const plume = p.revote ? null : p.corbeau;
    const total = (l: { id: string; qui: { id: string }[] }) => poids(l.qui) + (l.id === plume ? 2 : 0);
    const lignes = [...new Set([...(p.voix ?? []).map((v) => v.pour), ...(plume ? [plume] : [])])].map((id) => ({ id, qui: (p.voix ?? []).filter((v) => v.pour === id).map((v) => tete(v.de)) })).sort((a, b) => total(b) - total(a));
    const egaux = et((p.egaux ?? []).map((id) => tete(id).prenom));
    const tranche = !p.elu && !!p.egaux && !!p.maire && !p.paie;
    const encore = !p.elu && !!p.egaux && !p.revote && !tranche && !p.paie;
    const [titre, texte] = p.elu ? [`Le village a choisi ${tete(p.elu).prenom}`, 'Maintenant, tout le monde voit les votes.']
      : p.paie ? ['Égalité', `Entre ${egaux}. Le bouc émissaire va payer pour eux.`] : tranche ? ['Égalité', `Entre ${egaux}. ${tete(p.maire!).prenom} va trancher.`] : encore ? ['Égalité', `On revote entre ${egaux}.`] : p.egaux ? ['Encore égalité', 'Personne ne sort. La nuit va tomber.'] : lignes.length ? ['Personne ne sort', 'La nuit va tomber.'] : ['Personne n’a voté', 'Personne ne sort. La nuit va tomber.'];
    const tableau = lignes.length > 0 && <Bloc>{lignes.map(({ id, qui }) => (
        <div key={id} className="ligne voix-pour"><Avatar emoji={tete(id).emoji} photo={tete(id).photo} taille={44} /><span className="fl"><b>{tete(id).prenom}</b><small>{total({ id, qui })} voix{[qui.some((q) => q.id === p.maire) && 'maire', id === plume && 'corbeau'].filter(Boolean).map((x) => `, ${x} compris`).join('').replace('maire compris, corbeau compris', 'maire et corbeau compris')}</small></span>
          <span className="votants" data-serre={qui.length > 4 || undefined} role="img" aria-label={qui.length ? `Votes de ${et(qui.map((q) => q.prenom))}` : 'Le corbeau'}>{!qui.length && <Bird className="gris" size={24} strokeWidth={1.8} />}{qui.map((q) => <Avatar key={q.id} emoji={q.emoji} photo={q.photo} taille={32} />)}</span></div>
      ))}</Bloc>;
    const action = p.elu ? 'Voir sa carte' : p.paie ? 'Voir qui paie' : tranche ? 'Au maire de trancher' : encore ? 'Revoter' : 'La nuit tombe';
    if (conteur) { const noms = (p.egaux ?? []).map((id) => tete(id).prenom); return raconterJour('Vote', 'vote', [p.elu ? dits.resultat(tete(p.elu).prenom) : p.paie ? dits.egalite() : tranche ? dits.tranche(noms, tete(p.maire!).prenom) : encore ? dits.revote(noms) : dits.personne()], tableau && <div style={{ marginTop: 20 }}>{tableau}</div>, <Bouton attend={attend} onClick={avancer}>{action}</Bouton>); }
    return cadre('', <>
      <Nav titre="Vote" sansRetour droite={partir} />
      <div style={{ margin: '22px 0 24px' }}><Titre sous={texte}>{titre}</Titre></div>
      {tableau}
      <div className="pousse colle">{mene ? <Bouton attend={attend} onClick={avancer}>{action}</Bouton> : attendre(p.paie ? `${nomHote} montre qui paie.` : tranche ? `${tete(p.maire!).prenom} va trancher.` : p.elu ? `${nomHote} montre sa carte.` : encore ? `${nomHote} relance le vote.` : `${nomHote} lance la nuit.`)}</div>
    </>);
  }

  if (p.phase === 'fin' && p.gagnant) {
    const vers = (...suite: string[]) => { aller(`/salon/${code}`, { remplacer: true, sens: -1 }); suite.forEach((s) => aller(s)); pauseEau(p.reglages.compte); };
    const groupe = () => { local.changer({ joueurs: p.joueurs.map(({ prenom, emoji }) => ({ prenom, emoji })) }); vers('/groupe/nouveau'); };
    return cadre('', <Resultat><Fin gagnant={p.gagnant} amour={p.amour} compte={p.reglages.compte} joueurs={p.joueurs.map((j) => ({ ...connu(j.id), score: j.score }))} profil={moi && !moi.parti ? (aGagne(connu(moi.id), p.gagnant, p.amour) ? 20 : 5) : conteur ? 5 : undefined}>
      {hote ? <>
        <Bouton onClick={() => vers(`/salon/${code}/loup-garou`)}>Rejouer</Bouton>
        <div style={{ display: 'flex', gap: 10 }}><Bouton genre="sec serre" onClick={() => vers(`/salon/${code}/jeux`)}>Changer de jeu</Bouton><Bouton genre="sec serre" onClick={groupe}>Garder le groupe</Bouton></div>
      </> : <>
        <Bouton onClick={() => vers()}>Revenir au salon</Bouton>
        <Bouton genre="sec" onClick={groupe}>Garder le groupe</Bouton>
      </>}
    </Fin></Resultat>);
  }
  return cadre('', vide);
}
/** Les points du profil viennent de changer : on les relit. */
function Resultat({ children }: { children: ReactNode }) {
  useEffect(() => { void actualiserProfil().catch(() => {}); }, []);
  return children;
}
