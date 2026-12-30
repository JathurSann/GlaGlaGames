import { Eye, LogOut, Plus } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FeuillePerdue, Perdu, SalonQuitte } from '../../ecrans/salon';
import { aller, chemin } from '../../lib/chemin';
import { actualiserProfil } from '../../lib/compte';
import { local } from '../../lib/local';
import { pluriel } from '../../lib/regles';
import { photoMasqueePourMoi, relire, salonEnCours } from '../../lib/salon';
import { sentir } from '../../lib/sensations';
import * as serveur from '../../lib/serveur';
import { Bouton, Nav, Rond, Titre } from '../../ui/base';
import { direErreur } from '../../ui/erreurs';
import { commencerEau, pauseEau } from './eau';
import { Bandeau, Bandeaux, CarteSecrete, ChoisirCarte, Chrono, Deviner, Egalite, Etape, Fin, Gorgee, GrandeTete, ListeVote, Options, Presence, Question, QuiCommence, RevoirMaCarte, Sortie, Temps, texteSortie, useEcranAllume, useReste } from './pieces';
import { aGagne } from './regles';

const { undercover } = serveur;
const vide = <span className="tourne" style={{ position: 'static', margin: '34vh auto 0', width: 30, height: 30 }} />;

/** Dès que l'hôte distribue les mots, tous les téléphones du salon ouvrent la partie. */
export function useSuivrePartie(code: string | null) {
  const { salon } = salonEnCours.utiliser();
  const { chemin: ici } = chemin.utiliser();
  const lancee = code !== null && salon?.code === code && salon.statut === 'en_cours' && !!salon.partie;
  useEffect(() => { if (lancee && ici !== `/salon/${code}/partie`) aller(`/salon/${code}/partie`, { remplacer: true }); }, [lancee, ici, code]);
}

export function OptionsSalon({ code }: { code: string }) {
  const { salon, etat } = salonEnCours.utiliser();
  const [attend, setAttend] = useState(false);
  const permis = !salon || (salon.je_suis_hote && salon.places.length >= 3);
  useEffect(() => { if (etat === 'parti' || !permis) aller(`/salon/${code}`, { remplacer: true, sens: -1 }); }, [permis, etat, code]);
  if (!salon || !permis) return <div className="corps"><Nav titre="Undercover" versRetour={`/salon/${code}`} />{vide}</div>;
  return <Options key={salon.places.length} n={salon.places.length} versRetour={`/salon/${code}`} attend={attend} lancer={(r) => {
    setAttend(true);
    undercover.lancer(salon.id, r).then(relire).catch(direErreur).finally(() => setAttend(false));
  }} />;
}

export function PartieSalon({ code }: { code: string }) {
  const { salon, etat } = salonEnCours.utiliser();
  const absente = !!salon && !salon.partie && etat !== 'parti';
  useEffect(() => { if (absente && chemin.lire().chemin === `/salon/${code}/partie`) aller(`/salon/${code}`, { remplacer: true, sens: -1 }); }, [absente, code]);
  if (etat === 'parti') return <SalonQuitte />;
  if (!salon?.partie) return <div className="corps">{etat === 'perdu' ? <Perdu /> : vide}</div>;
  return <EnJeu salon={salon} p={salon.partie} />;
}

