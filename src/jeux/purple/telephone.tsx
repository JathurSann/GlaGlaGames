import { useEffect, useState } from 'react';
import { aller, chemin } from '../../lib/chemin';
import { local } from '../../lib/local';
import { Bouton } from '../../ui/base';
import { commencerEau, pauseEau } from '../undercover/eau';
import { Etape, Question, useEcranAllume } from '../undercover/pieces';
import { Fin, Jeu, Options, type Action } from './pieces';
import { annoncer, continuer, distribuer, MIN, passer, terminer, type Partie } from './regles';

const ICI = '/telephone/purple/partie';
const garder = (partiePurple: Partie | null) => local.changer({ partiePurple });

export function OptionsTelephone() {
  const { joueurs } = local.utiliser();
  const assez = joueurs.length >= MIN;
  useEffect(() => { if (!assez) aller('/telephone', { remplacer: true, sens: -1 }); }, [assez]);
  if (!assez) return null;
  return <Options n={joueurs.length} versRetour="/telephone" lancer={(r) => { commencerEau(r.compte); local.changer({ partiePurple: distribuer(joueurs, r), partie: null, partieLoup: null, partieAmbiance: null }); aller(ICI, { remplacer: true }); }} />;
}

export function PartieTelephone() {
  const { partiePurple: p } = local.utiliser();
  // Au départ de l'écran, la partie peut déjà être effacée : on garde la dernière pour l'animation.
  const [derniere, setDerniere] = useState(p);
  useEffect(() => { if (p) setDerniere(p); else if (chemin.lire().chemin === ICI) aller('/telephone', { remplacer: true, sens: -1 }); }, [p]);
  const vue = p ?? derniere;
  return vue && <EnJeu p={vue} />;
}

function EnJeu({ p }: { p: Partie }) {
  useEcranAllume();
  const [arret, setArret] = useState(false);
  const tete = (id: string) => p.joueurs.find((j) => j.id === id)!;
  const faire = (a: Action) => garder(a === 'passer' ? passer(p) : a === 'continuer' ? continuer(p) : annoncer(p, a));
  if (p.phase === 'fin') {
    const partir = (vers: string) => { garder(null); aller('/telephone', { remplacer: true, sens: 0 }); aller(vers); };
    return (
      <Etape cle="fin">
        <Fin joueurs={p.joueurs} compte={p.reglages.compte} tete={tete}>
          <Bouton onClick={() => { partir('/telephone/purple'); pauseEau(p.reglages.compte); }}>Rejouer</Bouton>
          <div style={{ display: 'flex', gap: 10 }}><Bouton genre="sec serre" onClick={() => partir('/telephone/jeux')}>Changer de jeu</Bouton><Bouton genre="sec serre" onClick={() => partir('/groupe/nouveau')}>Garder le groupe</Bouton></div>
        </Fin>
      </Etape>
    );
  }
  return <>
    <Jeu p={p} ici moi={null} tete={tete} faire={faire} quitter={() => setArret(true)} />
    <Question ouverte={arret} fermer={() => setArret(false)} titre="Arrêter la partie ?" texte="On garde les cartes déjà trouvées et on affiche le résultat." action="Terminer la partie" annuler="Continuer à jouer" faire={() => { setArret(false); garder(p.reste_cartes === 52 ? null : terminer(p)); }} />
  </>;
}
