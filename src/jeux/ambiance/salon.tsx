import { useEffect, useRef, useState } from 'react';
import { FeuillePerdue, Perdu, SalonQuitte } from '../../ecrans/salon';
import { aller, chemin } from '../../lib/chemin';
import { actualiserProfil } from '../../lib/compte';
import { local } from '../../lib/local';
import { jeuEnCours, photoMasqueePourMoi, relire, salonEnCours } from '../../lib/salon';
import { sentir } from '../../lib/sensations';
import * as serveur from '../../lib/serveur';
import { Bouton, Nav } from '../../ui/base';
import { Feuille } from '../../ui/calques';
import { direErreur } from '../../ui/erreurs';
import { Annonces } from '../annonces';
import { commencerEau, pauseEau } from '../undercover/eau';
import { Bandeau, Etape, GrandeTete, Question, useEcranAllume, useReste } from '../undercover/pieces';
import { ActionVerite, Attend, Attente, Fin, Haut, Options, Repondre, ResultatJamais, ResultatPreferes } from './pieces';
import { gagnants, MIN, NOMS, type CleJeu, type Coup } from './regles';

const { ambiance } = serveur;
const vide = <span className="tourne" style={{ position: 'static', margin: '34vh auto 0', width: 30, height: 30 }} />;

export function OptionsSalon({ code, jeu }: { code: string; jeu: CleJeu }) {
  const { salon, etat } = salonEnCours.utiliser();
  const [attend, setAttend] = useState(false);
  const permis = !salon || (salon.je_suis_hote && salon.places.length >= MIN);
  useEffect(() => { if (etat === 'parti' || !permis) aller(`/salon/${code}`, { remplacer: true, sens: -1 }); }, [permis, etat, code]);
  if (!salon || !permis) return <div className="corps"><Nav titre={NOMS[jeu]} versRetour={`/salon/${code}`} />{vide}</div>;
  return <Options jeu={jeu} n={salon.places.length} versRetour={`/salon/${code}`} attend={attend} lancer={(r) => {
    setAttend(true);
    ambiance.lancer(salon.id, jeu, r).then(relire).catch(direErreur).finally(() => setAttend(false));
  }} />;
}

export function PartieSalon({ code, jeu }: { code: string; jeu: CleJeu }) {
  const { salon, etat } = salonEnCours.utiliser();
  const absente = !!salon && !jeuEnCours(salon) && etat !== 'parti';
  useEffect(() => { if (absente && chemin.lire().chemin === `/salon/${code}/${jeu}/partie`) aller(`/salon/${code}`, { remplacer: true, sens: -1 }); }, [absente, code, jeu]);
  if (etat === 'parti') return <SalonQuitte />;
  if (!salon?.ambiance) return <div className="corps">{etat === 'perdu' ? <Perdu /> : vide}</div>;
  return <EnJeu salon={salon} p={salon.ambiance} />;
}