function EnJeu({ salon, p }: { salon: serveur.Salon; p: serveur.PartieSalon }) {
  useEcranAllume();
  const { presents, finLe } = salonEnCours.utiliser();
  local.utiliser();
  const [question, setQuestion] = useState<'changer' | 'demander' | 'quitter' | 'carte' | null>(null);
  /** La place à qui le téléphone vient d'être passé, pour cette étape. */
  const [passe, setPasse] = useState('');
  const [revoir, setRevoir] = useState<string | null>(null);
  const [choisi, setChoisi] = useState<string | null>(null);
  const [attend, setAttend] = useState(false);
  const code = salon.code;
  const hote = salon.je_suis_hote;
  const etape = `${p.id}/${p.donne}/${p.tour}/${p.phase}`;
  useEffect(() => { setPasse(''); setRevoir(null); setChoisi(null); setQuestion(null); }, [etape]);
  useEffect(() => { commencerEau(p.reglages.compte); }, [p.id]); // eslint-disable-line

  const ms = useReste(p.phase === 'debat' || p.phase === 'vote' || p.phase === 'devine' ? finLe : null, () => {
    if (p.phase === 'debat') sentir('temps');
    else signaler();
  });
  // Tous les téléphones signalent la fin du temps, un peu décalés : le premier suffit, le serveur vérifie.
  const essais = useRef<ReturnType<typeof setTimeout>>(undefined);
  const signaler = () => { essais.current = setTimeout(() => { undercover.temps(salon.id).then(relire).catch(() => {}); essais.current = setTimeout(signaler, 4000); }, 250 + Math.random() * 700); };
  useEffect(() => () => clearTimeout(essais.current), [etape]);

  const places = new Map(salon.places.map((x) => [x.id, x]));
  const tete = (id: string) => { const j = p.joueurs.find((x) => x.id === id)!; const l = places.get(id); return { ...j, photo: l && !photoMasqueePourMoi(l) ? l.photo : null }; };
  const maPlace = salon.places.find((x) => x.moi);
  const moi = maPlace && p.joueurs.some((x) => x.id === maPlace.id) ? tete(maPlace.id) : null;
  const maCarte = p.cartes.find((c) => c.place === moi?.id);
  const nomHote = salon.places.find((x) => x.hote)?.prenom ?? 'L’hôte';
  const vivants = p.joueurs.filter((j) => !j.sorti);
  const cartes = p.cartes.filter((c) => vivants.some((j) => j.id === c.place));
  const absent = (id: string) => !!presents && !!places.get(id)?.avec_telephone && !places.get(id)?.moi && !presents.has(id);

  const agir = (f: () => Promise<unknown>) => { setQuestion(null); setAttend(true); f().then(relire).catch(direErreur).finally(() => setAttend(false)); };
  const avancer = (vers: Parameters<typeof undercover.avancer>[1]) => agir(() => undercover.avancer(salon.id, vers));
  const demanderSortie = () => setQuestion('quitter');
  const partir = <Rond icone={LogOut} nom="Quitter la partie" onClick={demanderSortie} />;
  const attendre = (t: string) => <p className="sous" style={{ minHeight: 50, margin: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{t}</p>;
  const lui = hote ? null : nomHote;

  const cadre = (cle: string, contenu: ReactNode) => (
    <>
      <Etape cle={`${etape}/${cle}`}>{contenu}</Etape>
      <Question ouverte={question === 'quitter'} fermer={() => setQuestion(null)} titre="Quitter la partie ?" texte="Les autres continuent sans toi." action="Quitter" annuler="Rester" faire={() => { setQuestion(null); local.changer({ salon: '' }); aller('/', { remplacer: true, sens: -1 }); serveur.quitterSalon(salon.id).catch(() => {}); }} />
      <Question ouverte={question === 'changer'} fermer={() => setQuestion(null)} titre="Changer les mots ?" texte="Si quelqu’un connaît déjà ces mots, tout le monde reçoit une nouvelle carte." action="Changer les mots" faire={() => agir(() => undercover.changer(salon.id, p.donne))} />
      <Question ouverte={question === 'demander'} fermer={() => setQuestion(null)} titre={`Demander à ${nomHote} ?`} texte="Seul l’hôte peut changer les mots. Ton prénom s’affichera sur son écran." action="Envoyer la demande" faire={() => maCarte && agir(() => undercover.demander(maCarte.place))} />
      <ChoisirCarte ouverte={question === 'carte'} fermer={() => setQuestion(null)} gens={cartes.map((c) => tete(c.place))} choisir={(id) => { setQuestion(null); setRevoir(id); }} />
      <FeuillePerdue />
      <Annonces salon={salon} p={p} agir={agir} tete={tete} />
    </>
  );
  const boutonChanger = (c: serveur.CarteSalon) => hote ? <Bouton genre="sec serre" onClick={() => setQuestion('changer')}>Changer les mots</Bouton>
    : c.demande ? <Bouton genre="sec serre" desactive>Demande envoyée</Bouton> : <Bouton genre="sec serre" onClick={() => setQuestion('demander')}>Changer les mots</Bouton>;

  // Une carte rouverte : seule la personne qui la demande doit regarder.
  if (revoir && (p.phase === 'cartes' || p.phase === 'debat')) {
    const c = p.cartes.find((x) => x.place === revoir);
    if (c) return cadre(`revoir${revoir}`, <><Nav titre={revoir === moi?.id ? 'Ta carte' : tete(revoir).prenom} versRetour={() => setRevoir(null)} /><CarteSecrete mot={c.mot} boutons={<>{p.phase === 'cartes' && boutonChanger(c)}<Bouton onClick={() => setRevoir(null)}>{p.phase === 'cartes' ? 'C’est bon' : 'Revenir au débat'}</Bouton></>} /></>);
  }
  const ouvrirCarte = () => (cartes.length > 1 ? setQuestion('carte') : cartes[0] && setRevoir(cartes[0].place));

  if (p.phase === 'cartes') {
    const c = cartes.find((x) => !tete(x.place).vu);
    if (c) {
      const j = tete(c.place);
      const amoi = c.place === moi?.id;
      if (!amoi && passe !== c.place) return cadre(`passe${c.place}`, <><Nav titre="Undercover" versRetour={demanderSortie} /><GrandeTete qui={j} titre={`Passe ton téléphone à ${j.prenom}`} texte="Regarde ailleurs pendant ce temps."><Bouton onClick={() => setPasse(c.place)}>C’est moi, {j.prenom}</Bouton></GrandeTete></>);
      return cadre(`carte${c.place}`, <><Nav titre={amoi ? 'Ta carte' : j.prenom} versRetour={demanderSortie} /><CarteSecrete mot={c.mot} neuf={p.donne > 1} boutons={<>{boutonChanger(c)}<Bouton attend={attend} onClick={() => agir(() => undercover.vu(c.place))}>C’est bon</Bouton></>} /></>);
    }
    const vus = vivants.filter((j) => j.vu).length;
    return cadre('prets', <>
      <Nav titre="Undercover" versRetour={demanderSortie} droite={<Rond icone={Eye} nom="Revoir ma carte" onClick={ouvrirCarte} />} />
      <div style={{ marginTop: 18 }}><Titre sous="Le débat part quand tout le monde est prêt.">{vus} sur {vivants.length} ont vu leur carte</Titre></div>
      <Presence gens={vivants.map((j) => ({ ...tete(j.id), fait: j.vu, absent: absent(j.id) }))} />
      {hote && <div className="pousse"><Bouton attend={attend} onClick={() => avancer('commence')}>Lancer sans attendre</Bouton></div>}
    </>);
  }

  if (p.phase === 'commence') {
    return cadre('', <><Nav titre="Undercover" versRetour={demanderSortie} /><QuiCommence gens={p.joueurs.map((j) => tete(j.id))} qui={Math.max(0, p.joueurs.findIndex((j) => j.id === p.commence))}>{hote ? <Bouton attend={attend} onClick={() => avancer('debat')}>Lancer le débat</Bouton> : attendre(`${lui} lance le débat.`)}</QuiCommence></>);
  }

  if (p.phase === 'debat') {
    const hors = moi?.sorti;
    const total = p.reglages.minutes * 60e3;
    return cadre('', <>
      <Nav titre="Débat" sansRetour droite={partir} />
      <Chrono ms={ms} total={total} petit={hors} />
      {hors && moi ? <>
        <div style={{ textAlign: 'center', marginTop: 28 }}><Titre sous="Regarde la suite et garde ton mot pour toi. Tu ne votes plus.">Tu es hors jeu</Titre></div>
      </> : <p className="sous" style={{ marginTop: 28 }}>{ms ? 'Posez-vous des questions, sans dire votre mot.' : hote ? 'C’est l’heure. Passez au vote.' : `C’est l’heure. ${lui} lance le vote.`}</p>}
      <div className="pousse">
        {hors && !hote && p.reglages.compte === 'gorgees' && <Gorgee>Pour toi, à ta sortie</Gorgee>}
        {(cartes.length > 0 || hote) && <div style={{ display: 'flex', gap: 12 }}>
          {cartes.length > 1 || (cartes.length === 1 && hors) ? <Bouton genre="sec" icone={Eye} onClick={() => setQuestion('carte')}>Une carte</Bouton> : cartes.length === 1 && <RevoirMaCarte mot={cartes[0].mot} />}
          {hote && <Bouton genre="sec" icone={Plus} onClick={() => agir(() => undercover.minute(salon.id))}>1 min</Bouton>}
        </div>}
        {hote && <Bouton attend={attend} onClick={() => avancer('vote')}>Passer au vote</Bouton>}
      </div>
    </>);
  }

  if (p.phase === 'vote') {
    const c = cartes.find((x) => !tete(x.place).a_vote);
    if (c) {
      const j = tete(c.place);
      const amoi = c.place === moi?.id;
      const cible = vivants.find((x) => x.id === choisi && x.id !== c.place);
      if (!amoi && passe !== c.place) return cadre(`passe${c.place}`, <><Nav titre="Vote" sansRetour droite={<Temps ms={ms} />} /><GrandeTete qui={j} titre={`Passe ton téléphone à ${j.prenom}`} texte={moi?.sorti ? 'C’est son tour de voter.' : 'Tu as voté, c’est son tour.'}><Bouton onClick={() => { setChoisi(null); setPasse(c.place); }}>C’est moi, {j.prenom}</Bouton></GrandeTete></>);
      return cadre(`vote${c.place}`, <>
        <Nav titre={amoi ? 'Vote' : j.prenom} sansRetour droite={<Temps ms={ms} />} />
        <div style={{ marginBottom: 22 }}><Titre sous="Ton vote reste secret.">Qui ment ?</Titre></div>
        <ListeVote gens={vivants.filter((x) => x.id !== c.place).map((x) => tete(x.id))} choisi={cible?.id ?? null} choisir={setChoisi} />
        <div className="pousse colle"><Bouton attend={attend} desactive={!cible} onClick={() => { agir(() => undercover.voter(c.place, cible!.id)); setChoisi(null); }}>{cible ? `Voter contre ${cible.prenom}` : 'Choisis quelqu’un'}</Bouton></div>
      </>);
    }
    const faits = vivants.filter((j) => j.a_vote).length;
    return cadre('attente', <>
      <Nav titre="Vote" sansRetour droite={<Temps ms={ms} />} />
      <div style={{ marginTop: 18 }}><Titre sous="Le vote se ferme tout seul à la fin du temps.">{pluriel(faits, 'vote')} sur {vivants.length}</Titre></div>
      <Presence gens={vivants.map((j) => ({ ...tete(j.id), fait: j.a_vote, absent: absent(j.id) }))} />
      {hote && <div className="pousse"><Bouton attend={attend} onClick={() => avancer('depouiller')}>Fermer le vote</Bouton></div>}
    </>);
  }

  const sortant = p.sorti && p.joueurs.some((j) => j.id === p.sorti) ? tete(p.sorti) : null;
  if (p.phase === 'devine' && sortant) {
    const aMoi = p.cartes.some((c) => c.place === sortant.id);
    if (aMoi && sortant.id !== moi?.id && passe !== sortant.id) return cadre('passe', <><Nav titre="Vote" sansRetour droite={<Temps ms={ms} />} /><Sortie qui={sortant} role="white" texte="Dernière chance : trouver le mot des civils."><Bouton onClick={() => setPasse(sortant.id)}>Passer le téléphone à {sortant.prenom}</Bouton></Sortie></>);
    if (aMoi) return cadre('devine', <><Nav titre="Mr. White" sansRetour droite={<Temps ms={ms} />} /><Deviner attend={attend} valider={(mot) => agir(() => undercover.deviner(sortant.id, mot))} /></>);
    return cadre('', <><Nav titre="Vote" sansRetour droite={<Temps ms={ms} />} /><Sortie qui={sortant} role="white" texte={`Dernière chance : ${sortant.prenom} cherche le mot des civils.`}>{hote ? <Bouton genre="sec" attend={attend} onClick={() => avancer('passer')}>Passer sa réponse</Bouton> : attendre('Sa réponse arrive…')}</Sortie></>);
  }
  if (p.phase === 'sortie') {
    const suite = hote ? <Bouton attend={attend} onClick={() => avancer(p.gagnant ? 'fin' : 'debat')}>{p.gagnant ? 'Voir le résultat' : 'Reprendre le débat'}</Bouton>
      : attendre(p.gagnant ? `${lui} affiche le résultat.` : `${lui} relance le débat.`);
    if (!sortant?.role) return cadre('', <><Nav titre="Vote" sansRetour droite={partir} /><Egalite egaux={(p.egaux ?? []).filter((id) => p.joueurs.some((j) => j.id === id)).map(tete)}>{suite}</Egalite></>);
    return cadre('', <><Nav titre="Vote" sansRetour droite={partir} /><Sortie qui={sortant} role={sortant.role} texte={texteSortie(sortant.role, p.essai, p.infiltres ?? 0, p.gagnant)}>
      {p.reglages.compte === 'gorgees' && !sortant.parti && <Gorgee>Pour {sortant.id === moi?.id ? 'toi' : sortant.prenom}, tout de suite</Gorgee>}{suite}
    </Sortie></>);
  }
  if (p.phase === 'fin' && p.gagnant && p.mots) {
    const vers = (...suite: string[]) => { aller(`/salon/${code}`, { remplacer: true, sens: -1 }); suite.forEach((s) => aller(s)); pauseEau(p.reglages.compte); };
    const groupe = () => { local.changer({ joueurs: p.joueurs.map(({ prenom, emoji }) => ({ prenom, emoji })) }); vers('/groupe/nouveau'); };
    return cadre('', <Resultat gagnant={p.gagnant}><Fin gagnant={p.gagnant} mots={p.mots} compte={p.reglages.compte} profil={moi?.role && !moi.parti ? (aGagne(moi.role, p.gagnant) ? 20 : 5) : undefined} joueurs={p.joueurs.map((j) => ({ ...tete(j.id), role: j.role! }))}>
      {hote ? <>
        <Bouton onClick={() => vers(`/salon/${code}/undercover`)}>Rejouer</Bouton>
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
function Resultat({ children }: { gagnant: string; children: ReactNode }) {
  useEffect(() => { void actualiserProfil().catch(() => {}); }, []);
  return children;
}

type Annonce = { cle: string; genre: 'depart' | 'hote'; id: string };
const ROLE = { civil: 'un civil', under: 'l’undercover', white: 'Mr. White' };
/** Ce qui arrive pendant la partie : une demande, un départ, un réseau perdu, un nouvel hôte. */
function Annonces({ salon, p, agir, tete }: { salon: serveur.Salon; p: serveur.PartieSalon; agir: (f: () => Promise<unknown>) => void; tete: (id: string) => serveur.JoueurSalon & { photo: string | null } }) {
  const { presents, etat } = salonEnCours.utiliser();
  const [file, setFile] = useState<Annonce[]>([]);
  const [ignores, setIgnores] = useState<string[]>([]);
  const [lents, setLents] = useState<string[]>([]);
  const hote = salon.je_suis_hote;
  const avant = useRef<{ id: string; partis: string[]; hote: boolean } | null>(null);
  useEffect(() => {
    const partis = p.joueurs.filter((j) => j.parti).map((j) => j.id);
    const a = avant.current;
    avant.current = { id: p.id, partis, hote };
    if (!a || a.id !== p.id) return;
    const neufs = partis.filter((id) => !a.partis.includes(id));
    if (neufs.length) sentir('depart');
    const devenu = hote && !a.hote;
    setFile((f) => [...f, ...(devenu ? [{ cle: `hote${neufs[0] ?? ''}`, genre: 'hote' as const, id: neufs[0] ?? '' }] : []), ...neufs.slice(devenu ? 1 : 0).map((id) => ({ cle: `depart${id}`, genre: 'depart' as const, id }))]);
  }, [p, hote]);

  // Une coupure de quelques secondes ne mérite pas d'alerte.
  const coupes = hote && etat === 'ok' && presents && p.phase !== 'fin' ? salon.places.filter((x) => x.avec_telephone && !x.moi && !presents.has(x.id) && p.joueurs.some((j) => j.id === x.id && !j.sorti)).map((x) => x.id).join() : '';
  useEffect(() => {
    setLents([]);
    setIgnores((i) => i.filter((id) => coupes.includes(id)));
    if (!coupes) return;
    const t = setTimeout(() => setLents(coupes.split(',')), 10_000);
    return () => clearTimeout(t);
  }, [coupes]);

  const fini = p.phase === 'fin';
  const suite = fini ? 'La partie est finie.' : p.phase === 'debat' ? 'Le débat continue.' : 'La partie continue.';
  const roleDe = (id: string) => { const r = p.joueurs.find((j) => j.id === id)?.role; return r ? `C’était ${ROLE[r]}.` : ''; };
  const lire = () => setFile((f) => f.slice(1));
  const ok = <Bouton genre="sec" onClick={lire}>D’accord</Bouton>;
  const demandes = hote && p.phase === 'cartes' ? p.joueurs.filter((j) => j.demande) : [];
  const coupe = lents.find((id) => !ignores.includes(id));
  const un = file[0];
  return (
    <Bandeaux>
      {un?.genre === 'hote' ? <Bandeau key={un.cle} cle={un.cle} qui={un.id ? tete(un.id) : salon.places.find((x) => x.moi)!} titre="C’est toi l’hôte maintenant" texte={un.id ? `${tete(un.id).prenom} a quitté la partie. ${roleDe(un.id)}` : 'Tu fais avancer la partie.'}>{ok}</Bandeau>
        : un ? <Bandeau key={un.cle} cle={un.cle} qui={tete(un.id)} titre={`${tete(un.id).prenom} a quitté la partie`} texte={`${roleDe(un.id)} ${suite}`}>{ok}</Bandeau>
        : demandes.length ? (
          <Bandeau key="demande" cle="demande" qui={tete(demandes[0].id)} titre={demandes.length > 1 ? `${demandes.length} joueurs veulent changer les mots` : `${demandes[0].prenom} veut changer les mots`} texte="Tout le monde aura une nouvelle carte.">
            <Bouton genre="sec" onClick={() => agir(() => serveur.undercover.garder(salon.id))}>Garder</Bouton><Bouton onClick={() => agir(() => serveur.undercover.changer(salon.id, p.donne))}>Changer</Bouton>
          </Bandeau>)
        : coupe && tete(coupe) ? (
          <Bandeau key={`reseau${coupe}`} cle={`reseau${coupe}`} qui={tete(coupe)} titre={`${tete(coupe).prenom} n’a plus de réseau`} texte="Sa place est gardée.">
            <Bouton genre="sec" onClick={() => setIgnores((i) => [...i, coupe])}>Attendre</Bouton><Bouton onClick={() => agir(() => serveur.retirerPlace(coupe))}>Continuer sans</Bouton>
          </Bandeau>)
        : !hote && salon.hote_absent && !fini && !ignores.includes('hote') ? (
          <Bandeau key="absent" cle="absent" qui={salon.places.find((x) => x.hote) ?? salon.places[0]} titre="L’hôte ne répond plus" texte="Quelqu’un peut prendre sa place.">
            <Bouton genre="sec" onClick={() => setIgnores((i) => [...i, 'hote'])}>Attendre</Bouton><Bouton onClick={() => agir(() => serveur.reprendreHote(salon.id))}>Devenir l’hôte</Bouton>
          </Bandeau>)
        : null}
    </Bandeaux>
  );
}
