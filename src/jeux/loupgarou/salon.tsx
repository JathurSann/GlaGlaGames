import { Crosshair, Eye, LogOut, Moon, MoonStar, Plus, Skull } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FeuillePerdue, Perdu, SalonQuitte } from '../../ecrans/salon';
import { aller, chemin } from '../../lib/chemin';
import { actualiserProfil } from '../../lib/compte';
import { local } from '../../lib/local';
import { pluriel } from '../../lib/regles';
import { photoMasqueePourMoi, relire, salonEnCours } from '../../lib/salon';
import { sentir } from '../../lib/sensations';
import * as serveur from '../../lib/serveur';
import { Avatar, Bloc, Bouton, Nav, Rond, Titre } from '../../ui/base';
import { direErreur } from '../../ui/erreurs';
import { Annonces } from '../annonces';
import { commencerEau, pauseEau } from '../undercover/eau';
import { CarteSecrete, ChoisirCarte, Chrono, Etape, Gorgee, GrandeTete, Presence, Question, RevoirMaCarte, Temps, useEcranAllume, useReste } from '../undercover/pieces';
import { Cartes, CarteVue, Choisir, Duel, et, FaceRole, Fin, Grille, Image, JEU, Options, Potions, Puce, ROLES, Sortie, suiteSortie } from './pieces';
import { aGagne, MIN, type Role } from './regles';

const { loup } = serveur;
const vide = <span className="tourne" style={{ position: 'static', margin: '34vh auto 0', width: 30, height: 30 }} />;

export function OptionsSalon({ code }: { code: string }) {
  const { salon, etat } = salonEnCours.utiliser();
  const [attend, setAttend] = useState(false);
  const permis = !salon || (salon.je_suis_hote && salon.places.length >= MIN);
  useEffect(() => { if (etat === 'parti' || !permis) aller(`/salon/${code}`, { remplacer: true, sens: -1 }); }, [permis, etat, code]);
  if (!salon || !permis) return <div className="corps"><Nav titre={JEU} versRetour={`/salon/${code}`} />{vide}</div>;
  return <Options key={salon.places.length} n={salon.places.length} versRetour={`/salon/${code}`} attend={attend} lancer={(r) => {
    setAttend(true);
    loup.lancer(salon.id, r).then(relire).catch(direErreur).finally(() => setAttend(false));
  }} />;
}

export function PartieSalon({ code }: { code: string }) {
  const { salon, etat } = salonEnCours.utiliser();
  const absente = !!salon && !salon.loup && !salon.partie && !salon.purple && etat !== 'parti';
  useEffect(() => { if (absente && chemin.lire().chemin === `/salon/${code}/loup-garou/partie`) aller(`/salon/${code}`, { remplacer: true, sens: -1 }); }, [absente, code]);
  if (etat === 'parti') return <SalonQuitte />;
  if (!salon?.loup) return <div className="corps">{etat === 'perdu' ? <Perdu /> : vide}</div>;
  return <EnJeu salon={salon} p={salon.loup} />;
}