const PATIENCE = 45_000;
function EnJeu({ salon, p }: { salon: serveur.Salon; p: serveur.AmbianceSalon }) {
  useEcranAllume();
  const { finLe, presents } = salonEnCours.utiliser();
  local.utiliser();
  const [arret, setArret] = useState(false);
  const [attend, setAttend] = useState(false);
  /** Le joueur sans téléphone qui a pris celui-ci en main. */
  const [prete, setPrete] = useState('');
  /** « Attendre » laisse encore 45 secondes au même joueur. */
  const [sursis, setSursis] = useState({ coup: 0, le: 0 });
  const code = salon.code;
  const hote = salon.je_suis_hote;
  const fini = p.phase === 'fin';
  useEffect(() => { commencerEau(p.reglages.compte); }, [p.id]); // eslint-disable-line
  useEffect(() => { if (fini) { setArret(false); void actualiserProfil().catch(() => {}); } }, [fini]);
  useEffect(() => { if (p.phase === 'resultat') sentir('succes'); else if (p.phase === 'question') sentir('arrivee'); }, [p.coup]); // eslint-disable-line

  const places = new Map(salon.places.map((x) => [x.id, x]));
  const tete = (id: string) => { const j = p.joueurs.find((x) => x.id === id)!; const l = places.get(id); return { prenom: j.prenom, emoji: j.emoji, photo: l && !photoMasqueePourMoi(l) ? l.photo : null }; };
  const maPlace = salon.places.find((x) => x.moi);
  const moi = p.joueurs.find((j) => j.id === maPlace?.id);
  const tiens = (id: string | null) => p.joueurs.some((j) => j.id === id && j.ici);

  const agir = (f: () => Promise<unknown>) => { if (attend) return; setArret(false); setAttend(true); f().then(relire).catch(direErreur).finally(() => setAttend(false)); };
  const partir = () => { setArret(false); local.changer({ salon: '' }); aller('/', { remplacer: true, sens: -1 }); serveur.quitterSalon(salon.id).catch(() => {}); };

  const question = p.phase === 'question';
  // Tous les téléphones signalent la fin du temps, un peu décalés : le premier suffit, le serveur vérifie.
  const essais = useRef<ReturnType<typeof setTimeout>>(undefined);
  const signaler = () => { essais.current = setTimeout(() => { ambiance.temps(salon.id).then(relire).catch(() => {}); essais.current = setTimeout(signaler, 4000); }, 250 + Math.random() * 700); };
  useEffect(() => () => clearTimeout(essais.current), [p.coup]);
  const reste = useReste(question ? finLe : null, signaler);
  const occupe = p.phase === 'choix' || p.phase === 'phrase';
  const attenteFin = !occupe || !hote || tiens(p.joueur) || finLe === null ? null : sursis.coup === p.coup ? Math.max(finLe, sursis.le) : finLe;
  const lent = useReste(attenteFin) === 0 && attenteFin !== null;

  const suite = hote ? <Bouton attend={attend} onClick={() => agir(() => ambiance.avancer(salon.id, p.coup, 'suite'))}>{p.numero === p.total ? 'Voir le résultat' : 'Phrase suivante'}</Bouton> : <Attend>La suite arrive.</Attend>;
  let contenu;
  let cle: string = p.phase;
  if (fini) {
    const vers = (...suites: string[]) => { aller(`/salon/${code}`, { remplacer: true, sens: -1 }); suites.forEach((s) => aller(s)); pauseEau(p.reglages.compte); };
    const groupe = () => { local.changer({ joueurs: p.joueurs.map(({ prenom, emoji }) => ({ prenom, emoji })) }); vers('/groupe/nouveau'); };
    contenu = (
      <Fin p={p} tete={tete} profil={!moi || moi.parti ? undefined : !p.comptee ? null : gagnants(p.jeu, p.joueurs).some((j) => j.id === moi.id) ? 20 : 5}>
        {hote ? <>
          <Bouton onClick={() => vers(`/salon/${code}/${p.jeu}`)}>Rejouer</Bouton>
          <div style={{ display: 'flex', gap: 10 }}><Bouton genre="sec serre" onClick={() => vers(`/salon/${code}/jeux`)}>Changer de jeu</Bouton><Bouton genre="sec serre" onClick={groupe}>Garder le groupe</Bouton></div>
        </> : <>
          <Bouton onClick={() => vers()}>Revenir au salon</Bouton>
          <Bouton genre="sec" onClick={groupe}>Garder le groupe</Bouton>
        </>}
      </Fin>
    );
  } else if (p.jeu === 'action') {
    contenu = <ActionVerite p={p} ici={tiens(p.joueur)} citeIci={tiens(p.cite)} moi={moi?.id ?? ''} hote={hote} tete={tete} faire={(c: Coup) => agir(() => {
      if (c === 'suite' && !tiens(p.joueur)) return ambiance.avancer(salon.id, p.coup, 'suite');
      return ambiance.jouer(c === 'contre' ? p.cite! : p.joueur!, p.coup, c);
    })} />;
  } else if (question) {
    // Moi d'abord, puis ceux qui jouent sur mon téléphone.
    const aRepondre = p.joueurs.filter((j) => j.ici && !j.parti && !j.a_repondu).sort((a, b) => +(b.id === moi?.id) - +(a.id === moi?.id))[0];
    if (!aRepondre) {
      cle = 'attente';
      const gens = p.joueurs.filter((j) => !j.parti).map((j) => ({ ...tete(j.id), id: j.id, fait: j.a_repondu, absent: !!presents && !!places.get(j.id)?.avec_telephone && !presents.has(j.id) && j.id !== moi?.id }));
      contenu = <Attente gens={gens}>{hote && <Bouton genre="sec" attend={attend} onClick={() => agir(() => ambiance.avancer(salon.id, p.coup, 'voir'))}>Voir les réponses</Bouton>}</Attente>;
    } else {
      const autrui = aRepondre.id !== moi?.id;
      cle = `${p.coup}${aRepondre.id}`;
      if (autrui && prete !== cle) {
        const ici = cle;
        contenu = <GrandeTete qui={tete(aRepondre.id)} titre={<>Passe ton téléphone à {aRepondre.prenom}</>} texte={moi?.a_repondu ? 'Tu as répondu. Regarde ailleurs pendant son tour.' : 'Regarde ailleurs pendant son tour.'}><Bouton onClick={() => setPrete(ici)}>C’est moi, {aRepondre.prenom}</Bouton></GrandeTete>;
        cle += 'passe';
      } else contenu = <Repondre p={p} qui={autrui ? aRepondre.prenom : undefined} repondre={(r) => agir(() => ambiance.repondre(aRepondre.id, p.coup, r))} changer={hote && !autrui ? () => agir(() => ambiance.avancer(salon.id, p.coup, 'changer')) : undefined} />;
    }
  } else contenu = p.jeu === 'jamais' ? <ResultatJamais p={p} nombre={p.nombre ?? 0} moi={moi?.id ?? ''} tete={tete}>{suite}</ResultatJamais> : <ResultatPreferes p={p} tete={tete}>{suite}</ResultatPreferes>;

  const seuls = p.joueurs.filter((j) => !j.parti).length < 3;
  return <>
    <Etape cle={`${p.numero}${cle}`}>
      {!fini && <Haut p={p} part={question && p.duree ? Math.min(1, reste / p.duree) : undefined} quitter={() => setArret(true)} />}
      {contenu}
    </Etape>
    {hote ? (
      <Feuille ouverte={arret} fermer={() => setArret(false)} nom="Arrêter la partie ?" annuler="Continuer à jouer">
        <div style={{ padding: '22px 18px 18px', textAlign: 'center' }}>
          <h2 style={{ fontSize: 21, lineHeight: '26px', fontWeight: 600 }}>Arrêter la partie ?</h2>
          <p className="gris" style={{ margin: '6px 0 18px', textWrap: 'balance' }}>Tu peux la terminer pour tout le monde, ou partir et laisser les autres jouer.</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}><Bouton onClick={() => agir(() => ambiance.terminer(salon.id))}>Terminer pour tous</Bouton><Bouton genre="sec" onClick={partir}>Partir sans les autres</Bouton></div>
        </div>
      </Feuille>
    ) : <Question ouverte={arret} fermer={() => setArret(false)} titre="Quitter la partie ?" texte={seuls ? 'Vous n’êtes que deux : elle s’arrête si tu pars.' : 'Les autres continuent sans toi.'} action="Quitter" annuler="Rester" faire={partir} />}
    <FeuillePerdue />
    <Annonces salon={salon} partie={p.id} joueurs={p.joueurs} fini={fini} suite={fini ? 'La partie est finie.' : 'La partie continue.'} agir={agir} tete={tete}
      apres={lent && p.joueur && (
        <Bandeau key={`lent${p.coup}`} cle={`lent${p.coup}`} qui={tete(p.joueur)} titre={`${tete(p.joueur).prenom} ne joue pas`} texte={p.phase === 'phrase' ? 'On attend depuis 3 minutes.' : 'On attend depuis 45 secondes.'}>
          <Bouton genre="sec" onClick={() => setSursis({ coup: p.coup, le: Date.now() + PATIENCE })}>Attendre</Bouton><Bouton onClick={() => agir(() => ambiance.avancer(salon.id, p.coup, 'sauter'))}>Passer son tour</Bouton>
        </Bandeau>
      )} />
  </>;
}
