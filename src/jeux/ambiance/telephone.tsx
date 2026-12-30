import { useEffect, useState } from 'react';
import { aller, chemin } from '../../lib/chemin';
import { local } from '../../lib/local';
import { Bouton } from '../../ui/base';
import { commencerEau, pauseEau } from '../undercover/eau';
import { Etape, Question, useEcranAllume } from '../undercover/pieces';
import phrases from './phrases.json';
import { ActionVerite, Fin, Haut, JamaisIci, Options, PreferesIci } from './pieces';
import { changer, choisir, distribuer, jouer, MIN, noter, reveler, suivre, terminer, type CleJeu, type Partie, type Phrase, type Tirage } from './regles';

const garder = (partieAmbiance: Partie | null) => local.changer({ partieAmbiance });

/** Une phrase que ce téléphone n'a pas encore montrée. */
const tirer: Tirage = (genre, niveau, seul) => {
  const { soft, hard } = phrases[genre] as Record<'soft' | 'hard', (string | string[])[]>;
  const liste = (niveau === 'mixte' ? [...soft, ...hard] : niveau === 'hard' ? hard : soft).map((x): Phrase => { const [texte, texte_b = ''] = [x].flat(); return { cle: `${genre} ${texte}/${texte_b}`, texte, texte_b }; })
    .filter((f) => !seul || !f.texte.includes('{autre}'));
  const f = choisir(liste, local.lire().phrasesVues);
  local.changer((l) => ({ phrasesVues: { ...l.phrasesVues, [f.cle]: Date.now() } }));
  return f;
};

export function OptionsTelephone({ jeu }: { jeu: CleJeu }) {
  const { joueurs } = local.utiliser();
  const assez = joueurs.length >= MIN;
  useEffect(() => { if (!assez) aller('/telephone', { remplacer: true, sens: -1 }); }, [assez]);
  if (!assez) return null;
  return <Options jeu={jeu} n={joueurs.length} tel versRetour="/telephone" lancer={(r) => {
    commencerEau(r.compte);
    const partieAmbiance = distribuer(jeu, joueurs, r, tirer);
    local.changer({ partieAmbiance, partie: null, partiePurple: null, partieLoup: null });
    aller(`/telephone/${jeu}/partie`, { remplacer: true });
  }} />;
}

export function PartieTelephone({ jeu }: { jeu: CleJeu }) {
  const { partieAmbiance } = local.utiliser();
  const p = partieAmbiance?.jeu === jeu ? partieAmbiance : null;
  // Au départ de l'écran, la partie peut déjà être effacée : on garde la dernière pour l'animation.
  const [derniere, setDerniere] = useState(p);
  useEffect(() => { if (p) setDerniere(p); else if (chemin.lire().chemin === `/telephone/${jeu}/partie`) aller('/telephone', { remplacer: true, sens: -1 }); }, [p, jeu]);
  const vue = p ?? derniere;
  return vue && <EnJeu p={vue} />;
}

function EnJeu({ p }: { p: Partie }) {
  useEcranAllume();
  const [arret, setArret] = useState(false);
  const tete = (id: string) => p.joueurs.find((j) => j.id === id)!;
  if (p.phase === 'fin') {
    const partir = (vers: string) => { garder(null); aller('/telephone', { remplacer: true, sens: 0 }); aller(vers); };
    return (
      <Etape cle="fin">
        <Fin p={p} tete={tete}>
          <Bouton onClick={() => { partir(`/telephone/${p.jeu}`); pauseEau(p.reglages.compte); }}>Rejouer</Bouton>
          <div style={{ display: 'flex', gap: 10 }}><Bouton genre="sec serre" onClick={() => partir('/telephone/jeux')}>Changer de jeu</Bouton><Bouton genre="sec serre" onClick={() => partir('/groupe/nouveau')}>Garder le groupe</Bouton></div>
        </Fin>
      </Etape>
    );
  }
  const suite = () => garder(suivre(p, tirer));
  const autre = () => garder(changer(p, tirer));
  return <>
    <Etape cle={`${p.numero}${p.phase}`}>
      <Haut p={p} quitter={() => setArret(true)} />
      {p.jeu === 'jamais' ? <JamaisIci p={p} tete={tete} toucher={(id) => garder(noter(p, id, 'oui'))} changer={autre} suite={suite} />
        : p.jeu === 'preferes' ? <PreferesIci p={p} noter={(id, r) => garder(noter(p, id, r))} reveler={() => garder(reveler(p))} changer={autre} suite={suite} />
        : <ActionVerite p={p} ici citeIci={!!p.cite} moi={null} tete={tete} faire={(c) => garder(jouer(p, c, tirer))} />}
    </Etape>
    <Question ouverte={arret} fermer={() => setArret(false)} titre="Arrêter la partie ?" texte="On affiche le résultat des phrases déjà jouées." action="Terminer la partie" annuler="Continuer à jouer" faire={() => { setArret(false); garder(p.jouees ? terminer(p) : null); }} />
  </>;
}