function EnJeu({ salon, p }: { salon: serveur.Salon; p: serveur.LoupSalon }) {
  useEcranAllume();
  const { presents, finLe } = salonEnCours.utiliser();
  local.utiliser();
  const [question, setQuestion] = useState<'quitter' | 'carte' | null>(null);
  /** La place à qui le téléphone vient d'être passé, pour cette étape. */
  const [passe, setPasse] = useState('');
  const [revoir, setRevoir] = useState<string | null>(null);
  const [choisis, setChoisis] = useState<string[]>([]);
  /** L'amoureux qui a déjà lu l'annonce de Cupidon. */
  const [annonce, setAnnonce] = useState('');
  const [attend, setAttend] = useState(false);
  const code = salon.code;
  const hote = salon.je_suis_hote;
  const nuit = p.phase === 'nuit' || p.phase === 'nuit2';
  const etape = `${p.id}/${p.tour}/${p.phase}/${p.revote}`;
  useEffect(() => { setPasse(''); setRevoir(null); setChoisis([]); setAnnonce(''); setQuestion((q) => (q === 'quitter' ? q : null)); }, [etape]);
  useEffect(() => { commencerEau(p.reglages.compte); }, [p.id]); // eslint-disable-line
  // Une vibration au début de chaque temps de la nuit, sur tous les téléphones à la fois : elle ne trahit personne.
  useEffect(() => { if (nuit && local.lire().vibrations) navigator.vibrate?.(30); }, [etape]); // eslint-disable-line

  const ms = useReste(nuit || p.phase === 'debat' || p.phase === 'vote' || p.phase === 'chasse' ? finLe : null, () => {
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
  const nomHote = salon.places.find((x) => x.hote)?.prenom ?? 'L’hôte';
  const vivants = joueurs.filter((j) => !j.sorti);
  const cartes = p.cartes.filter((c) => vivants.some((j) => j.id === c.place));
  const absent = (id: string) => !!presents && !!places.get(id)?.avec_telephone && !places.get(id)?.moi && !presents.has(id);
  const meute = (c: serveur.CarteLoup) => (c.meute ?? []).map((m) => tete(m.id));

  const agir = (f: () => Promise<unknown>) => { setQuestion(null); setAttend(true); f().then(relire).catch(direErreur).finally(() => setAttend(false)); };
  const avancer = () => agir(() => loup.avancer(salon.id, p.tour, p.phase));
  const demanderSortie = () => setQuestion('quitter');
  const partir = <Rond icone={LogOut} nom="Quitter la partie" onClick={demanderSortie} />;
  const attendre = (t: string) => <p className="sous" style={{ minHeight: 50, margin: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{t}</p>;

  const cadre = (cle: string, contenu: ReactNode) => <>
    <Etape cle={`${etape}/${cle}`}>{nuit && <span className="nuit" />}{contenu}</Etape>
    <Question ouverte={question === 'quitter'} fermer={() => setQuestion(null)} titre="Quitter la partie ?" texte={moi && !moi.sorti ? 'Les autres verront ta carte et continuent sans toi.' : 'Les autres continuent sans toi.'} action="Quitter" annuler="Rester" faire={() => { setQuestion(null); local.changer({ salon: '' }); aller('/', { remplacer: true, sens: -1 }); serveur.quitterSalon(salon.id).catch(() => {}); }} />
    <ChoisirCarte ouverte={question === 'carte'} fermer={() => setQuestion(null)} gens={cartes.map((c) => tete(c.place))} choisir={(id) => { setQuestion(null); setRevoir(id); }} />
    <FeuillePerdue />
    <Annonces salon={salon} partie={p.id} joueurs={p.joueurs} fini={p.phase === 'fin'} agir={agir} tete={tete}
      suite={p.phase === 'fin' ? 'La partie est finie.' : p.phase === 'debat' ? 'Le débat continue.' : 'La partie continue.'}
      role={(id) => { const r = p.joueurs.find((j) => j.id === id)?.role; return !r ? '' : `C’était ${r === 'loup' ? 'un loup-garou' : r === 'village' ? 'un villageois' : ROLES[r].le}.`; }} />
  </>;
  const passer = (c: serveur.CarteLoup, titre: string, droite: ReactNode, texte: string) => { const j = tete(c.place); return cadre(`passe${c.place}`, <>
    <Nav titre={titre} sansRetour={titre !== JEU} versRetour={demanderSortie} droite={droite} />
    <GrandeTete qui={j} titre={`Passe ton téléphone à ${j.prenom}`} texte={texte}><Bouton onClick={() => { setChoisis([]); setPasse(c.place); }}>C’est moi, {j.prenom}</Bouton></GrandeTete>
  </>); };
  const face = (c: serveur.CarteLoup) => <FaceRole role={c.role} avec={meute(c)} />;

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
      return cadre(`carte${c.place}`, <><Nav titre={amoi ? 'Ta carte' : tete(c.place).prenom} versRetour={demanderSortie} /><CarteSecrete titre={JEU} face={face(c)} boutons={<Bouton attend={attend} onClick={() => agir(() => loup.vu(c.place))}>C’est bon</Bouton>} /></>);
    }
    const vus = vivants.filter((j) => j.vu).length;
    return cadre('prets', <>
      <Nav titre={JEU} versRetour={demanderSortie} droite={<Rond icone={Eye} nom="Revoir ma carte" onClick={() => (cartes.length > 1 ? setQuestion('carte') : cartes[0] && setRevoir(cartes[0].place))} />} />
      <div style={{ marginTop: 18 }}><Titre sous="La nuit tombe quand tout le monde est prêt.">{vus} sur {vivants.length} ont vu leur carte</Titre></div>
      <Presence gens={vivants.map((j) => ({ ...j, fait: j.vu, absent: absent(j.id) }))} />
      {hote && <div className="pousse"><Bouton attend={attend} onClick={avancer}>Lancer sans attendre</Bouton></div>}
    </>);
  }

  /** Ce que voit un joueur sorti pendant que les autres jouent : toutes les cartes, s'il n'en tient plus aucune. */
  const tout = p.joueurs.every((j) => j.role);
  const horsJeu = (titre: string, droite: ReactNode, bas?: ReactNode) => cadre('hors', <>
    <Nav titre={titre} sansRetour droite={droite} />
    {moi && <div style={{ marginTop: 18, display: 'flex', justifyContent: 'center' }}><Avatar emoji={moi.emoji} photo={moi.photo} taille={84} /></div>}
    <h1 className="h1 plus-petit" style={{ margin: '14px 0 0' }}>Tu es hors jeu</h1>
    <p className="sous" style={{ marginBottom: 22 }}>{tout ? 'Tu vois maintenant toutes les cartes. Garde-les pour toi, et ne vote plus.' : 'Regarde la suite. Tu ne votes plus.'}</p>
    <Cartes joueurs={joueurs.filter((j) => j.id !== moi?.id)} amour={p.amour} estompe />
    <div className="pousse">{bas ?? (p.reglages.compte === 'gorgees' && <Gorgee>Pour toi, à ta sortie</Gorgee>)}</div>
  </>);

  if (nuit) {
    const titre = `Nuit ${p.tour}`;
    const temps = <Temps ms={ms} />;
    const c = cartes.find((x) => !x.fait);
    if (!c) return moi?.sorti && !cartes.length ? horsJeu(titre, partir) : cadre('dort', <>
      <Nav titre={titre} sansRetour droite={temps} />
      <div className="grande-tete"><Image icone={MoonStar} taille={150} /><h1 className="h1" style={{ marginTop: 26 }}>Le village dort</h1><p className="sous" style={{ maxWidth: 310 }}>La nuit se termine quand tout le monde a répondu.</p></div>
    </>);
    if (c.place !== moi?.id && passe !== c.place) return passer(c, titre, temps, moi?.sorti ? 'Regarde ailleurs pendant son tour.' : 'Tu as répondu. Regarde ailleurs pendant son tour.');
    return cadre(`${c.place}/${c.cible && c.role === 'voyante' ? 'vue' : annonce}`, <><Nav titre={titre} sansRetour droite={temps} />{maNuit(c)}</>);
  }

  function maNuit(c: serveur.CarteLoup) {
    const faire = (...a: [Parameters<typeof loup.agir>[2], (string | null)?, (string | null)?, boolean?]) => agir(() => loup.agir(c.place, p.tour, ...a));
    const autres = vivants.filter((j) => j.id !== c.place);
    const la = choisis.filter((id) => vivants.some((j) => j.id === id));
    const vise = la[0] ? tete(la[0]) : null;
    const bouton = (verbe: string, action: () => void) => <Bouton attend={attend} desactive={!vise} onClick={action}><span className="coupe">{vise ? `${verbe} ${vise.prenom}` : 'Choisis quelqu’un'}</span></Bouton>;

    if (p.phase === 'nuit2') {
      if (p.tour === 1 && c.amour && annonce !== c.place) return <>
        <div className="grande-tete">
          <div className="egaux">{[c.place, c.amour].map((id) => <span key={id}><Avatar emoji={tete(id).emoji} photo={tete(id).photo} taille={118} /></span>)}</div>
          <h1 className="h1 plus-petit" style={{ marginTop: 22 }}>{tete(c.amour).prenom} et toi, c’est l’amour</h1>
          <p className="sous" style={{ maxWidth: 330 }}>Si l’un de vous sort, l’autre sort aussi. Et si l’un de vous est loup, vous gagnez à deux contre tous.</p>
        </div>
        <div className="pousse"><Bouton onClick={() => { setChoisis([]); setAnnonce(c.place); }}>J’ai compris</Bouton></div>
      </>;
      if (c.role === 'sorciere') return <>
        <div className="puces" style={{ marginTop: 14 }}><Puce role="sorciere" /></div>
        <Potions key={c.victime} victime={c.victime ? tete(c.victime) : null} vie={c.vie} mort={c.mort} gens={autres.filter((j) => j.id !== c.victime)} bouton={(sauver, poison) => <Bouton attend={attend} onClick={() => faire('potions', poison, null, sauver)}>Se rendormir</Bouton>} />
      </>;
      return <>
        <div style={{ margin: 'min(56px, 6vh) 0 28px' }}><Titre sous="Un simple pari, pour que tout le monde touche son écran.">La nuit sera calme ?</Titre></div>
        <Duel choix={[{ id: 'calme', nom: 'Oui, calme', image: <Moon size={46} strokeWidth={1.5} /> }, { id: 'mort', nom: 'Non, un mort', image: <Skull size={46} strokeWidth={1.5} /> }]} choisi={choisis[0] ?? null} choisir={(id) => setChoisis([id])} />
        <div className="pousse"><Bouton attend={attend} desactive={!choisis.length} onClick={() => faire('dormir')}>{choisis.length ? 'Se rendormir' : 'Fais ton pari'}</Bouton></div>
      </>;
    }

    if (c.role === 'loup') {
      const amis = c.meute ?? [];
      const avis = amis.filter((m) => m.cible);
      const contre = avis.filter((m) => m.cible !== c.cible);
      const note = !avis.length ? (amis.length ? `${et(amis.map((m) => tete(m.id).prenom))} ${amis.length > 1 ? 'n’ont' : 'n’a'} pas encore choisi.` : '')
        : !c.cible || contre.length === 0 ? (c.cible && avis.length === amis.length ? (amis.length > 1 ? 'Vous êtes tous d’accord.' : `${tete(amis[0].id).prenom} et toi êtes d’accord.`) : avis.map((m) => `${tete(m.id).prenom} a choisi ${tete(m.cible!).prenom}.`).join(' '))
        : `${contre.map((m) => `${tete(m.id).prenom} préfère ${tete(m.cible!).prenom}.`).join(' ')} ${amis.length > 1 ? 'Le plus choisi l’emporte, ou le hasard.' : 'Sans accord, le hasard choisira entre les deux.'}`;
      const marques: Record<string, ReactNode> = {};
      for (const m of avis) marques[m.cible!] = <>{marques[m.cible!]}<Avatar emoji={tete(m.id).emoji} photo={tete(m.id).photo} taille={26} /></>;
      const cible = c.cible ? tete(c.cible) : null;
      return <Choisir role="loup" titre="Qui dévorer ?" texte={amis.length ? `Tu vois ${amis.length > 1 ? 'les choix des autres' : `le choix de ${tete(amis[0].id).prenom}`} en direct.` : 'Tu es loup, sans complice.'}
        apres={<p className="petit avis" aria-live="polite">{note}</p>}
        bouton={<Bouton attend={attend} desactive={!cible} onClick={() => faire('choisir', c.cible)}><span className="coupe">{cible ? `Dévorer ${cible.prenom}` : 'Choisis quelqu’un'}</span></Bouton>}>
        <Grille gens={autres.filter((j) => !amis.some((m) => m.id === j.id))} choisis={c.cible ? [c.cible] : []} marques={marques} choisir={(id) => faire('viser', id)} />
      </Choisir>;
    }
    if (c.role === 'voyante') {
      const vue = c.cible && c.vus.find((v) => v.id === c.cible);
      if (vue) return <><div className="puces" style={{ marginTop: 14 }}><Puce role="voyante" /></div><CarteVue qui={tete(vue.id)} role={vue.role} /><p className="sous" style={{ marginTop: 20 }}>Au village de le croire, si tu en parles.</p><div className="pousse"><Bouton attend={attend} onClick={() => faire('dormir')}>Se rendormir</Bouton></div></>;
      const marques = Object.fromEntries(c.vus.map((v) => { const I = ROLES[v.role].icone; return [v.id, <span key={v.id} className="deja" role="img" aria-label={`Déjà vu : ${ROLES[v.role].nom}`}><I size={15} strokeWidth={2.2} /></span>]; }));
      return <Choisir role="voyante" titre="Quelle carte voir ?" texte="Personne d’autre ne la verra." bouton={bouton('Voir la carte de', () => faire('choisir', la[0]))}><Grille gens={autres} choisis={la} marques={marques} choisir={(id) => setChoisis([id])} /></Choisir>;
    }
    if (c.role === 'cupidon' && p.tour === 1) {
      return <Choisir role="cupidon" titre="Qui s’aime ?" texte="Choisis deux joueurs, toi compris. Si l’un sort, l’autre sort aussi."
        bouton={<Bouton attend={attend} desactive={la.length < 2} onClick={() => faire('choisir', la[0], la[1])}><span className="coupe">{la.length < 2 ? 'Choisis deux joueurs' : `Lier ${et(la.map((id) => tete(id).prenom))}`}</span></Bouton>}>
        <Grille gens={vivants} choisis={la} choisir={(id) => setChoisis(la.includes(id) ? la.filter((x) => x !== id) : [...la, id].slice(-2))} />
      </Choisir>;
    }
    return <Choisir role={c.role} titre="Qui est un loup ?" texte="À ton avis. Tout le monde répond, donc rien ne trahit les rôles." bouton={bouton('Je soupçonne', () => faire('choisir', la[0]))}><Grille gens={autres} choisis={la} choisir={(id) => setChoisis([id])} /></Choisir>;
  }

  const jour = p.jour || p.phase === 'debat' ? `Jour ${p.tour}` : 'Vote';
  if (p.phase === 'matin' || p.phase === 'tir' || p.phase === 'sortie' || p.phase === 'chasse') {
    const chasseur = joueurs.find((j) => j.role === 'chasseur');
    const s = { phase: p.phase, jour: p.jour, sortis: p.sortis.map(connu), tireur: p.tireur ? connu(p.tireur) : null, chasseur, gagnant: p.gagnant, loups: p.loups, amour: p.amour };
    if (p.phase === 'chasse' && p.tireur) {
      const c = p.cartes.find((x) => x.place === p.tireur);
      const temps = <Temps ms={ms} />;
      const cible = vivants.find((j) => j.id === choisis[0]);
      if (c && c.place !== moi?.id && passe !== c.place) return passer(c, jour, temps, 'Le chasseur a droit à un dernier tir.');
      if (c) return cadre('tir', <><Nav titre={jour} sansRetour droite={temps} />
        <Choisir role="chasseur" titre="Dernier tir" texte="Tu sors, mais tu emportes quelqu’un avec toi." bouton={<Bouton attend={attend} desactive={!cible} onClick={() => agir(() => loup.agir(c.place, p.tour, 'tirer', cible!.id))}><span className="coupe">{cible ? `Tirer sur ${cible.prenom}` : 'Choisis quelqu’un'}</span></Bouton>}>
          <Grille gens={vivants} choisis={cible ? [cible.id] : []} choisir={(id) => setChoisis([id])} />
        </Choisir></>);
      return cadre('', <><Nav titre={jour} sansRetour droite={partir} /><Sortie s={s} compte={p.reglages.compte} moi={moi?.id}><Bloc><div className="ligne" style={{ minHeight: 60 }}><Crosshair size={22} strokeWidth={1.8} /><span className="fl">{tete(p.tireur).prenom} choisit sa cible…</span><Temps ms={ms} /></div></Bloc></Sortie></>);
    }
    const suite = p.gagnant ? `${nomHote} affiche le résultat.` : p.tireur ? `${tete(p.tireur).prenom} va choisir sa cible.` : p.jour ? `${nomHote} lance le débat.` : `${nomHote} lance la nuit.`;
    return cadre('', <><Nav titre={jour} sansRetour droite={partir} /><Sortie s={s} compte={p.reglages.compte} moi={moi?.id}>
      {hote ? <Bouton attend={attend} onClick={avancer}>{p.tireur && !p.gagnant ? 'Au chasseur de tirer' : suiteSortie(p)}</Bouton> : attendre(suite)}
    </Sortie></>);
  }

  if (p.phase === 'debat') {
    const m = `${Math.floor(Math.ceil(ms / 1000) / 60)}:${String(Math.ceil(ms / 1000) % 60).padStart(2, '0')}`;
    const boutons = (cartes.length > 0 || hote) && <>
      <div style={{ display: 'flex', gap: 12 }}>
        {cartes.length > 1 || (cartes.length === 1 && moi?.sorti) ? <Bouton genre="sec" icone={Eye} onClick={() => setQuestion('carte')}>Une carte</Bouton> : cartes.length === 1 && <RevoirMaCarte jeu={JEU} face={face(cartes[0])} />}
        {hote && <Bouton genre="sec" icone={Plus} onClick={() => agir(() => loup.minute(salon.id))}>1 min</Bouton>}
      </div>
      {hote && <Bouton attend={attend} onClick={avancer}>Passer au vote</Bouton>}
    </>;
    if (moi?.sorti) return horsJeu(`${jour}, ${m}`, partir, boutons || undefined);
    return cadre('', <>
      <Nav titre={jour} sansRetour droite={partir} />
      <Chrono ms={ms} total={p.reglages.minutes * 60e3} />
      <p className="sous" style={{ marginTop: 28 }}>{ms ? `${pluriel(vivants.length, 'joueur')}, dont ${pluriel(p.loups, 'loup')}. Qui ment ?` : hote ? 'C’est l’heure. Passez au vote.' : `C’est l’heure. ${nomHote} lance le vote.`}</p>
      <div className="pousse">{boutons}</div>
    </>);
  }

  if (p.phase === 'vote') {
    const temps = <Temps ms={ms} />;
    const c = cartes.find((x) => !tete(x.place).a_vote);
    if (c) {
      const amoi = c.place === moi?.id;
      if (!amoi && passe !== c.place) return passer(c, 'Vote', temps, moi?.sorti ? 'C’est son tour de voter.' : 'Tu as voté, c’est son tour.');
      const gens = vivants.filter((x) => x.id !== c.place && (!p.revote || p.egaux?.includes(x.id)));
      const cible = gens.find((x) => x.id === choisis[0]);
      const bouton = <Bouton attend={attend} desactive={!cible} onClick={() => { agir(() => loup.agir(c.place, p.tour, 'voter', cible!.id)); setChoisis([]); }}><span className="coupe">{cible ? `Voter contre ${cible.prenom}` : 'Choisis quelqu’un'}</span></Bouton>;
      return cadre(`vote${c.place}`, <>
        <Nav titre={amoi ? 'Vote' : tete(c.place).prenom} sansRetour droite={temps} />
        <Choisir titre={p.revote ? 'Égalité' : 'Qui sort ?'} texte={p.revote ? `On revote entre ${et((p.egaux ?? []).map((id) => tete(id).prenom))}. Encore égalité ? Personne ne sort.` : 'Personne ne voit ton vote avant la fin.'} bouton={bouton}>
          {gens.length === 2 ? <Duel choix={gens.map((g) => ({ id: g.id, nom: g.prenom, image: <Avatar emoji={g.emoji} photo={g.photo} taille={96} /> }))} choisi={cible?.id ?? null} choisir={(id) => setChoisis([id])} />
            : <Grille gens={gens} choisis={cible ? [cible.id] : []} choisir={(id) => setChoisis([id])} />}
        </Choisir>
      </>);
    }
    const faits = vivants.filter((j) => j.a_vote).length;
    return cadre('attente', <>
      <Nav titre="Vote" sansRetour droite={temps} />
      <div style={{ marginTop: 18 }}><Titre sous="Le vote se ferme tout seul à la fin du temps.">{pluriel(faits, 'vote')} sur {vivants.length}</Titre></div>
      <Presence gens={vivants.map((j) => ({ ...j, fait: j.a_vote, absent: absent(j.id) }))} />
      {hote && <div className="pousse"><Bouton attend={attend} onClick={avancer}>Fermer le vote</Bouton></div>}
    </>);
  }

  if (p.phase === 'resultat') {
    const lignes = [...new Set((p.voix ?? []).map((v) => v.pour))].map((id) => ({ id, qui: (p.voix ?? []).filter((v) => v.pour === id).map((v) => tete(v.de)) })).sort((a, b) => b.qui.length - a.qui.length);
    const egaux = et((p.egaux ?? []).map((id) => tete(id).prenom));
    const encore = !p.elu && !!p.egaux && !p.revote;
    const [titre, texte] = p.elu ? [`Le village a choisi ${tete(p.elu).prenom}`, 'Maintenant, tout le monde voit les votes.']
      : encore ? ['Égalité', `On revote entre ${egaux}.`] : p.egaux ? ['Encore égalité', 'Personne ne sort. La nuit va tomber.'] : lignes.length ? ['Personne ne sort', 'La nuit va tomber.'] : ['Personne n’a voté', 'Personne ne sort. La nuit va tomber.'];
    return cadre('', <>
      <Nav titre="Vote" sansRetour droite={partir} />
      <div style={{ margin: '22px 0 24px' }}><Titre sous={texte}>{titre}</Titre></div>
      {lignes.length > 0 && <Bloc>{lignes.map(({ id, qui }) => (
        <div key={id} className="ligne voix-pour"><Avatar emoji={tete(id).emoji} photo={tete(id).photo} taille={44} /><span className="fl"><b>{tete(id).prenom}</b><small>{qui.length} voix</small></span>
          <span className="votants" data-serre={qui.length > 4 || undefined} role="img" aria-label={`Votes de ${et(qui.map((q) => q.prenom))}`}>{qui.map((q) => <Avatar key={q.id} emoji={q.emoji} photo={q.photo} taille={32} />)}</span></div>
      ))}</Bloc>}
      <div className="pousse colle">{hote ? <Bouton attend={attend} onClick={avancer}>{p.elu ? 'Voir sa carte' : encore ? 'Revoter' : 'La nuit tombe'}</Bouton> : attendre(p.elu ? `${nomHote} montre sa carte.` : encore ? `${nomHote} relance le vote.` : `${nomHote} lance la nuit.`)}</div>
    </>);
  }

  if (p.phase === 'fin' && p.gagnant) {
    const vers = (...suite: string[]) => { aller(`/salon/${code}`, { remplacer: true, sens: -1 }); suite.forEach((s) => aller(s)); pauseEau(p.reglages.compte); };
    const groupe = () => { local.changer({ joueurs: p.joueurs.map(({ prenom, emoji }) => ({ prenom, emoji })) }); vers('/groupe/nouveau'); };
    return cadre('', <Resultat><Fin gagnant={p.gagnant} amour={p.amour} compte={p.reglages.compte} joueurs={p.joueurs.map((j) => ({ ...connu(j.id), score: j.score }))} profil={moi && !moi.parti ? (aGagne(connu(moi.id), p.gagnant, p.amour) ? 20 : 5) : undefined}>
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
