import { useEffect, useState } from 'react';
import { FeuillePerdue, Perdu, SalonQuitte } from '../../ecrans/salon';
import { aller, chemin } from '../../lib/chemin';
import { actualiserProfil } from '../../lib/compte';
import { local } from '../../lib/local';
import { photoMasqueePourMoi, relire, salonEnCours } from '../../lib/salon';
import * as serveur from '../../lib/serveur';
import { Bouton, Nav } from '../../ui/base';
import { Feuille } from '../../ui/calques';
import { direErreur } from '../../ui/erreurs';
import { Annonces } from '../annonces';
import { commencerEau, pauseEau } from '../undercover/eau';
import { Bandeau, Etape, Question, useEcranAllume, useReste } from '../undercover/pieces';
import { Fin, Jeu, Options } from './pieces';
import { gagnants, MIN } from './regles';

const { purple } = serveur;
const vide = <span className="tourne" style={{ position: 'static', margin: '34vh auto 0', width: 30, height: 30 }} />;

export function OptionsSalon({ code }: { code: string }) {
  const { salon, etat } = salonEnCours.utiliser();
  const [attend, setAttend] = useState(false);
  const permis = !salon || (salon.je_suis_hote && salon.places.length >= MIN);
  useEffect(() => { if (etat === 'parti' || !permis) aller(`/salon/${code}`, { remplacer: true, sens: -1 }); }, [permis, etat, code]);
  if (!salon || !permis) return <div className="corps"><Nav titre="Purple" versRetour={`/salon/${code}`} />{vide}</div>;
  return <Options n={salon.places.length} versRetour={`/salon/${code}`} attend={attend} lancer={(r) => {
    setAttend(true);
    purple.lancer(salon.id, r).then(relire).catch(direErreur).finally(() => setAttend(false));
  }} />;
}

export function PartieSalon({ code }: { code: string }) {
  const { salon, etat } = salonEnCours.utiliser();
  const absente = !!salon && !salon.purple && !salon.partie && !salon.loup && etat !== 'parti';
  useEffect(() => { if (absente && chemin.lire().chemin === `/salon/${code}/purple/partie`) aller(`/salon/${code}`, { remplacer: true, sens: -1 }); }, [absente, code]);
  if (etat === 'parti') return <SalonQuitte />;
  if (!salon?.purple) return <div className="corps">{etat === 'perdu' ? <Perdu /> : vide}</div>;
  return <EnJeu salon={salon} p={salon.purple} />;
}

