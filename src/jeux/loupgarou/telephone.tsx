import { Bird, Heart, Layers, LogOut, Medal, MoonStar, Plus, Sunrise, Timer, Volume2 } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { aller, chemin } from '../../lib/chemin';
import { local } from '../../lib/local';
import { pluriel } from '../../lib/regles';
import { sentir } from '../../lib/sensations';
import { Bloc, Bouton, Nav, Rond } from '../../ui/base';
import { commencerEau, pauseEau } from '../undercover/eau';
import { CarteSecrete, Chrono, Etape, GrandeTete, Question, Rang, Temps, useEcranAllume, useReste } from '../undercover/pieces';
import { AU_MILIEU, Fiche, Lire, Raconte, ToutesLesCartes } from './narrateur';
import { ferme, finale, jour as dits, ouvre, sansMarque, type Contexte } from './phrases';
import { CarteVue, Choisir, Croasse, et, FaceRole, Fin, Flair, Grille, Image, JEU, Mairie, MAIRE, Options, Potions, Puce, Repere, Retourner, ROLES, Sortie, suiteSortie, Voler } from './pieces';
import { aGagne, apres, auMilieu, boucDe, carteVue, completer, designer as laisserVoter, distribuer, elire, enJeu, estLoup, gracie, loupsConnus, MIN, oblige, payer, pointsDe, precedent, sent, suivant, tirer, uneMinute, voler, votants, voter, type Partie, type Role } from './regles';
import { parler, seTaire } from './voix';

const ICI = '/telephone/loup-garou/partie';
const garder = (partieLoup: Partie | null) => local.changer({ partieLoup });

export function OptionsTelephone() {
  const { joueurs } = local.utiliser();
  const assez = joueurs.length >= MIN;
  useEffect(() => { if (!assez) aller('/telephone', { remplacer: true, sens: -1 }); }, [assez]);
  if (!assez) return null;
  return <Options voix total={joueurs.length} narrateurs={joueurs.map((j) => ({ ...j, id: j.prenom }))} versRetour="/telephone" lancer={(r) => { commencerEau(r.compte); local.changer({ partieLoup: distribuer(joueurs, r), partie: null, partiePurple: null, partieAmbiance: null }); aller(ICI, { remplacer: true }); }} />;
}

export function PartieTelephone() {
  const garde = local.utiliser().partieLoup;
  // Une partie commencée avant l'arrivée de nouveaux rôles n'a pas tous les champs.
  const p = useMemo(() => garde && completer(garde), [garde]);
  // Au départ de l'écran, la partie peut déjà être effacée : on garde la dernière pour l'animation.
  const [derniere, setDerniere] = useState(p);
  useEffect(() => { if (p) setDerniere(p); else if (chemin.lire().chemin === ICI) aller('/telephone', { remplacer: true, sens: -1 }); }, [p]);
  const vue = p ?? derniere;
  return vue && <EnJeu p={vue} />;
}

