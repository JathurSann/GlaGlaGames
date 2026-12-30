import { Heart, Layers, LogOut, Medal, MoonStar, Plus, Sunrise, Timer, Volume2 } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { aller, chemin } from '../../lib/chemin';
import { local } from '../../lib/local';
import { pluriel } from '../../lib/regles';
import { sentir } from '../../lib/sensations';
import { Bloc, Bouton, Nav, Rond } from '../../ui/base';
import { commencerEau, pauseEau } from '../undercover/eau';
import { CarteSecrete, Chrono, Etape, GrandeTete, Question, Rang, Temps, useEcranAllume, useReste } from '../undercover/pieces';
import { AU_MILIEU, Fiche, Lire, Raconte, ToutesLesCartes } from './narrateur';
import { ferme, finale, jour as dits, ouvre, type Contexte } from './phrases';
import { CarteVue, Choisir, et, FaceRole, Fin, Grille, Image, JEU, Mairie, MAIRE, Options, Potions, Puce, Repere, ROLES, Sortie, suiteSortie, Voler } from './pieces';
import { aGagne, apres, auMilieu, carteVue, distribuer, elire, enJeu, loupsConnus, MIN, oblige, pointsDe, precedent, suivant, tirer, uneMinute, voler, voter, type Partie, type Role } from './regles';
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
  // Une partie commencée avant le narrateur et le maire n'a pas ces champs.
  const p = useMemo(() => garde && { ...garde, narrateur: garde.narrateur ?? null, milieu: garde.milieu ?? [], maire: garde.maire ?? null }, [garde]);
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
  const { scores } = local.utiliser();
  const ms = useReste(p.phase === 'debat' ? p.finLe : null, () => sentir('temps'));
  useEffect(() => seTaire, []);
  const tete = (id: string) => p.joueurs.find((j) => j.id === id)!;
  const vivants = enJeu(p);
  const loups = loupsConnus(p);
  const conte = !!p.narrateur;
  const faire = (x: Partie) => { setMontre(false); setChoisi(null); setArret(false); setAnnonce(p.phase === 'succession' && x.maire ? tete(x.maire).prenom : null); if (x.phase === 'fin') compter(x); garder(x); };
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

  if (p.phase === 'nuit') return cadre(p.moment, <Nuit key={`${p.tour}${p.moment}`} p={p} faire={faire} haut={haut(`Nuit ${p.tour}`)} annonce={annonce} />, true);
  const titreJour = p.jour || p.phase === 'debat' || p.phase === 'election' || p.phase === 'mairie' ? `Jour ${p.tour}` : 'Vote';

  if (p.phase === 'matin' || p.phase === 'tir' || p.phase === 'sortie') {
    const chasseur = p.joueurs.find((j) => j.role === 'chasseur');
    const maire = p.maire && tete(p.maire).sorti ? 'suite' : p.reglages.maire && !p.maire ? 'elire' : null;
    if (conte) {
      const q = p.sortis.map(tete);
      const phrase = p.phase === 'matin' ? dits.matin(q, false) : p.phase === 'tir' ? dits.tir(chasseur?.prenom ?? 'Le chasseur', q) : dits.sortie(q);
      return raconte(titreJour, p.phase === 'matin' ? 'jour' : p.phase === 'tir' ? 'chasseur' : 'sortie', [phrase, ...(p.gagnant ? [finale(p.gagnant, (p.amour ?? []).map((id) => tete(id).prenom))] : [])],
        q.length > 0 && <Fiche gens={q} titre={`${et(q.map((j) => j.prenom))} ${q.length > 1 ? 'sortent' : 'sort'}`} texte={p.amour && q.length > 1 && p.amour.every((id) => q.some((j) => j.id === id)) ? 'Cupidon les avait liés' : p.reglages.compte === 'gorgees' ? (q.length > 1 ? '1 gorgée chacun, tout de suite' : '1 gorgée, tout de suite') : q.map((j) => ROLES[j.role].nom).join(', ')} />,
        <Bouton onClick={() => faire(apres(p, Date.now()))}>{p.gagnant ? 'Voir le résultat' : 'Phrase suivante'}</Bouton>);
    }
    return cadre('', <>
      {haut(titreJour)}
      <Sortie compte={p.reglages.compte} s={{ phase: p.phase, jour: p.jour, sortis: p.sortis.map(tete), tireur: p.tireur ? tete(p.tireur) : null, chasseur, gagnant: p.gagnant, loups, amour: p.amour }}>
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
  if (p.phase === 'debat') {
    if (conte) return raconte(titreJour, 'debat', [ms ? dits.debat(p.reglages.minutes) : 'C’est l’heure. On passe au vote.'], <div className="fiche"><Bloc><div className="ligne"><Timer className="rose" size={24} strokeWidth={1.8} /><span className="fl temps-lu"><Temps ms={ms} /></span><button type="button" className="bouton sec presse" style={{ flex: 'none', width: 'auto', minHeight: 44, padding: '0 18px' }} onClick={() => garder(uneMinute(p, Date.now()))}><span><Plus size={18} strokeWidth={1.8} />1 min</span></button></div></Bloc></div>, <Bouton onClick={() => faire({ ...p, phase: 'vote' })}>Passer au vote</Bouton>);
    return cadre('', <>
      {haut(titreJour)}
      <Chrono ms={ms} total={p.reglages.minutes * 60e3} />
      <p className="sous" style={{ marginTop: 28 }}>{ms ? `${pluriel(vivants.length, 'joueur')}, dont ${loups === null ? 'des loups' : pluriel(loups, 'loup')}.${p.maire ? ` Maire : ${tete(p.maire).prenom}.` : ''} Qui ment ?` : 'C’est l’heure. Passez au vote.'}</p>
      <div className="pousse">
        <Bouton genre="sec" icone={Plus} onClick={() => garder(uneMinute(p, Date.now()))}>1 min</Bouton>
        <Bouton onClick={() => faire({ ...p, phase: 'vote' })}>Passer au vote</Bouton>
      </div>
    </>);
  }
  if (p.phase === 'vote') {
    const maire = p.maire ? tete(p.maire).prenom : '';
    const aide = maire ? `La voix de ${maire} compte double, et tranche en cas d’égalité. Touche la personne qui sort.` : 'Touche la personne qui a le plus de voix.';
    const personne = <Bouton genre="sec" onClick={() => faire(voter(p, null))}>{maire ? 'Personne ne sort' : 'Égalité, personne ne sort'}</Bouton>;
    if (conte) return cadre('', <Raconte titre="Vote" quitter={() => setArret(true)} voirCartes={() => setToutes(true)} moment="vote" textes={[dits.vote(false)]} petit boutons={<><Bouton desactive={!vise} onClick={() => faire(voter(p, choisi))}><span className="coupe">{vise ? `Faire sortir ${vise.prenom}` : 'Touche un prénom'}</span></Bouton>{personne}</>}>
      <p className="petit" style={{ margin: '12px 0' }}>{aide}</p><Grille gens={vivants} choisis={choisi ? [choisi] : []} marques={p.maire ? { [p.maire]: MAIRE } : {}} choisir={setChoisi} /></Raconte>);
    return cadre('', <>
      <Nav titre="Vote" versRetour={() => faire({ ...p, phase: 'debat' })} />
      <Choisir titre="Qui sort ?" texte={maire ? `Votez à main levée. La voix de ${maire} compte double, et tranche en cas d’égalité.` : 'Votez à main levée, puis touche son prénom.'} bouton={<>
        <Bouton desactive={!vise} onClick={() => faire(voter(p, choisi))}><span className="coupe">{vise ? `Faire sortir ${vise.prenom}` : 'Choisis quelqu’un'}</span></Bouton>
        {personne}
      </>}>
        <Grille gens={vivants} choisis={choisi ? [choisi] : []} marques={p.maire ? { [p.maire]: MAIRE } : {}} choisir={setChoisi} />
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
  const role = (moment === 'loups' ? 'loup' : moment === 'carte' ? 'voyante' : moment) as Role;
  const acteurs = moment === 'amoureux' ? (p.amour ?? []).map(tete) : gens.filter((j) => j.role === role);
  const vides = (moment === 'cupidon' || moment === 'voyante' || moment === 'sorciere') && auMilieu(p, moment) || moment === 'amoureux' && !p.amour;
  const c: Contexte = { tour: p.tour, seul: p.reglages.loups === 1, fille: p.milieu.includes('fille') || gens.some((j) => j.role === 'fille'), voix: !conteur };
  const avant = moment === 'carte' ? undefined : precedent(p);
  const endort = avant && avant !== 'fermer' && avant !== 'carte' ? ferme(avant, c) : '';
  const dit = moment === 'carte' ? '' : ouvre(moment, c);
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
  const choisir = (titre: string, aide: string, bouton: string | null, action: () => void, tetes: typeof gens, deux = false) => {
    const grille = <Grille gens={tetes} choisis={choisis} choisir={(id) => setChoisis(!deux ? [id] : choisis.includes(id) ? choisis.filter((x) => x !== id) : [...choisis, id].slice(-2))} />;
    const valider = <Bouton desactive={!bouton} onClick={action}><span className="coupe">{bouton ?? (conteur ? (deux ? 'Touche deux prénoms' : 'Touche un prénom') : deux ? 'Choisis deux joueurs' : 'Choisis quelqu’un')}</span></Bouton>;
    if (!conteur) return <>{haut}<Choisir role={role} titre={titre} texte={voix} bouton={valider}>{grille}</Choisir></>;
    return <>{haut}{puces(role === 'loup' && pluriel ? <Repere icone={ROLES.loup.icone}>Loups-garous</Repere> : <Puce role={role} />)}<Lire petit textes={textes} /><p className="petit" style={{ margin: '12px 0' }}>{noms} {aide}</p>{grille}<div className="pousse colle">{valider}</div></>;
  };

  if (conteur && (moment === 'fermer' || moment === 'lever' || moment === 'amoureux' || vides)) return <>{haut}
    {puces(moment === 'amoureux' ? <Repere icone={Heart}>Les amoureux</Repere> : vides ? <Puce role={role} /> : <Repere icone={moment === 'lever' ? Sunrise : MoonStar}>{moment === 'lever' ? 'Le matin' : 'Le village'}</Repere>)}
    <Lire textes={textes} />
    {vides ? <Fiche {...AU_MILIEU} {...(moment === 'amoureux' && { icone: Heart, titre: 'Personne n’est amoureux', texte: 'Lis quand même et attends dix secondes, pour ne rien dévoiler.' })} />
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
  if (moment === 'voleur') return <>{haut}{conteur ? <><Lire petit textes={textes} /><p className="petit" style={{ marginTop: 8 }}>Tourne l’écran vers {noms}, sans un mot.</p></> : voix}<Voler cartes={p.milieu} oblige={oblige(p)} choisir={(k) => faire(voler(p, k))} /></>;
  if (moment === 'cupidon') return choisir('Qui s’aime ?', `${montre} deux joueurs du doigt.`, choisis.length < 2 ? null : `Lier ${et(choisis.map((id) => tete(id).prenom))}`, () => faire(suivant(p, { amour: choisis })), gens, true);
  if (moment === 'voyante') return choisir('Quelle carte voir ?', `${montre} quelqu’un du doigt.`, vise && `${conteur ? 'Montrer' : 'Voir'} la carte de ${vise.prenom}`, () => faire(suivant(p, { vue: choisis[0] })), gens.filter((j) => j.role !== 'voyante'));
  if (moment === 'carte') return <>{haut}<CarteVue qui={tete(p.vue)} role={tete(p.vue).role} /><p className="sous" style={{ marginTop: 20 }}>{conteur ? `Tourne l’écran vers ${noms}, sans un mot. Continue quand c’est vu.` : 'Retiens cette carte, puis referme les yeux.'}</p><div className="pousse"><Bouton onClick={() => faire(suivant(p, { vue: null }))}>{conteur ? 'C’est vu' : 'Se rendormir'}</Bouton></div></>;
  if (moment === 'loups') return choisir('Qui dévorer ?', `${montre} leur victime du doigt.`.replace('montre leur', 'montre sa'), vise && (conteur ? `C’est ${vise.prenom}` : `Dévorer ${vise.prenom}`), () => faire(suivant(p, { victime: choisis[0] })), gens.filter((j) => j.role !== 'loup'));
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