const PATIENCE = 45_000;
function EnJeu({ salon, p }: { salon: serveur.Salon; p: serveur.PurpleSalon }) {
  useEcranAllume();
  const { finLe } = salonEnCours.utiliser();
  local.utiliser();
  const [arret, setArret] = useState(false);
  const [attend, setAttend] = useState(false);
  /** « Attendre » laisse encore 45 secondes au même joueur. */
  const [sursis, setSursis] = useState({ coup: 0, le: 0 });
  const code = salon.code;
  const hote = salon.je_suis_hote;
  const fini = p.phase === 'fin';
  useEffect(() => { commencerEau(p.reglages.compte); }, [p.id]); // eslint-disable-line
  useEffect(() => { if (fini) { setArret(false); void actualiserProfil().catch(() => {}); } }, [fini]);

  const places = new Map(salon.places.map((x) => [x.id, x]));
  const tete = (id: string) => { const j = p.joueurs.find((x) => x.id === id)!; const l = places.get(id); return { prenom: j.prenom, emoji: j.emoji, photo: l && !photoMasqueePourMoi(l) ? l.photo : null }; };
  const maPlace = salon.places.find((x) => x.moi);
  const moi = p.joueurs.find((j) => j.id === maPlace?.id);
  const ici = p.joueurs.some((j) => j.id === p.joueur && j.ici);
  const attenteFin = fini || !hote || ici || finLe === null ? null : sursis.coup === p.coup ? Math.max(finLe, sursis.le) : finLe;
  const lent = useReste(attenteFin) === 0 && attenteFin !== null;

  const agir = (f: () => Promise<unknown>) => { if (attend) return; setArret(false); setAttend(true); f().then(relire).catch(direErreur).finally(() => setAttend(false)); };
  const partir = () => { setArret(false); local.changer({ salon: '' }); aller('/', { remplacer: true, sens: -1 }); serveur.quitterSalon(salon.id).catch(() => {}); };

  let contenu;
  if (fini) {
    const vers = (...suite: string[]) => { aller(`/salon/${code}`, { remplacer: true, sens: -1 }); suite.forEach((s) => aller(s)); pauseEau(p.reglages.compte); };
    const groupe = () => { local.changer({ joueurs: p.joueurs.map(({ prenom, emoji }) => ({ prenom, emoji })) }); vers('/groupe/nouveau'); };
    contenu = (
      <Etape cle="fin">
        <Fin joueurs={p.joueurs} compte={p.reglages.compte} tete={tete} profil={!moi || moi.parti ? undefined : !p.comptee ? null : gagnants(p.joueurs).some((j) => j.id === moi.id) ? 20 : 5}>
          {hote ? <>
            <Bouton onClick={() => vers(`/salon/${code}/purple`)}>Rejouer</Bouton>
            <div style={{ display: 'flex', gap: 10 }}><Bouton genre="sec serre" onClick={() => vers(`/salon/${code}/jeux`)}>Changer de jeu</Bouton><Bouton genre="sec serre" onClick={groupe}>Garder le groupe</Bouton></div>
          </> : <>
            <Bouton onClick={() => vers()}>Revenir au salon</Bouton>
            <Bouton genre="sec" onClick={groupe}>Garder le groupe</Bouton>
          </>}
        </Fin>
      </Etape>
    );
  } else contenu = <Jeu p={p} ici={ici} moi={moi?.id ?? ''} tete={tete} faire={(a) => agir(() => purple.jouer(p.joueur, p.coup, a))} quitter={() => setArret(true)} />;

  const seuls = p.joueurs.filter((j) => !j.parti).length < 3;
  return <>
    {contenu}
    {hote ? (
      <Feuille ouverte={arret} fermer={() => setArret(false)} nom="Arrêter la partie ?" annuler="Continuer à jouer">
        <div style={{ padding: '22px 18px 18px', textAlign: 'center' }}>
          <h2 style={{ fontSize: 21, lineHeight: '26px', fontWeight: 600 }}>Arrêter la partie ?</h2>
          <p className="gris" style={{ margin: '6px 0 18px', textWrap: 'balance' }}>Tu peux la terminer pour tout le monde, ou partir et laisser les autres jouer.</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}><Bouton onClick={() => agir(() => purple.terminer(salon.id))}>Terminer pour tous</Bouton><Bouton genre="sec" onClick={partir}>Partir sans les autres</Bouton></div>
        </div>
      </Feuille>
    ) : <Question ouverte={arret} fermer={() => setArret(false)} titre="Quitter la partie ?" texte={seuls ? 'Vous n’êtes que deux : elle s’arrête si tu pars.' : 'Les autres continuent sans toi.'} action="Quitter" annuler="Rester" faire={partir} />}
    <FeuillePerdue />
    <Annonces salon={salon} partie={p.id} joueurs={p.joueurs} fini={fini} suite={fini ? 'La partie est finie.' : 'La partie continue.'} agir={agir} tete={tete}
      apres={lent && (
        <Bandeau key={`lent${p.coup}`} cle={`lent${p.coup}`} qui={tete(p.joueur)} titre={`${tete(p.joueur).prenom} ne joue pas`} texte="On attend depuis 45 secondes.">
          <Bouton genre="sec" onClick={() => setSursis({ coup: p.coup, le: Date.now() + PATIENCE })}>Attendre</Bouton><Bouton onClick={() => agir(() => purple.sauter(salon.id, p.coup))}>Passer son tour</Bouton>
        </Bandeau>
      )} />
  </>;
}
