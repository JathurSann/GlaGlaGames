import { CircleX, Eye, LogOut, Plus, Vote } from 'lucide-react';
import { useEffect, useState } from 'react';
import { aller, chemin } from '../../lib/chemin';
import { local } from '../../lib/local';
import { sentir } from '../../lib/sensations';
import { Bouton, Nav, Pastille, Rond, Titre } from '../../ui/base';
import { commencerEau, pauseEau } from './eau';
import mots from './mots.json';
import { CarteSecrete, ChoisirCarte, Chrono, Deviner, Egalite, Etape, Fin, Gorgee, GrandeTete, ListeVote, Options, Question, QuiCommence, Rang, Sortie, texteSortie, useEcranAllume, useReste } from './pieces';
import { aGagne, carteVue, choisirPaire, clePaire, debattre, depouiller, deviner, distribuer, enJeu, faireSortir, motDe, pointsDe, uneMinute, voter, voterEnSecret, type Paire, type Partie, type Reglages } from './regles';

const garder = (partie: Partie | null) => local.changer({ partie, partiePurple: null, partieLoup: null, partieAmbiance: null });
function tirer(r: Reglages): Paire {
  const liste = (r.mots === 'mixte' ? [...mots.soft, ...mots.hard] : mots[r.mots]) as Paire[];
  const paire = choisirPaire(liste, local.lire().motsVus);
  local.changer((l) => ({ motsVus: { ...l.motsVus, [clePaire(paire)]: Date.now() } }));
  return paire;
}

export function OptionsTelephone() {
  const { joueurs } = local.utiliser();
  useEffect(() => { if (joueurs.length < 3) aller('/telephone', { remplacer: true, sens: -1 }); }, [joueurs.length]);
  if (joueurs.length < 3) return null;
  return <Options n={joueurs.length} versRetour="/telephone" lancer={(r) => { commencerEau(r.compte); garder(distribuer(joueurs, r, tirer(r))); aller('/telephone/partie', { remplacer: true }); }} />;
}

export function PartieTelephone() {
  const { partie: p } = local.utiliser();
  // Au départ de l'écran, la partie peut déjà être effacée : on garde la dernière pour l'animation.
  const [derniere, setDerniere] = useState(p);
  useEffect(() => { if (p) setDerniere(p); else if (chemin.lire().chemin === '/telephone/partie') aller('/telephone', { remplacer: true, sens: -1 }); }, [p]);
  const vue = p ?? derniere;
  return vue && <Partie1 p={vue} />;
}

