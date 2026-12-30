import { CircleUser, House, LogIn, ScanQrCode } from 'lucide-react';
import { AnimatePresence, motion, MotionConfig, useIsPresent } from 'motion/react';
import { useEffect, useRef, type ReactNode, type UIEvent } from 'react';
import { Accueil, GroupeCreer, Telephone, TelephoneJeux, UnGroupe } from './ecrans/accueil';
import { Alcool, Bienvenue, Connexion, CreerCompte, MotDePasseOublie, NouveauMotDePasse, Prenom } from './ecrans/debut';
import { Photo, Scanner } from './ecrans/images';
import { Aide, Classement, Confidentialite, Ecrire, Installer, ModifierProfil, Parties, PauseEau, Profil, Reglages, Supprimer } from './ecrans/profil';
import { MemePrenom, PartieEnCours, Rejoindre, Salon, SalonComplet, SalonFerme, SalonJeux, Signaler } from './ecrans/salon';
import { OptionsSalon as AmbianceOptionsSalon, PartieSalon as AmbianceSalon } from './jeux/ambiance/salon';
import { OptionsTelephone as AmbianceOptionsTelephone, PartieTelephone as AmbianceTelephone } from './jeux/ambiance/telephone';
import { NOMS, type CleJeu } from './jeux/ambiance/regles';
import { OptionsSalon, PartieSalon, useSuivrePartie } from './jeux/undercover/salon';
import { OptionsTelephone, PartieTelephone } from './jeux/undercover/telephone';
import { OptionsSalon as LoupOptionsSalon, PartieSalon as LoupSalon } from './jeux/loupgarou/salon';
import { OptionsTelephone as LoupOptionsTelephone, PartieTelephone as LoupTelephone } from './jeux/loupgarou/telephone';
import { OptionsSalon as PurpleOptionsSalon, PartieSalon as PurpleSalon } from './jeux/purple/salon';
import { OptionsTelephone as PurpleOptionsTelephone, PartieTelephone as PurpleTelephone } from './jeux/purple/telephone';
import { aller, chemin, type Sens } from './lib/chemin';
import { compte } from './lib/compte';
import { local } from './lib/local';
import { creerMagasin } from './lib/magasin';
import { nettoyerCode } from './lib/regles';
import { useSuivreSalon } from './lib/salon';
import { Rond } from './ui/base';
import { Toast } from './ui/calques';

const ONGLETS = ['/', '/rejoindre', '/profil'];
/** Écrans ouverts avant d'avoir donné son prénom. */
const LIBRES = ['/bienvenue', '/prenom', '/alcool', '/connexion', '/mot-de-passe-oublie', '/nouveau-mot-de-passe', '/confidentialite', '/photo'];

const estAmbiance = (nom: string): nom is CleJeu => nom in NOMS;

function ecran(c: string): ReactNode {
  const [a = '', b = '', d = '', e = ''] = c.split('?')[0].split('/').slice(1);
  switch (a) {
    case '': return <Accueil />;
    case 'bienvenue': return <Bienvenue />;
    case 'prenom': return <Prenom />;
    case 'alcool': return <Alcool />;
    case 'compte': return <CreerCompte />;
    case 'connexion': return <Connexion />;
    case 'mot-de-passe-oublie': return <MotDePasseOublie />;
    case 'nouveau-mot-de-passe': return <NouveauMotDePasse />;
    case 'telephone': return b === 'jeux' ? <TelephoneJeux /> : b === 'undercover' ? <OptionsTelephone /> : b === 'purple' ? (d === 'partie' ? <PurpleTelephone /> : <PurpleOptionsTelephone />) : b === 'loup-garou' ? (d === 'partie' ? <LoupTelephone /> : <LoupOptionsTelephone />) : estAmbiance(b) ? (d === 'partie' ? <AmbianceTelephone jeu={b} /> : <AmbianceOptionsTelephone jeu={b} />) : b === 'partie' ? <PartieTelephone /> : <Telephone />;
    case 'groupe': return b === 'nouveau' ? <GroupeCreer /> : <UnGroupe id={b} />;
    case 'rejoindre': return <Rejoindre />;
    case 'r': return <Rejoindre codeRecu={b} />;
    case 'scanner': return <Scanner />;
    case 'meme-prenom': return <MemePrenom code={nettoyerCode(b)} autre={d} />;
    case 'salon-complet': return <SalonComplet />;
    case 'salon-ferme': return <SalonFerme />;
    case 'partie-en-cours': return <PartieEnCours code={nettoyerCode(b)} />;
    case 'salon': return d === 'jeux' ? <SalonJeux code={b} /> : d === 'undercover' ? <OptionsSalon code={b} /> : d === 'purple' ? (e === 'partie' ? <PurpleSalon code={b} /> : <PurpleOptionsSalon code={b} />) : d === 'loup-garou' ? (e === 'partie' ? <LoupSalon code={b} /> : <LoupOptionsSalon code={b} />) : estAmbiance(d) ? (e === 'partie' ? <AmbianceSalon code={b} jeu={d} /> : <AmbianceOptionsSalon code={b} jeu={d} />) : d === 'partie' ? <PartieSalon code={b} /> : d === 'signaler' ? <Signaler code={b} place={e} /> : <Salon code={b} />;
    case 'profil': return b === 'modifier' ? <ModifierProfil /> : b === 'parties' ? <Parties /> : b === 'classement' ? <Classement /> : <Profil />;
    case 'photo': return <Photo />;
    case 'reglages': return <Reglages />;
    case 'aide': return <Aide />;
    case 'ecrire': return <Ecrire />;
    case 'confidentialite': return <Confidentialite />;
    case 'supprimer': return <Supprimer />;
    case 'installer': return <Installer versAccueil={b === 'accueil'} />;
    case 'pause-eau': return <PauseEau />;
    default: return <Accueil />;
  }
}