function EnJeu({ p }: { p: Partie }) {
  useEcranAllume();
  const [montre, setMontre] = useState(false);
  const [arret, setArret] = useState(false);
  const [toutes, setToutes] = useState(false);
  /** Le nouveau maire, à annoncer par le narrateur avec la phrase d'après. */
  const [annonce, setAnnonce] = useState<string | null>(null);
  const [choisi, setChoisi] = useState<string | null>(null);
  const [plusieurs, setPlusieurs] = useState<string[]>([]);
  const { scores } = local.utiliser();
  const ms = useReste(p.phase === 'debat' ? p.finLe : null, () => sentir('temps'));
  useEffect(() => seTaire, []);
  const tete = (id: string) => p.joueurs.find((j) => j.id === id)!;
  const vivants = enJeu(p);
  const loups = loupsConnus(p);
  const conte = !!p.narrateur;
  const faire = (x: Partie) => { setMontre(false); setChoisi(null); setPlusieurs([]); setArret(false); setAnnonce(p.phase === 'succession' && x.maire ? tete(x.maire).prenom : null); if (x.phase === 'fin') compter(x); garder(x); };
  const voirCartes = <Rond icone={Layers} nom="Toutes les cartes" onClick={() => setToutes(true)} />;
  /** Avec un narrateur, le bouton de droite montre toutes les cartes et celui de gauche arrête la partie. */
  const haut = (titre: string) => (conte ? <Nav titre={titre} versRetour={() => setArret(true)} droite={voirCartes} /> : <Nav titre={titre} sansRetour droite={quitter} />);
  const raconte = (titre: string, moment: Parameters<typeof Raconte>[0]['moment'], textes: string[], dessous: ReactNode, boutons: ReactNode, petit?: boolean) =>
    cadre('', <Raconte titre={titre} quitter={() => setArret(true)} voirCartes={() => setToutes(true)} moment={moment} textes={[...(annonce ? [dits.mairie(annonce)] : []), ...textes]} petit={petit} boutons={boutons}>{dessous}</Raconte>);
  const quitter = <Rond icone={LogOut} nom="Quitter la partie" onClick={() => setArret(true)} />;
  const cadre = (cle: string, contenu: ReactNode, nuit = false) => <>
    <Etape cle={`${p.tour}/${p.phase}/${cle}`}>{nuit && <span className="nuit" />}{contenu}</Etape>
    <Question ouverte={arret} fermer={() => setArret(false)} titre="Quitter la partie ?" texte="Elle s’arrête pour tout le monde." action="Quitter" annuler="Rester" faire={() => { seTaire(); setArret(false); garder(null); }} />
    {conte && <ToutesLesCartes ouverte={toutes} fermer={() => setToutes(false)} joueurs={p.joueurs} amour={p.amour} maire={p.maire} milieu={p.milieu} />}
  </>;
  const vise = choisi === null ? null : tete(choisi);
  /** Pour la dernière phrase : les amoureux, ou celui qui gagne seul. */
  const vainqueurs = () => (p.gagnant === 'amoureux' ? (p.amour ?? []).map((id) => tete(id).prenom) : p.joueurs.filter((j) => j.role === p.gagnant).map((j) => j.prenom));
  const electeurs = votants(p);
  const restreint = electeurs.length < vivants.filter((j) => !gracie(p, j)).length ? electeurs.map((j) => j.prenom) : null;
  const plume = p.corbeau && vivants.some((j) => j.id === p.corbeau) ? p.corbeau : null;
  const marques = { ...(p.maire && { [p.maire]: MAIRE }), ...(plume && { [plume]: <Bird role="img" aria-label="Deux voix du corbeau" size={16} strokeWidth={2.2} /> }) };
  const maireVote = !!p.maire && electeurs.some((j) => j.id === p.maire);
  /** Qui vote, qui ne vote pas, et les deux voix du corbeau. */
  const rappel = [!conte && restreint && sansMarque(dits.restreint(restreint)), ...vivants.filter((j) => gracie(p, j)).map((j) => `${j.prenom} ne vote plus.`), plume && `Compte deux voix de plus contre ${tete(plume).prenom}.`].filter(Boolean).join(' ');

  if (p.phase === 'cartes') {
    const j = p.joueurs[p.rang];
    const rang = <Rang>{p.rang + 1}/{p.joueurs.length}</Rang>;
    if (!montre) return cadre(`passe${p.rang}`, <>
      <Nav titre={JEU} versRetour={() => setArret(true)} droite={rang} />
      <GrandeTete qui={j} titre={`Passe le téléphone à ${j.prenom}`} texte="Les autres, regardez ailleurs."><Bouton onClick={() => setMontre(true)}>C’est moi, {j.prenom}</Bouton></GrandeTete>
    </>);
    return cadre(`carte${p.rang}`, <>
      <Nav titre={j.prenom} versRetour={() => setArret(true)} droite={rang} />
      <CarteSecrete titre={JEU} face={<FaceRole role={j.role} avec={estLoup(j.role) ? p.joueurs.filter((x) => estLoup(x.role) && x !== j) : []} />} boutons={<Bouton onClick={() => faire(carteVue(p))}>C’est bon</Bouton>} />
    </>);
  }

  if (p.phase === 'nuit') return cadre(p.moment, <Nuit key={`${p.tour}${p.moment}`} p={p} faire={faire} haut={haut(`Nuit ${p.tour}`)} annonce={annonce} />, true);
  const titreJour = p.jour || p.phase === 'debat' || p.phase === 'election' || p.phase === 'mairie' ? `Jour ${p.tour}` : 'Vote';

  if (p.phase === 'matin' || p.phase === 'tir' || p.phase === 'sortie') {
    const chasseur = p.joueurs.find((j) => j.role === 'chasseur');
    const idiot = p.dit.idiot ? tete(p.dit.idiot) : null;
    const maire = p.maire && tete(p.maire).sorti ? 'suite' : p.bouc ? 'bouc' : p.reglages.maire && !p.maire ? 'elire' : null;
    if (conte) {
      const q = p.sortis.map(tete);
      const colosse = p.dit.colosse && q.find((j) => j.role === 'colosse');
      const phrase = idiot ? dits.idiot(idiot.prenom) : p.phase === 'matin' ? dits.matin(q, false) : p.phase === 'tir' ? dits.tir(chasseur?.prenom ?? 'Le chasseur', q) : dits.sortie(q);
      return raconte(titreJour, p.phase === 'matin' ? 'jour' : p.phase === 'tir' ? 'chasseur' : 'sortie', [p.dit.bouc ? dits.egalite() : '', phrase, colosse ? dits.colosse(colosse.prenom, tete(p.dit.colosse!).prenom) : '', p.dit.memoire ? dits.memoire() : '', ...(p.gagnant ? [finale(p.gagnant, vainqueurs())] : [])],
        idiot ? <Fiche gens={[idiot]} titre={`${idiot.prenom} reste en jeu`} texte="Ne vote plus, et on ne vote plus contre lui" /> : p.tenu && p.phase === 'matin' && !q.length ? <Fiche gens={[tete(p.tenu)]} titre={`${tete(p.tenu).prenom} a tenu bon`} texte="L’ancien résiste à la première attaque. Garde-le pour toi." /> : q.length > 0 && <Fiche gens={q} titre={`${et(q.map((j) => j.prenom))} ${q.length > 1 ? 'sortent' : 'sort'}`} texte={p.amour && q.length > 1 && p.amour.every((id) => q.some((j) => j.id === id)) ? 'Cupidon les avait liés' : p.reglages.compte === 'gorgees' ? (q.length > 1 ? '1 gorgée chacun, tout de suite' : '1 gorgée, tout de suite') : q.map((j) => ROLES[j.role].nom).join(', ')} />,
        <Bouton onClick={() => faire(apres(p, Date.now()))}>{p.gagnant ? 'Voir le résultat' : 'Phrase suivante'}</Bouton>);
    }
    return cadre('', <>
      {haut(titreJour)}
      <Sortie compte={p.reglages.compte} s={{ dit: p.dit, idiot, phase: p.phase, jour: p.jour, sortis: p.sortis.map(tete), tireur: p.tireur ? tete(p.tireur) : null, chasseur, gagnant: p.gagnant, loups, amour: p.amour }}>
        <Bouton onClick={() => faire(apres(p, Date.now()))}>{suiteSortie(p, maire)}</Bouton>
      </Sortie>
    </>);
  }
  /** Le narrateur lit, puis touche la personne que l'on montre du doigt. */
  const designer = (moment: Parameters<typeof Raconte>[0]['moment'], texte: string, aide: string, gens: typeof vivants, verbe: string, choix: (id: string) => void) => raconte(titreJour, moment, [texte], <>
    <p className="petit" style={{ margin: '12px 0' }}>{aide}</p><Grille gens={gens} choisis={choisi ? [choisi] : []} marques={p.maire ? { [p.maire]: MAIRE } : {}} choisir={setChoisi} /></>, <Bouton desactive={!vise} onClick={() => choix(choisi!)}><span className="coupe">{vise ? `${verbe} ${vise.prenom}` : 'Touche un prénom'}</span></Bouton>, true);
  if (p.phase === 'chasse' && p.tireur) {
    if (conte) return designer('chasseur', dits.chasse(tete(p.tireur).prenom), `${tete(p.tireur).prenom} montre quelqu’un du doigt.`, vivants, 'Tirer sur', (id) => faire(tirer(p, id)));
    return cadre('', <>
      {haut(titreJour)}
      <Choisir role="chasseur" titre={`${tete(p.tireur).prenom} vise qui ?`} texte="Le chasseur emporte un joueur avec lui."
        bouton={<Bouton desactive={!vise} onClick={() => faire(tirer(p, choisi!))}><span className="coupe">{vise ? `Tirer sur ${vise.prenom}` : 'Choisis quelqu’un'}</span></Bouton>}>
        <Grille gens={vivants} choisis={choisi ? [choisi] : []} choisir={setChoisi} />
      </Choisir>
    </>);
  }
  if (p.phase === 'election' || p.phase === 'succession') {
    const sort = p.phase === 'succession' ? tete(p.maire!).prenom : '';
    const choix = (id: string) => faire(elire(p, id, Date.now()));
    if (conte) return designer(sort ? 'maire' : 'election', sort ? dits.succession(sort) : dits.election(false), sort ? `${sort} montre quelqu’un du doigt.` : 'Touche la personne élue.', vivants, sort ? 'Choisir' : 'Élire', choix);
    return cadre('', <>
      {haut(titreJour)}
      <Choisir repere={<Repere icone={Medal}>{sort ? 'Maire' : 'Élection du maire'}</Repere>} titre={sort ? 'À qui la mairie ?' : 'Qui pour maire ?'} texte={sort ? `${sort} choisit qui aura la voix double.` : 'Sa voix comptera double. Votez à main levée, puis touche son prénom.'}
        bouton={<Bouton desactive={!vise} onClick={() => choix(choisi!)}><span className="coupe">{vise ? `${sort ? 'Choisir' : 'Élire'} ${vise.prenom}` : 'Choisis quelqu’un'}</span></Bouton>}>
        <Grille gens={vivants} choisis={choisi ? [choisi] : []} choisir={setChoisi} />
      </Choisir>
    </>);
  }
  if (p.phase === 'mairie' && p.maire) {
    const m = tete(p.maire);
    if (conte) return raconte(titreJour, 'election', [dits.mairie(m.prenom)], <Fiche gens={[m]} titre={`${m.prenom}, maire`} texte="Sa voix compte double, et tranche les égalités" />, <Bouton onClick={() => faire(apres(p, Date.now()))}>Phrase suivante</Bouton>);
    return cadre('', <>{haut(titreJour)}<Mairie qui={m}><Bouton onClick={() => faire(apres(p, Date.now()))}>Lancer le débat</Bouton></Mairie></>);
  }
  if (p.phase === 'corbeau' && plume) {
    const v = tete(plume);
    const suite = () => faire(apres(p, Date.now()));
    if (conte) return raconte(titreJour, 'corbeau', [dits.corbeau(v.prenom)], <Fiche gens={[v]} titre={v.prenom} texte="Commence le vote avec deux voix" />, <Bouton onClick={suite}>Phrase suivante</Bouton>);
    return cadre('', <>{haut(titreJour)}<Croasse qui={v}><Bouton onClick={suite}>Lancer le débat</Bouton></Croasse></>);
  }
  if (p.phase === 'bouc' && p.bouc) {
    const nom = tete(p.bouc).prenom;
    const gens = vivants.filter((j) => !gracie(p, j));
    const bouton = <Bouton desactive={!plusieurs.length} onClick={() => faire(laisserVoter(p, plusieurs))}>{plusieurs.length ? `${pluriel(plusieurs.length, 'joueur')} ${plusieurs.length > 1 ? 'voteront' : 'votera'}` : conte ? 'Touche au moins un prénom' : 'Choisis au moins un joueur'}</Bouton>;
    const grille = <Grille gens={gens} choisis={plusieurs} choisir={(id) => setPlusieurs(plusieurs.includes(id) ? plusieurs.filter((x) => x !== id) : [...plusieurs, id])} />;
    if (conte) return raconte('Vote', 'bouc', [dits.bouc(nom)], <><p className="petit" style={{ margin: '12px 0' }}>{nom} te montre qui votera.</p>{grille}</>, bouton, true);
    return cadre('', <>{haut('Vote')}<Choisir role="bouc" titre="Qui votera demain ?" texte={`${nom} choisit qui aura le droit de voter demain.`} bouton={bouton}>{grille}</Choisir></>);
  }
  if (p.phase === 'debat') {
    if (conte) return raconte(titreJour, 'debat', [ms ? dits.debat(p.reglages.minutes) : 'C’est l’heure. On passe au vote.'], <div className="fiche"><Bloc><div className="ligne"><Timer className="rose" size={24} strokeWidth={1.8} /><span className="fl temps-lu"><Temps ms={ms} /></span><button type="button" className="bouton sec presse" style={{ flex: 'none', width: 'auto', minHeight: 44, padding: '0 18px' }} onClick={() => garder(uneMinute(p, Date.now()))}><span><Plus size={18} strokeWidth={1.8} />1 min</span></button></div></Bloc></div>, <Bouton onClick={() => faire({ ...p, phase: 'vote' })}>Passer au vote</Bouton>);
    return cadre('', <>
      {haut(titreJour)}
      <Chrono ms={ms} total={p.reglages.minutes * 60e3} />
      <p className="sous" style={{ marginTop: 28 }}>{ms ? `${pluriel(vivants.length, 'joueur')}, dont ${loups === null ? 'des loups' : pluriel(loups, 'loup')}.${p.maire ? ` Maire : ${tete(p.maire).prenom}.` : ''}${restreint ? ` ${sansMarque(dits.restreint(restreint))}` : ''}${plume ? ` Corbeau : deux voix contre ${tete(plume).prenom}.` : ''} Qui ment ?` : 'C’est l’heure. Passez au vote.'}</p>
      <div className="pousse">
        <Bouton genre="sec" icone={Plus} onClick={() => garder(uneMinute(p, Date.now()))}>1 min</Bouton>
        <Bouton onClick={() => faire({ ...p, phase: 'vote' })}>Passer au vote</Bouton>
      </div>
    </>);
  }
  if (p.phase === 'vote') {
    const maire = p.maire ? tete(p.maire).prenom : '';
    // Un maire que le bouc émissaire a privé de vote tranche quand même une égalité.
    const duMaire = !maire ? '' : [maireVote && `La voix de ${maire} compte double.`, !boucDe(p) && `En cas d’égalité, ${maire} tranche.`].filter(Boolean).join(' ');
    const aide = `${rappel ? `${rappel} ` : ''}${maire ? `${duMaire} Touche la personne qui sort.` : 'Touche la personne qui a le plus de voix.'}`;
    const cibles = vivants.filter((j) => !gracie(p, j));
    const personne = boucDe(p) ? <Bouton genre="sec" onClick={() => faire(payer(p))}>Égalité, le bouc émissaire paie</Bouton> : <Bouton genre="sec" onClick={() => faire(voter(p, null))}>{maire ? 'Personne ne sort' : 'Égalité, personne ne sort'}</Bouton>;
    if (conte) return cadre('', <Raconte titre="Vote" quitter={() => setArret(true)} voirCartes={() => setToutes(true)} moment="vote" textes={[dits.vote(false), restreint ? dits.restreint(restreint) : '']} petit boutons={<><Bouton desactive={!vise} onClick={() => faire(voter(p, choisi))}><span className="coupe">{vise ? `Faire sortir ${vise.prenom}` : 'Touche un prénom'}</span></Bouton>{personne}</>}>
      <p className="petit" style={{ margin: '12px 0' }}>{aide}</p><Grille gens={cibles} choisis={choisi ? [choisi] : []} marques={marques} choisir={setChoisi} /></Raconte>);
    return cadre('', <>
      <Nav titre="Vote" versRetour={() => faire({ ...p, phase: 'debat' })} />
      <Choisir titre="Qui sort ?" texte={`Votez à main levée. ${rappel || (maire ? '' : 'Puis touche son prénom.')}${maire ? ` ${duMaire}` : ''}`.replace(/ +/g, ' ').trim()} bouton={<>
        <Bouton desactive={!vise} onClick={() => faire(voter(p, choisi))}><span className="coupe">{vise ? `Faire sortir ${vise.prenom}` : 'Choisis quelqu’un'}</span></Bouton>
        {personne}
      </>}>
        <Grille gens={cibles} choisis={choisi ? [choisi] : []} marques={marques} choisir={setChoisi} />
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

/** Le temps laissé à un rôle que personne n'a, ou à la voix pour finir sa phrase. */
const ATTENTE = 9000;
function Nuit({ p, faire, haut, annonce }: { p: Partie; faire: (p: Partie) => void; haut: ReactNode; annonce: string | null }) {
  const [choisis, setChoisis] = useState<string[]>([]);
  /** La voix annonce la nuit, puis laisse le temps de fermer les yeux. */
  const [lancee, setLancee] = useState(false);
  const conteur = p.narrateur;
  /** Après les cartes, le téléphone revient au narrateur. */
  const [rendu, setRendu] = useState(!conteur || p.tour > 1);
  const { moment } = p;
  const gens = enJeu(p);
  const tete = (id: string | null | undefined) => p.joueurs.find((j) => j.id === id)!;
  const role = (({ loups: 'loup', carte: 'voyante', flair: 'renard', charmes: 'flute' } as Partial<Record<typeof moment, Role>>)[moment] ?? moment) as Role;
  const acteurs = moment === 'amoureux' ? (p.amour ?? []).map(tete) : moment === 'charmes' ? gens.filter((j) => p.charmes.includes(j.id)) : gens.filter((j) => (moment === 'loups' ? estLoup(j.role) : j.role === role));
  const sansFlair = moment === 'renard' && acteurs.length > 0 && p.uses.includes('renard');
  /** Le premier tour où ce rôle a joué est passé, sa carte est au milieu, ou personne n'est lié : on lit quand même. */
  const vides = !['fermer', 'loups', 'voleur', 'carte', 'flair', 'amoureux', 'charmes', 'lever'].includes(moment) && auMilieu(p, role) || moment === 'amoureux' && !p.amour || moment === 'charmes' && !acteurs.length || sansFlair;
  const c: Contexte = { tour: p.tour, seul: p.reglages.loups === 1, fille: !p.perdu && (p.milieu.includes('fille') || gens.some((j) => j.role === 'fille')), sauvage: p.reglages.sauvage, voix: !conteur };
  const suiteDuRole = moment === 'carte' || moment === 'flair';
  const avant = suiteDuRole ? undefined : precedent(p);
  const endort = avant && avant !== 'fermer' && avant !== 'carte' && avant !== 'flair' ? ferme(avant, c) : '';
  const dit = suiteDuRole ? '' : ouvre(moment, c);
  const textes = [annonce && moment === 'fermer' ? dits.mairie(annonce) : '', endort, dit].filter(Boolean);
  // La première phrase part avec le bouton « Lancer la nuit » : sans appui, un téléphone reste muet.
  const lire = () => { if (!conteur) parler(...textes); };
  const passer = () => faire(suivant(p));
  useEffect(() => { if (moment !== 'fermer') lire(); }, []); // eslint-disable-line
  useEffect(() => { if (!lancee && (!vides || conteur)) return; const t = setTimeout(passer, vides ? ATTENTE + 3000 : 6000); return () => clearTimeout(t); }, [lancee]); // eslint-disable-line
  if (!rendu && conteur) return <><Nav titre={JEU} sansRetour /><GrandeTete qui={conteur} titre={`Rends le téléphone à ${conteur.prenom}`} texte="Tout le monde a vu sa carte. La nuit peut commencer."><Bouton onClick={() => setRendu(true)}>C’est moi, {conteur.prenom}</Bouton></GrandeTete></>;

  const noms = et(acteurs.map((j) => j.prenom));
  const montre = acteurs.length > 1 ? 'te montrent' : 'te montre';
  const voix = <button type="button" className="voix presse" onClick={lire} aria-label={`Répéter : ${textes.join(' ')}`}><span><Volume2 size={20} strokeWidth={1.8} />{textes.join(' ')}</span></button>;
  const vise = choisis[0] ? tete(choisis[0]) : null;
  const puces = (r: ReactNode) => <div className={conteur ? 'repere' : 'puces'} style={{ marginTop: 14 }}>{r}</div>;
  const pluriel = p.reglages.loups > 1;
  /** Un écran où l'on touche quelqu'un : le téléphone passe de main en main, ou le narrateur touche pour les autres. */
  const choisir = (titre: string, aide: string, bouton: string | null, action: () => void, tetes: typeof gens, nb = 1, sinon?: string) => {
    const combien = { 2: 'deux', 3: 'trois' }[nb];
    const grille = <Grille gens={tetes} choisis={choisis} choisir={(id) => setChoisis(nb < 2 ? [id] : choisis.includes(id) ? choisis.filter((x) => x !== id) : [...choisis, id].slice(-nb))} />;
    const valider = <>{sinon && <Bouton genre="sec" onClick={passer}>{sinon}</Bouton>}<Bouton desactive={!bouton} onClick={action}><span className="coupe">{bouton ?? (conteur ? (combien ? `Touche ${combien} prénoms` : 'Touche un prénom') : combien ? `Choisis ${combien} joueurs` : 'Choisis quelqu’un')}</span></Bouton></>;
    if (!conteur) return <>{haut}<Choisir role={role} titre={titre} texte={voix} bouton={valider}>{grille}</Choisir></>;
    return <>{haut}{puces(role === 'loup' && pluriel ? <Repere icone={ROLES.loup.icone}>Loups-garous</Repere> : <Puce role={role} />)}<Lire petit textes={textes} /><p className="petit" style={{ margin: '12px 0' }}>{noms} {aide}</p>{grille}<div className="pousse colle" style={{ gap: 10 }}>{valider}</div></>;
  };

  if (conteur && (moment === 'fermer' || moment === 'lever' || moment === 'amoureux' || moment === 'charmes' || vides)) return <>{haut}
    {puces(moment === 'amoureux' ? <Repere icone={Heart}>Les amoureux</Repere> : moment === 'charmes' ? <Repere icone={ROLES.flute.icone}>Sous le charme</Repere> : vides ? <Puce role={role} /> : <Repere icone={moment === 'lever' ? Sunrise : MoonStar}>{moment === 'lever' ? 'Le matin' : 'Le village'}</Repere>)}
    <Lire textes={textes} />
    {vides ? <Fiche {...AU_MILIEU} {...(moment === 'amoureux' && { icone: Heart, titre: 'Personne n’est amoureux', texte: 'Lis quand même et attends dix secondes, pour ne rien dévoiler.' })} {...(moment === 'charmes' && { icone: ROLES.flute.icone, titre: 'Personne n’est sous le charme', texte: 'Lis quand même et attends dix secondes, pour ne rien dévoiler.' })} {...(sansFlair && { icone: ROLES.renard.icone, titre: noms, texte: 'N’a plus de flair. Lis quand même et attends dix secondes.' })} />
      : moment === 'charmes' ? <Fiche gens={acteurs} titre={`${acteurs.length} sous le charme`} texte={`Touche leur épaule, sans dire leurs prénoms : ${noms}.`} />
      : moment === 'amoureux' && <Fiche gens={acteurs} titre={`${noms} s’aiment`} texte="Touche leur épaule, sans dire leurs prénoms." />}
    <div className="pousse"><Bouton onClick={passer}>Phrase suivante</Bouton></div>
  </>;
  const dort = (icone: typeof Heart, titre: string, texte: string, bouton: string, suite: () => void) => <>{haut}
    <div className="grande-tete"><Image icone={icone} taille={120} /><h1 className="h1" style={{ marginTop: 24 }}>{titre}</h1><p className="sous" style={{ maxWidth: 320 }}>{texte}</p>{voix}</div>
    <div className="pousse"><Bouton attend={lancee} onClick={suite}>{bouton}</Bouton></div>
  </>;
  if (moment === 'fermer') return dort(MoonStar, 'Fermez les yeux', 'Pose le téléphone au milieu, le son monté. La voix appelle chaque rôle.', 'Lancer la nuit', () => { parler(...textes); setLancee(true); });
  if (moment === 'lever') return dort(Sunrise, 'Le jour se lève', 'Ouvrez tous les yeux.', 'Voir qui manque', passer);
  if (vides) return dort(moment === 'amoureux' ? Heart : ROLES[role].icone, 'Gardez les yeux fermés', 'La voix continue toute seule dans quelques secondes.', 'Continuer', passer);
  if (moment === 'amoureux') return dort(Heart, `${noms} s’aiment`, 'Cupidon, touche leur épaule, puis referme les yeux.', 'C’est fait', passer);
  if (moment === 'charmes') return dort(ROLES.flute.icone, 'La flûte joue', 'Ceux que le joueur de flûte a touchés se regardent, puis referment les yeux.', 'C’est fait', passer);
  if (moment === 'voleur') return <>{haut}{conteur ? <><Lire petit textes={textes} /><p className="petit" style={{ marginTop: 8 }}>Tourne l’écran vers {noms}, sans un mot.</p></> : voix}<Voler cartes={p.milieu} oblige={oblige(p)} choisir={(k) => faire(voler(p, k))} /></>;
  if (moment === 'cupidon') return choisir('Qui s’aime ?', `${montre} deux joueurs du doigt.`, choisis.length < 2 ? null : `Lier ${et(choisis.map((id) => tete(id).prenom))}`, () => faire(suivant(p, { amour: choisis })), gens, 2);
  const pas = (r: Role) => gens.filter((j) => j.role !== r);
  if (moment === 'sauvage') return choisir('Qui est ton modèle ?', `${montre} quelqu’un du doigt.`, vise && `Prendre ${vise.prenom}`, () => faire(suivant(p, { modele: choisis[0] })), pas('sauvage'));
  if (moment === 'salvateur') return choisir('Qui protéger ?', `${montre} quelqu’un du doigt.${p.avant ? ` Pas ${tete(p.avant).prenom} : c’était la nuit dernière.` : ''}`, vise && `Protéger ${vise.prenom}`, () => faire(suivant(p, { protege: choisis[0] })), gens.filter((j) => j.id !== p.avant));
  if (moment === 'renard') { const nb = Math.min(3, gens.length - 1); return choisir('Qui flairer ?', `${montre} trois joueurs du doigt, ou fait non de la tête.`, choisis.length < nb ? null : 'Flairer ces trois-là', () => { const q = { ...p, trio: choisis }; faire(suivant(q, { uses: sent(q) ? p.uses : [...p.uses, 'renard'] })); }, pas('renard'), nb, 'Pas cette nuit'); }
  if (moment === 'flair') return <>{haut}<Flair gens={p.trio.map(tete)} oui={sent(p)}>{conteur && <p className="petit" style={{ textAlign: 'center' }}>Tourne l’écran vers {noms}, sans un mot.</p>}<Bouton onClick={passer}>{conteur ? 'C’est vu' : 'Se rendormir'}</Bouton></Flair></>;
  if (moment === 'blanc') { const loups = gens.filter((j) => estLoup(j.role) && j.role !== 'blanc'); return choisir(loups.length ? 'Un loup de trop ?' : 'Plus d’autre loup', loups.length ? `${montre} un loup du doigt, ou fait non de la tête.` : 'est le dernier loup. Attends quelques secondes.', vise && `Faire sortir ${vise.prenom}`, () => faire(suivant(p, { blanc: choisis[0] })), loups, 1, loups.length ? 'Garder la meute' : 'Continuer'); }
  if (moment === 'flute') { const libres = pas('flute').filter((j) => !p.charmes.includes(j.id)); const nb = Math.min(2, libres.length); return choisir('Qui charmer ?', `${montre} deux joueurs du doigt.`, choisis.length < nb ? null : `Charmer ${et(choisis.map((id) => tete(id).prenom))}`, () => faire(suivant(p, { charmes: [...p.charmes, ...choisis] })), libres, nb); }
  if (moment === 'corbeau') return choisir('Sur qui croasser ?', `${montre} quelqu’un du doigt, ou fait non de la tête.`, vise && `Désigner ${vise.prenom}`, () => faire(suivant(p, { corbeau: choisis[0] })), pas('corbeau').filter((j) => !gracie(p, j)), 1, 'Personne cette nuit');
  if (moment === 'singe') {
    const vus = p.retournees.map((id) => ({ id, role: tete(id).role }));
    const pris = vus.some((v) => estLoup(v.role));
    const singe = acteurs[0];
    const bouton = <Bouton genre={vus.length ? undefined : 'sec'} onClick={() => faire(suivant(p, pris ? { pris: singe.id } : {}))}>{pris ? (conteur ? 'Phrase suivante' : 'Se rendormir') : vus.length ? (conteur ? `${noms} s’arrête là` : 'M’arrêter là') : 'Pas cette nuit'}</Bouton>;
    // Chaque carte retournée est gardée tout de suite : fermer l'app ne rend pas la nuit au singe savant.
    const grille = <Retourner gens={pas('singe')} vus={vus} bloque={pris} choisir={(id) => garder({ ...p, retournees: [...p.retournees, id], uses: p.uses.includes('singe') ? p.uses : [...p.uses, 'singe'] })} />;
    if (conteur) return <>{haut}{puces(<Puce role="singe" />)}<Lire petit textes={textes} /><p className="petit" style={{ margin: '12px 0' }}>{pris ? `C’était un loup : ${noms} sortira ce matin.` : `${noms} te montre un joueur : touche-le, puis tourne l’écran.`}</p>{grille}<div className="pousse colle">{bouton}</div></>;
    return <>{haut}<Choisir role="singe" titre={pris ? 'C’était un loup' : vus.length ? 'Une carte de plus ?' : 'Retourner des cartes ?'} texte={pris ? 'Tu sors demain matin. Garde ce que tu as vu pour toi.' : voix} bouton={bouton}>{grille}</Choisir></>;
  }
  if (moment === 'voyante') return choisir('Quelle carte voir ?', `${montre} quelqu’un du doigt.`, vise && `${conteur ? 'Montrer' : 'Voir'} la carte de ${vise.prenom}`, () => faire(suivant(p, { vue: choisis[0] })), gens.filter((j) => j.role !== 'voyante'));
  if (moment === 'carte') return <>{haut}<CarteVue qui={tete(p.vue)} role={tete(p.vue).role} /><p className="sous" style={{ marginTop: 20 }}>{conteur ? `Tourne l’écran vers ${noms}, sans un mot. Continue quand c’est vu.` : 'Retiens cette carte, puis referme les yeux.'}</p><div className="pousse"><Bouton onClick={() => faire(suivant(p, { vue: null }))}>{conteur ? 'C’est vu' : 'Se rendormir'}</Bouton></div></>;
  if (moment === 'loups') return choisir('Qui dévorer ?', `${montre} leur victime du doigt.`.replace('montre leur', 'montre sa'), vise && (conteur ? `C’est ${vise.prenom}` : `Dévorer ${vise.prenom}`), () => faire(suivant(p, { victime: choisis[0] })), gens.filter((j) => !estLoup(j.role)));
  return <>{haut}
    {conteur ? <Lire petit textes={textes} /> : <><div className="puces" style={{ marginTop: 14 }}><Puce role="sorciere" /></div>{voix}</>}
    {conteur && <p className="petit" style={{ marginTop: 8 }}>{noms} te répond par gestes. Montre-lui la victime.</p>}
    <Potions victime={p.vie && p.victime ? tete(p.victime) : null} vie={p.vie} mort={p.mort} gens={gens.filter((j) => j.role !== 'sorciere' && !(p.vie && j.id === p.victime))}
      bouton={(sauver, poison) => <Bouton onClick={() => faire(suivant(p, { ...(sauver && { victime: null, vie: false }), ...(poison && { poison, mort: false }) }))}>{conteur ? 'C’est fait' : 'Se rendormir'}</Bouton>} />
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