function Partie1({ p }: { p: Partie }) {
  useEcranAllume();
  const [montre, setMontre] = useState(false);
  const [question, setQuestion] = useState<'changer' | 'quitter' | 'carte' | null>(null);
  const [revoir, setRevoir] = useState<number | null>(null);
  const [choisi, setChoisi] = useState<number | null>(null);
  const [passe, setPasse] = useState(false);
  const { scores } = local.utiliser();
  const ms = useReste(p.phase === 'debat' ? p.finLe : null, () => sentir('temps'));
  const n = p.joueurs.length;
  const vivants = enJeu(p);
  const faire = (x: Partie) => { setMontre(false); setChoisi(null); setPasse(false); setRevoir(null); setQuestion(null); garder(x); };
  const quitter = <Rond icone={LogOut} nom="Quitter la partie" onClick={() => setQuestion('quitter')} />;
  const feuilles = (
    <>
      <Question ouverte={question === 'quitter'} fermer={() => setQuestion(null)} titre="Quitter la partie ?" texte="Elle s’arrête pour tout le monde." action="Quitter" annuler="Rester" faire={() => { setQuestion(null); garder(null); }} />
      <Question ouverte={question === 'changer'} fermer={() => setQuestion(null)} titre="Changer les mots ?" texte="Si quelqu’un connaît déjà ces mots, on redistribue toutes les cartes." action="Changer les mots" faire={() => faire(distribuer(p.joueurs, p.reglages, tirer(p.reglages), true))} />
      <ChoisirCarte ouverte={question === 'carte'} fermer={() => setQuestion(null)} gens={vivants.map((i) => ({ ...p.joueurs[i], id: String(i) }))} choisir={(i) => { setQuestion(null); setRevoir(+i); }} />
    </>
  );
  const versRetour = () => setQuestion('quitter');

  if (p.phase === 'cartes') {
    const j = p.joueurs[p.tour];
    return <>
      {!montre ? (
        <Etape cle={`passe${p.tour}${p.mots[0]}`}>
          <Nav titre="Undercover" versRetour={versRetour} droite={<Rang>{p.tour + 1}/{n}</Rang>} />
          <GrandeTete qui={j} titre={`Passe le téléphone à ${j.prenom}`} texte={p.neuf && p.tour === 0 ? 'Les mots ont changé, on refait un tour.' : 'Les autres, regardez ailleurs.'}><Bouton onClick={() => setMontre(true)}>C’est moi, {j.prenom}</Bouton></GrandeTete>
        </Etape>
      ) : (
        <Etape cle={`carte${p.tour}`}>
          <Nav titre={j.prenom} versRetour={versRetour} droite={<Rang>{p.tour + 1}/{n}</Rang>} />
          <CarteSecrete mot={motDe(p, p.tour)} boutons={<><Bouton genre="sec serre" onClick={() => setQuestion('changer')}>Changer les mots</Bouton><Bouton onClick={() => faire(carteVue(p))}>C’est bon</Bouton></>} />
        </Etape>
      )}{feuilles}
    </>;
  }
  if (p.phase === 'commence') {
    return <><Etape cle="commence"><Nav titre="Undercover" versRetour={versRetour} /><QuiCommence gens={p.joueurs} qui={p.commence}><Bouton onClick={() => faire(debattre(p, Date.now()))}>Lancer le débat</Bouton></QuiCommence></Etape>{feuilles}</>;
  }
  if (p.phase === 'debat') {
    if (revoir !== null) {
      return <><Etape cle={`revoir${revoir}`}><Nav titre={p.joueurs[revoir].prenom} versRetour={() => setRevoir(null)} /><CarteSecrete mot={motDe(p, revoir)} boutons={<Bouton onClick={() => setRevoir(null)}>Revenir au débat</Bouton>} /></Etape>{feuilles}</>;
    }
    return <>
      <Etape cle="debat">
        <Nav titre="Débat" sansRetour droite={quitter} />
        <Chrono ms={ms} total={p.reglages.minutes * 60e3} />
        <p className="sous" style={{ marginTop: 28 }}>{ms ? 'Posez-vous des questions, sans dire votre mot.' : 'C’est l’heure. Passez au vote.'}</p>
        <div className="pousse">
          <div style={{ display: 'flex', gap: 12 }}><Bouton genre="sec" icone={Eye} onClick={() => setQuestion('carte')}>Une carte</Bouton><Bouton genre="sec" icone={Plus} onClick={() => garder(uneMinute(p, Date.now()))}>1 min</Bouton></div>
          <Bouton onClick={() => faire({ ...p, phase: 'vote' })}>Passer au vote</Bouton>
        </div>
      </Etape>{feuilles}
    </>;
  }
  if (p.phase === 'vote') {
    return <>
      <Etape cle="vote">
        <Nav titre="Vote" versRetour={() => faire({ ...p, phase: 'debat' })} />
        <div style={{ marginBottom: 18 }}><Titre sous="Votez à main levée, puis touche son prénom.">Qui sort ?</Titre></div>
        <ListeVote gens={vivants.map((i) => ({ ...p.joueurs[i], id: String(i) }))} choisi={choisi === null ? null : String(choisi)} choisir={(i) => setChoisi(+i)} />
        <div className="pousse colle" style={{ gap: 10 }}>
          <Bouton desactive={choisi === null} onClick={() => faire(faireSortir(p, choisi))}>{choisi === null ? 'Choisis quelqu’un' : `Faire sortir ${p.joueurs[choisi].prenom}`}</Bouton>
          <div style={{ display: 'flex', gap: 10 }}><Bouton genre="sec" onClick={() => faire(faireSortir(p, null))}>Égalité</Bouton><Bouton genre="sec" onClick={() => faire(voterEnSecret(p))}>Voter en secret</Bouton></div>
        </div>
      </Etape>{feuilles}
    </>;
  }
  if (p.phase === 'secret') {
    const moi = vivants[p.tour];
    const j = p.joueurs[moi];
    return <>
      {!montre ? (
        <Etape cle={`secret${p.tour}`}>
          <Nav titre="Vote secret" versRetour={() => faire({ ...p, phase: 'vote' })} droite={<Rang>{p.tour + 1}/{vivants.length}</Rang>} />
          <GrandeTete qui={j} titre={`Passe le téléphone à ${j.prenom}`} texte="Personne ne verra ton vote."><Bouton onClick={() => setMontre(true)}>C’est moi, {j.prenom}</Bouton></GrandeTete>
        </Etape>
      ) : (
        <Etape cle={`bulletin${p.tour}`}>
          <Nav titre={j.prenom} sansRetour droite={<Rang>{p.tour + 1}/{vivants.length}</Rang>} />
          <div style={{ marginBottom: 22 }}><Titre sous="Ton vote reste secret.">Qui ment ?</Titre></div>
          <ListeVote gens={vivants.filter((i) => i !== moi).map((i) => ({ ...p.joueurs[i], id: String(i) }))} choisi={choisi === null ? null : String(choisi)} choisir={(i) => setChoisi(+i)} />
          <div className="pousse colle"><Bouton desactive={choisi === null} onClick={() => faire(voter(p, choisi!))}>{choisi === null ? 'Choisis quelqu’un' : `Voter contre ${p.joueurs[choisi].prenom}`}</Bouton></div>
        </Etape>
      )}{feuilles}
    </>;
  }
  if (p.phase === 'urne') {
    return (
      <Etape cle="urne">
        <Nav titre="Vote secret" sansRetour />
        <div className="grande-tete"><Pastille icone={Vote} /><h1 className="h1" style={{ marginTop: 28 }}>Tout le monde a voté</h1><p className="sous">Pose le téléphone au milieu.</p></div>
        <div className="pousse"><Bouton onClick={() => faire(faireSortir(p, depouiller(p.voix)))}>Voir qui sort</Bouton></div>
      </Etape>
    );
  }
  const sortant = p.sorti === null ? null : p.joueurs[p.sorti];
  if (p.phase === 'devine' && sortant) {
    const valider = (essai: string) => { const x = deviner(p, essai); if (x.phase === 'fin') compter(x); faire(x); };
    return passe
      ? <Etape cle="devine"><Nav titre="Mr. White" sansRetour /><Deviner valider={valider} /></Etape>
      : <Etape cle="sortwhite"><Nav titre="Vote" sansRetour /><Sortie qui={sortant} role="white" texte="Dernière chance : trouver le mot des civils."><Bouton onClick={() => setPasse(true)}>Passer le téléphone à {sortant.prenom}</Bouton></Sortie></Etape>;
  }
  if (p.phase === 'sortie') {
    const suite = p.gagnant
      ? <Bouton onClick={() => { const x: Partie = { ...p, phase: 'fin' }; compter(x); faire(x); }}>Voir le résultat</Bouton>
      : <Bouton onClick={() => faire(debattre(p, Date.now()))}>Reprendre le débat</Bouton>;
    if (!sortant) {
      const max = Math.max(...p.voix.map((v) => p.voix.filter((x) => x === v).length));
      const egaux = [...new Set(p.voix)].filter((v) => p.voix.filter((x) => x === v).length === max).map((i) => p.joueurs[i]);
      return <><Etape cle="egalite"><Nav titre="Vote" sansRetour droite={quitter} /><Egalite egaux={egaux}>{suite}</Egalite></Etape>{feuilles}</>;
    }
    const infiltres = p.joueurs.filter((j) => !j.sorti && j.role !== 'civil').length;
    return <><Etape cle="sortie"><Nav titre="Vote" sansRetour droite={quitter} /><Sortie qui={sortant} role={sortant.role} texte={texteSortie(sortant.role, p.essai, infiltres, p.gagnant)}>
      {p.reglages.compte === 'gorgees' && <Gorgee>Pour {sortant.prenom}, tout de suite</Gorgee>}{suite}
    </Sortie></Etape>{feuilles}</>;
  }
  if (p.phase === 'fin' && p.gagnant) {
    const partir = (vers: string) => { garder(null); aller('/telephone', { remplacer: true, sens: 0 }); aller(vers); };
    return (
      <Etape cle="fin">
        <Fin gagnant={p.gagnant} mots={p.mots} compte={p.reglages.compte} joueurs={p.joueurs.map((j, i) => ({ ...j, id: String(i), score: scores.points[j.prenom] ?? 0 }))}>
          <Bouton onClick={() => { partir('/telephone/undercover'); pauseEau(p.reglages.compte); }}>Rejouer</Bouton>
          <div style={{ display: 'flex', gap: 10 }}><Bouton genre="sec serre" onClick={() => partir('/telephone/jeux')}>Changer de jeu</Bouton><Bouton genre="sec serre" onClick={() => partir('/groupe/nouveau')}>Garder le groupe</Bouton></div>
        </Fin>
      </Etape>
    );
  }
  return <Etape cle="perdue"><Nav titre="Undercover" sansRetour /><div className="grande-tete"><Pastille icone={CircleX} /><h1 className="h1" style={{ marginTop: 28 }}>Partie perdue</h1></div><div className="pousse"><Bouton onClick={() => garder(null)}>Recommencer</Bouton></div></Etape>;
}

/** Ajoute les points de la soirée. Ils repartent à zéro après 12 heures sans jouer. */
function compter(p: Partie) {
  if (p.reglages.compte !== 'points' || !p.gagnant) return;
  const { scores } = local.lire();
  const points = Date.now() - scores.le > 12 * 3600e3 ? {} : { ...scores.points };
  p.joueurs.forEach((j) => { if (aGagne(j.role, p.gagnant!)) points[j.prenom] = (points[j.prenom] ?? 0) + pointsDe(p.gagnant!); });
  local.changer({ scores: { le: Date.now(), points } });
}