/** Avancer fait glisser l'écran depuis la droite, revenir le fait repartir. Les onglets se fondent. */
const mouvement = {
  entre: (s: Sens) => (s === 1 ? { x: '100%', zIndex: 2 } : s === -1 ? { x: '-26%', opacity: 0.5, zIndex: 0 } : s === 0 ? { opacity: 0, scale: 0.985, zIndex: 2 } : { zIndex: 1 }),
  la: { x: 0, opacity: 1, scale: 1, zIndex: 1, transitionEnd: { transform: 'none' } },
  sort: (s: Sens) => (s === 1 ? { x: '-26%', opacity: 0.5, zIndex: 0 } : s === -1 ? { x: '100%', zIndex: 2 } : s === 0 ? { opacity: 0, zIndex: 0 } : { opacity: 0, zIndex: 0, transition: { duration: 0 } }),
};
const positions = new Map<string, number>();
const barre = creerMagasin({ reduite: false });

function Page({ route, sens, children }: { route: string; sens: Sens; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const presente = useIsPresent();
  const avant = useRef(0);
  useEffect(() => {
    const p = ref.current!;
    // En revenant, on retrouve la page là où on l'avait laissée.
    if (sens !== 1) p.scrollTop = positions.get(route) ?? 0;
    barre.changer({ reduite: false });
    p.focus({ preventScroll: true });
  }, []); // eslint-disable-line
  const defile = (e: UIEvent<HTMLDivElement>) => {
    const p = e.currentTarget;
    if (e.target !== p) return;
    const y = p.scrollTop;
    positions.set(route, y);
    p.toggleAttribute('data-defile', y > 12);
    if (Math.abs(y - avant.current) > 6) {
      const reduite = y > 40 && y > avant.current && y < p.scrollHeight - p.clientHeight - 4;
      if (reduite !== barre.lire().reduite) barre.changer({ reduite });
      avant.current = y;
    }
  };
  return (
    <motion.div ref={ref} className="page" tabIndex={-1} inert={!presente} data-sens={sens} onScroll={defile} custom={sens} variants={mouvement} initial="entre" animate="la" exit="sort"
      transition={sens === 0 ? { duration: 0.2 } : sens === null ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 40, zIndex: { duration: 0 } }}>
      {children}
    </motion.div>
  );
}

function Onglets({ ici }: { ici: string }) {
  const { reduite } = barre.utiliser();
  const bouton = (vers: string, I: typeof House, nom: string) => (
    <button type="button" aria-current={ici === vers ? 'page' : undefined} onClick={() => aller(vers, { sens: 0 })}>
      {ici === vers && <motion.i layoutId="onglet" className="actif" transition={{ type: 'spring', stiffness: 460, damping: 34 }} />}<I size={22} strokeWidth={1.8} />{nom}
    </button>
  );
  return (
    <motion.div className="onglets" initial={{ y: 130 }} animate={{ y: reduite ? 10 : 0, scale: reduite ? 0.9 : 1 }} exit={{ y: 130 }} transition={{ type: 'spring', stiffness: 380, damping: 34 }}>
      <nav className="verre" aria-label="Navigation">{bouton('/', House, 'Accueil')}{bouton('/rejoindre', LogIn, 'Rejoindre')}{bouton('/profil', CircleUser, 'Profil')}</nav>
      <Rond icone={ScanQrCode} classe="verre" nom="Scanner un QR code" onClick={() => aller('/scanner')} />
    </motion.div>
  );
}

export function App() {
  const { chemin: demande, sens } = chemin.utiliser();
  const { pret } = local.utiliser();
  const { etat } = compte.utiliser();
  const racine = demande.split('?')[0];
  let route = demande;
  if (!pret && !LIBRES.includes(racine)) {
    const lien = /^\/r\/\w{4}$/.test(racine);
    // Un lien de salon passe par le prénom, puis y revient.
    route = lien ? `/prenom?suite=${racine}` : etat === 'charge' ? '' : '/bienvenue';
  }
  useEffect(() => { if (route && route !== demande) aller(route, { remplacer: true, sens: 0 }); }, [route, demande]);
  const code = /^\/salon\/(\w{4})/.exec(route)?.[1] ?? null;
  useSuivreSalon(pret ? code : null);
  useSuivrePartie(pret ? code : null);
  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence custom={sens} initial={false}>
        {route && <Page key={route} route={route} sens={sens}>{ecran(route)}</Page>}
      </AnimatePresence>
      <AnimatePresence>{ONGLETS.includes(route) && <Onglets ici={route} />}</AnimatePresence>
      <Toast />
    </MotionConfig>
  );
}
