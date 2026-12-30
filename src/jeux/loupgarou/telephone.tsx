import { Heart, LogOut, MoonStar, Plus, Sunrise, Volume2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { aller, chemin } from '../../lib/chemin';
import { local } from '../../lib/local';
import { pluriel } from '../../lib/regles';
import { sentir } from '../../lib/sensations';
import { Bouton, Nav, Rond } from '../../ui/base';
import { commencerEau, pauseEau } from '../undercover/eau';
import { CarteSecrete, Chrono, Etape, GrandeTete, Question, Rang, useEcranAllume, useReste } from '../undercover/pieces';
import { CarteVue, Choisir, et, FaceRole, Fin, Grille, Image, JEU, Options, Potions, Puce, Sortie, suiteSortie } from './pieces';
import { aGagne, apres, carteVue, distribuer, enJeu, MIN, pointsDe, suivant, tirer, uneMinute, voter, type Moment, type Partie } from './regles';
import { parler, seTaire } from './voix';

const ICI = '/telephone/loup-garou/partie';
const garder = (partieLoup: Partie | null) => local.changer({ partieLoup });

export function OptionsTelephone() {
  const { joueurs } = local.utiliser();
  const assez = joueurs.length >= MIN;
  useEffect(() => { if (!assez) aller('/telephone', { remplacer: true, sens: -1 }); }, [assez]);
  if (!assez) return null;
  return <Options voix n={joueurs.length} versRetour="/telephone" lancer={(r) => { commencerEau(r.compte); local.changer({ partieLoup: distribuer(joueurs, r), partie: null, partiePurple: null, partieAmbiance: null }); aller(ICI, { remplacer: true }); }} />;
}

export function PartieTelephone() {
  const { partieLoup: p } = local.utiliser();
  // Au départ de l'écran, la partie peut déjà être effacée : on garde la dernière pour l'animation.
  const [derniere, setDerniere] = useState(p);
  useEffect(() => { if (p) setDerniere(p); else if (chemin.lire().chemin === ICI) aller('/telephone', { remplacer: true, sens: -1 }); }, [p]);
  const vue = p ?? derniere;
  return vue && <EnJeu p={vue} />;
}

/** Ce que la voix dit pour endormir ceux qui viennent de jouer, puis pour réveiller les suivants. Tout s'affiche, pour qui préfère lire à voix haute. */
const PAROLES: Record<Moment, { endort?: string; dit: string }> = {
  fermer: { dit: 'La nuit tombe sur le village. Fermez tous les yeux.' },
  cupidon: { dit: 'Cupidon, ouvre les yeux et choisis deux joueurs.' },
  amoureux: { endort: 'Cupidon, touche l’épaule des deux amoureux, puis referme les yeux.', dit: 'Les amoureux, ouvrez les yeux et regardez-vous.' },
  voyante: { dit: 'Voyante, ouvre les yeux et choisis un joueur.' },
  carte: { dit: 'Voyante, retiens cette carte et referme les yeux.' },
  loups: { dit: 'Loups-garous, ouvrez les yeux et mettez-vous d’accord sans parler.' },
  sorciere: { endort: 'Loups-garous, refermez les yeux.', dit: 'Sorcière, ouvre les yeux. Tu peux utiliser tes potions.' },
  lever: { dit: 'Le jour se lève. Ouvrez tous les yeux.' },
};

function EnJeu({ p }: { p: Partie }) {
  useEcranAllume();
  const [montre, setMontre] = useState(false);
  const [arret, setArret] = useState(false);
  const [choisi, setChoisi] = useState<string | null>(null);
  const { scores } = local.utiliser();
  const ms = useReste(p.phase === 'debat' ? p.finLe : null, () => sentir('temps'));
  useEffect(() => seTaire, []);
  const tete = (id: string) => p.joueurs.find((j) => j.id === id)!;
  const vivants = enJeu(p);
  const loups = vivants.filter((j) => j.role === 'loup').length;
  const faire = (x: Partie) => { setMontre(false); setChoisi(null); setArret(false); if (x.phase === 'fin') compter(x); garder(x); };
  const quitter = <Rond icone={LogOut} nom="Quitter la partie" onClick={() => setArret(true)} />;
  const cadre = (cle: string, contenu: ReactNode, nuit = false) => <>
    <Etape cle={`${p.tour}/${p.phase}/${cle}`}>{nuit && <span className="nuit" />}{contenu}</Etape>
    <Question ouverte={arret} fermer={() => setArret(false)} titre="Quitter la partie ?" texte="Elle s’arrête pour tout le monde." action="Quitter" annuler="Rester" faire={() => { seTaire(); setArret(false); garder(null); }} />
  </>;
  const vise = choisi === null ? null : tete(choisi);

  if (p.phase === 'cartes') {
    const j = p.joueurs[p.rang];
    const rang = <Rang>{p.rang + 1}/{p.joueurs.length}</Rang>;
    if (!montre) return cadre(`passe${p.rang}`, <>
      <Nav titre={JEU} versRetour={() => setArret(true)} droite={rang} />
      <GrandeTete qui={j} titre={`Passe le téléphone à ${j.prenom}`} texte="Les autres, regardez ailleurs."><Bouton onClick={() => setMontre(true)}>C’est moi, {j.prenom}</Bouton></GrandeTete>
    </>);
    return cadre(`carte${p.rang}`, <>
      <Nav titre={j.prenom} versRetour={() => setArret(true)} droite={rang} />
      <CarteSecrete titre={JEU} face={<FaceRole role={j.role} avec={j.role === 'loup' ? p.joueurs.filter((x) => x.role === 'loup' && x !== j) : []} />} boutons={<Bouton onClick={() => faire(carteVue(p))}>C’est bon</Bouton>} />
    </>);
  }

  if (p.phase === 'nuit') return cadre(p.moment, <><Nav titre={`Nuit ${p.tour}`} sansRetour droite={quitter} /><Nuit key={`${p.tour}${p.moment}`} p={p} faire={faire} /></>, true);

  if (p.phase === 'matin' || p.phase === 'tir' || p.phase === 'sortie') {
    const chasseur = p.joueurs.find((j) => j.role === 'chasseur');
    return cadre('', <>
      <Nav titre={p.jour ? `Jour ${p.tour}` : 'Vote'} sansRetour droite={quitter} />
      <Sortie compte={p.reglages.compte} s={{ phase: p.phase, jour: p.jour, sortis: p.sortis.map(tete), tireur: p.tireur ? tete(p.tireur) : null, chasseur, gagnant: p.gagnant, loups, amour: p.amour }}>
        <Bouton onClick={() => faire(apres(p, Date.now()))}>{suiteSortie(p)}</Bouton>
      </Sortie>
    </>);
  }
  if (p.phase === 'chasse' && p.tireur) {
    return cadre('', <>
      <Nav titre={p.jour ? `Jour ${p.tour}` : 'Vote'} sansRetour droite={quitter} />
      <Choisir role="chasseur" titre={`${tete(p.tireur).prenom} vise qui ?`} texte="Le chasseur emporte un joueur avec lui."
        bouton={<Bouton desactive={!vise} onClick={() => faire(tirer(p, choisi!))}><span className="coupe">{vise ? `Tirer sur ${vise.prenom}` : 'Choisis quelqu’un'}</span></Bouton>}>
        <Grille gens={vivants} choisis={choisi ? [choisi] : []} choisir={setChoisi} />
      </Choisir>
    </>);
  }
  if (p.phase === 'debat') {
    return cadre('', <>
      <Nav titre={`Jour ${p.tour}`} sansRetour droite={quitter} />
      <Chrono ms={ms} total={p.reglages.minutes * 60e3} />
      <p className="sous" style={{ marginTop: 28 }}>{ms ? `${pluriel(vivants.length, 'joueur')}, dont ${pluriel(loups, 'loup')}. Qui ment ?` : 'C’est l’heure. Passez au vote.'}</p>
      <div className="pousse">
        <Bouton genre="sec" icone={Plus} onClick={() => garder(uneMinute(p, Date.now()))}>1 min</Bouton>
        <Bouton onClick={() => faire({ ...p, phase: 'vote' })}>Passer au vote</Bouton>
      </div>
    </>);
  }
  if (p.phase === 'vote') {
    return cadre('', <>
      <Nav titre="Vote" versRetour={() => faire({ ...p, phase: 'debat' })} />
      <Choisir titre="Qui sort ?" texte="Votez à main levée, puis touche son prénom." bouton={<>
        <Bouton desactive={!vise} onClick={() => faire(voter(p, choisi))}><span className="coupe">{vise ? `Faire sortir ${vise.prenom}` : 'Choisis quelqu’un'}</span></Bouton>
        <Bouton genre="sec" onClick={() => faire(voter(p, null))}>Égalité, personne ne sort</Bouton>
      </>}>
        <Grille gens={vivants} choisis={choisi ? [choisi] : []} choisir={setChoisi} />
      </Choisir>
    </>);
  }
  const partir = (vers: string) => { garder(null); aller('/telephone', { remplacer: true, sens: 0 }); aller(vers); };
  return (
    <Etape cle="fin">
      <Fin gagnant={p.gagnant ?? 'personne'} amour={p.amour} compte={p.reglages.compte} joueurs={p.joueurs.map((j) => ({ ...j, score: scores.points[j.prenom] ?? 0 }))}>
        <Bouton onClick={() => { partir('/telephone/loup-garou'); pauseEau(p.reglages.compte); }}>Rejouer</Bouton>
        <div style={{ display: 'flex', gap: 10 }}><Bouton genre="sec serre" onClick={() => partir('/telephone/jeux')}>Changer de jeu</Bouton><Bouton genre="sec serre" onClick={() => partir('/groupe/nouveau')}>Garder le groupe</Bouton></div>
      </Fin>
    </Etape>
  );
}

function Nuit({ p, faire }: { p: Partie; faire: (p: Partie) => void }) {
  const [choisis, setChoisis] = useState<string[]>([]);
  /** La voix annonce la nuit, puis laisse le temps de fermer les yeux. */
  const [lancee, setLancee] = useState(false);
  useEffect(() => { if (!lancee) return; const t = setTimeout(() => faire(suivant(p)), 4500); return () => clearTimeout(t); }, [lancee]); // eslint-disable-line
  const { moment } = p;
  const seul = p.reglages.loups === 1;
  const dit = moment === 'loups' && seul ? 'Loup-garou, ouvre les yeux et choisis ta victime.' : PAROLES[moment].dit;
  const endort = moment === 'sorciere' && seul ? 'Loup-garou, referme les yeux.' : moment === 'lever' ? (enJeu(p).some((j) => j.role === 'sorciere') ? 'Sorcière, referme les yeux.' : seul ? 'Loup-garou, referme les yeux.' : 'Loups-garous, refermez les yeux.')
    : (moment === 'voyante' || moment === 'loups') && p.tour === 1 && p.amour && (moment === 'voyante' || !enJeu(p).some((j) => j.role === 'voyante')) ? 'Les amoureux, refermez les yeux.' : PAROLES[moment].endort;
  // La première phrase part avec le bouton « Lancer la nuit » : sans appui, un téléphone reste muet.
  const lire = () => parler(...(endort ? [endort] : []), dit);
  useEffect(() => { if (moment !== 'fermer') lire(); }, []); // eslint-disable-line
  const voix = <button type="button" className="voix presse" onClick={lire} aria-label={`Répéter : ${endort ? `${endort} ` : ''}${dit}`}><span><Volume2 size={20} strokeWidth={1.8} />{endort ? `${endort} ` : ''}{dit}</span></button>;
  const gens = enJeu(p);
  const tete = (id: string | null | undefined) => p.joueurs.find((j) => j.id === id)!;
  const vise = choisis[0] ? tete(choisis[0]) : null;
  const dort = (icone: typeof Heart, titre: string, texte: string, bouton: string, suite: () => void) => <>
    <div className="grande-tete"><Image icone={icone} taille={120} /><h1 className="h1" style={{ marginTop: 24 }}>{titre}</h1><p className="sous" style={{ maxWidth: 320 }}>{texte}</p>{voix}</div>
    <div className="pousse"><Bouton attend={lancee} onClick={suite}>{bouton}</Bouton></div>
  </>;

  if (moment === 'fermer') return dort(MoonStar, 'Fermez les yeux', 'Pose le téléphone au milieu, le son monté. La voix appelle chaque rôle.', 'Lancer la nuit', () => { parler('La nuit tombe sur le village. Fermez tous les yeux.'); setLancee(true); });
  if (moment === 'amoureux') return dort(Heart, `${et((p.amour ?? []).map((id) => tete(id).prenom))} s’aiment`, 'Cupidon, touche leur épaule, puis referme les yeux.', 'C’est fait', () => faire(suivant(p)));
  if (moment === 'lever') return dort(Sunrise, 'Le jour se lève', 'Ouvrez tous les yeux.', 'Voir qui manque', () => faire(suivant(p)));
  if (moment === 'cupidon') {
    const toucher = (id: string) => setChoisis(choisis.includes(id) ? choisis.filter((x) => x !== id) : [...choisis, id].slice(-2));
    return <Choisir role="cupidon" titre="Qui s’aime ?" texte={voix} bouton={<Bouton desactive={choisis.length < 2} onClick={() => faire(suivant(p, { amour: choisis }))}><span className="coupe">{choisis.length < 2 ? 'Choisis deux joueurs' : `Lier ${et(choisis.map((id) => tete(id).prenom))}`}</span></Bouton>}><Grille gens={gens} choisis={choisis} choisir={toucher} /></Choisir>;
  }
  if (moment === 'voyante') return <Choisir role="voyante" titre="Quelle carte voir ?" texte={voix} bouton={<Bouton desactive={!vise} onClick={() => faire(suivant(p, { vue: choisis[0] }))}><span className="coupe">{vise ? `Voir la carte de ${vise.prenom}` : 'Choisis quelqu’un'}</span></Bouton>}><Grille gens={gens.filter((j) => j.role !== 'voyante')} choisis={choisis} choisir={(id) => setChoisis([id])} /></Choisir>;
  if (moment === 'carte') return <><CarteVue qui={tete(p.vue)} role={tete(p.vue).role} />{voix}<div className="pousse"><Bouton onClick={() => faire(suivant(p, { vue: null }))}>Se rendormir</Bouton></div></>;
  if (moment === 'loups') return <Choisir role="loup" titre="Qui dévorer ?" texte={voix} bouton={<Bouton desactive={!vise} onClick={() => faire(suivant(p, { victime: choisis[0] }))}><span className="coupe">{vise ? `Dévorer ${vise.prenom}` : 'Choisis quelqu’un'}</span></Bouton>}><Grille gens={gens.filter((j) => j.role !== 'loup')} choisis={choisis} choisir={(id) => setChoisis([id])} /></Choisir>;
  return <>
    <div className="puces" style={{ marginTop: 14 }}><Puce role="sorciere" /></div>{voix}
    <Potions victime={p.vie && p.victime ? tete(p.victime) : null} vie={p.vie} mort={p.mort} gens={gens.filter((j) => j.role !== 'sorciere' && !(p.vie && j.id === p.victime))}
      bouton={(sauver, poison) => <Bouton onClick={() => faire(suivant(p, { ...(sauver && { victime: null, vie: false }), ...(poison && { poison, mort: false }) }))}>Se rendormir</Bouton>} />
  </>;
}

/** Ajoute les points de la soirée. Ils repartent à zéro après 12 heures sans jouer. */
function compter(p: Partie) {
  if (p.reglages.compte !== 'points' || !p.gagnant) return;
  const { scores } = local.lire();
  const points = Date.now() - scores.le > 12 * 3600e3 ? {} : { ...scores.points };
  p.joueurs.forEach((j) => { if (aGagne(j, p.gagnant!, p.amour)) points[j.prenom] = (points[j.prenom] ?? 0) + pointsDe(p.gagnant!); });
  local.changer({ scores: { le: Date.now(), points } });
}
