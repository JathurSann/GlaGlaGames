import { ArrowDown, ArrowUp, CircleHelp, Equal, Gauge, Hand, Layers, LogOut, Minus, Plus, Share, Spade, Trophy, type LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { local } from '../../lib/local';
import { pluriel } from '../../lib/regles';
import { sentir } from '../../lib/sensations';
import { Avatar, Bascule, Bloc, Bouton, Etiquette, IconeJeu, Nav, Rond, Segments, useCompteur } from '../../ui/base';
import { dire } from '../../ui/calques';
import { Etape, type Tete } from '../undercover/pieces';
import { couleur, gagnants, nomCarte, peutPasser, possible, regler, REGLAGES, rouge, signe, suivant, type Annonce, type JoueurPurple, type Reglages, type Table } from './regles';

// ------------------------------------------------------------- Cartes
const FORMES = [
  'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5',
  'M2.7 10.3a2.41 2.41 0 0 0 0 3.41l7.59 7.59a2.41 2.41 0 0 0 3.41 0l7.59-7.59a2.41 2.41 0 0 0 0-3.41L13.7 2.71a2.41 2.41 0 0 0-3.41 0Z',
  'M2 14.499a5.5 5.5 0 0 0 9.591 3.675.6.6 0 0 1 .818.001A5.5 5.5 0 0 0 22 14.5c0-2.29-1.5-4-3-5.5l-5.492-5.312a2 2 0 0 0-3-.02L5 8.999c-1.5 1.5-3 3.2-3 5.5M12 18v4',
  'M17.28 9.05a5.5 5.5 0 1 0-10.56 0A5.5 5.5 0 1 0 12 17.66a5.5 5.5 0 1 0 5.28-8.6ZM12 17.66V22',
];
const Forme = ({ n }: { n: number }) => <svg className="forme" aria-hidden viewBox="0 0 24 24"><path d={FORMES[n]} /></svg>;

function Pile({ pile, ratees }: { pile: number[]; ratees: number }) {
  const n = pile.length;
  return (
    <div className="table-cartes" style={{ '--n': Math.max(1, n - 1) } as CSSProperties}>
      <AnimatePresence>
        {n === 0 && <motion.div key="dos" className="carte-jouer dos" exit={{ opacity: 0 }} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}><Spade strokeWidth={1.4} /></motion.div>}
        {pile.map((c, i) => (
          <motion.div key={c} role="img" aria-label={nomCarte(c)} className="carte-jouer" data-rouge={rouge(c) || undefined} data-ratee={i >= n - ratees || undefined}
            style={{ '--k': i - (n - 1) / 2, zIndex: i } as CSSProperties}
            initial={{ y: -70, rotateY: 95, opacity: 0 }} animate={{ y: 0, rotateY: 0, opacity: 1 }} exit={{ y: 60, opacity: 0, transition: { duration: 0.18 } }}
            transition={{ type: 'spring', stiffness: 330, damping: 24, delay: i && i === n - 1 && couleur(pile[i - 1]) !== couleur(c) ? 0.06 : 0 }}>
            <span className="coin">{signe(c)}<Forme n={couleur(c)} /></span><Forme n={couleur(c)} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

// ------------------------------------------------------------- La partie
const de = (prenom: string) => (/^[aeiouyàâéèêëîïôûh]/i.test(prenom) ? `d’${prenom}` : `de ${prenom}`);
const liste = (t: string[]) => (t.length < 2 ? t.join('') : `${t.slice(0, -1).join(', ')} et ${t.at(-1)}`);
const vues = (p: Table) => liste(p.pile.slice(-p.dernieres).map(nomCarte));

/** Ce qui vient de se passer, dit à la personne qui regarde ce téléphone. `moi` est null sur un téléphone partagé, `tenu` : ce téléphone joue. */
function message(p: Table, moi: string | null, tenu: boolean) {
  const partage = moi === null;
  const nom = (id: string | null) => p.joueurs.find((j) => j.id === id)?.prenom ?? '';
  const n = pluriel(p.pile.length, 'carte');
  const a = nom(p.auteur);
  const ici = p.joueur === moi;
  switch (p.evenement) {
    case 'bien': return p.auteur === moi ? `Bien vu, ${vues(p)}.` : `${a} a dit ${p.annonce}. Bien vu, ${vues(p)}.`;
    case 'passe': return p.auteur === moi ? `Tu as passé ${n} à ${nom(p.joueur)}.` : ici || partage ? `${a} te passe ${n}. À toi de continuer.` : `${a} a passé ${n} à ${nom(p.joueur)}.`;
    case 'absent': return p.auteur === moi ? 'Ton tour est passé, tu n’as pas joué.' : `Le tour ${de(a)} est passé.`;
    case 'depart': return `${a} a quitté la partie.`;
    default: return tenu ? 'Quelle sera la prochaine carte ? Purple, c’est une rouge et une noire.' : `${nom(p.joueur)} réfléchit…`;
  }
}
export type Action = Annonce | 'passer' | 'continuer';
/** `ici` : c'est ce téléphone qui joue. `moi` : ma place, null sur un seul téléphone. */
export function Jeu({ p, ici, moi, tete, faire, quitter }: { p: Table; ici: boolean; moi: string | null; tete: (id: string) => Tete; faire: (a: Action) => void; quitter: () => void }) {
  const amoi = p.joueur === moi;
  const partage = moi === null;
  const j = tete(p.joueur);
  const n = p.pile.length;
  const gorgees = p.reglages.compte === 'gorgees';
  const manque = p.reglages.seuil - p.serie;
  const apres = suivant(p);
  const peut = peutPasser(p);

  // Un double appui ne joue qu'une fois.
  const depuis = useRef(0);
  const coup = useRef(p.coup);
  if (coup.current !== p.coup) { coup.current = p.coup; depuis.current = Date.now(); }
  const jouer = (a: Action) => () => { if (Date.now() - depuis.current > 420) faire(a); };
  useEffect(() => {
    if (p.phase === 'rate' && ici) sentir('erreur');
    else if (p.evenement === 'bien' && ici) sentir('emoji');
    else if (amoi && p.coup > 1) sentir('arrivee');
  }, [p.coup]); // eslint-disable-line

  const la = p.joueurs.filter((x) => !x.parti);
  const place = (id: string) => la.findIndex((x) => x.id === id);
  const tours = moi !== null && place(moi) >= 0 ? (place(moi) - place(p.joueur) + la.length) % la.length : 0;
  const tuile = (a: Annonce, texte: string, formes: ReactNode) => <button type="button" className="annonce presse" data-annonce={a} disabled={!possible(p, a)} onClick={jouer(a)}><span>{formes}</span>{texte}</button>;
  const cout = n * (p.doublee ? 2 : 1);
  return (
    <Etape cle="jeu">
      <header className="nav">
        <span className="reste" role="img" aria-label={pluriel(p.reste_cartes, 'carte') + ' à retourner'}><Layers size={20} strokeWidth={1.8} />{p.reste_cartes}</span>
        <div className="nav-titre">Purple</div>
        <span className="reste" style={{ justifyContent: 'flex-end' }}><Rond icone={LogOut} nom="Quitter la partie" onClick={quitter} /></span>
      </header>
      <div className="tour">
        <motion.div key={p.joueur} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 20 }}><Avatar emoji={j.emoji} photo={j.photo} taille={54} /></motion.div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1>{amoi ? 'À toi de jouer' : ici ? `Au tour ${de(j.prenom)}` : `${j.prenom} joue`}</h1>
          <p>{ici && !amoi && !partage ? `${j.prenom} joue sur ton téléphone` : n ? `${pluriel(n, 'carte')} sur la table` : 'La table est vide'}</p>
        </div>
        <span className="serie" role="img" aria-label={`${Math.min(p.serie, p.reglages.seuil)} sur ${p.reglages.seuil} pour pouvoir passer`}>{Array.from({ length: p.reglages.seuil }, (_, k) => <i key={k} data-oui={k < p.serie || undefined} />)}</span>
      </div>
      <Pile pile={p.pile} ratees={p.phase === 'rate' ? p.dernieres : 0} />
      {p.phase === 'rate' ? (
        <>
          <motion.div aria-live="polite" className="rate" initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 18, delay: 0.25 }}>
            <h2>{amoi ? `Tu ${gorgees ? 'bois' : 'perds'}` : `${j.prenom} ${gorgees ? 'boit' : 'perd'}`} {pluriel(p.peine, gorgees ? 'gorgée' : 'point')}</h2>
            <p>{p.doublee ? `Même valeur, ça compte double : ${pluriel(n, 'carte')} sur la table.` : `Raté, ${vues(p)}. ${n > p.dernieres ? `Il y a ${n} cartes sur la table.` : p.dernieres > 1 ? 'Deux cartes, deux fois la même couleur.' : 'C’était la première carte.'}`}{cout > p.reglages.max && ` Le maximum est à ${p.reglages.max}.`}</p>
          </motion.div>
          <div className="pousse">{ici ? <Bouton onClick={jouer('continuer')}>{!p.reste_cartes ? 'Voir le résultat' : apres === moi ? 'À toi de jouer' : `Au tour ${de(tete(apres).prenom)}`}</Bouton>
            : <p className="gris" style={{ minHeight: 50, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{!p.reste_cartes ? 'Le résultat arrive' : apres === moi ? 'C’est bientôt à toi' : `Bientôt au tour ${de(tete(apres).prenom)}`}</p>}</div>
        </>
      ) : (
        <>
          <p className="sous message" aria-live="polite">{message(p, moi, ici)}</p>
          {ici ? (
            <div className="pousse annonces">
              <div>{tuile('rouge', 'Rouge', <Forme n={0} />)}{tuile('noir', 'Noir', <Forme n={2} />)}{tuile('purple', 'Purple', <><Forme n={0} /><Forme n={2} /></>)}</div>
              <div><Bouton genre="sec" icone={ArrowUp} desactive={!possible(p, 'plus')} onClick={jouer('plus')}>Plus</Bouton><Bouton genre="sec" icone={ArrowDown} desactive={!possible(p, 'moins')} onClick={jouer('moins')}>Moins</Bouton></div>
              {/* Les prénoms longs doivent tenir sur une ligne. */}
              <Bouton genre={peut ? 'serre' : 'sec serre'} desactive={!peut} onClick={jouer('passer')}><span className="coupe">{peut ? `Passer les cartes à ${apres === moi ? 'toi' : tete(apres).prenom}` : `Encore ${manque > 1 ? `${manque} bonnes réponses` : '1 bonne réponse'} pour passer`}</span></Bouton>
            </div>
          ) : (
            <div className="pousse"><div className="bloc suite">
              <div style={{ fontWeight: 600, textAlign: 'center' }}>{tours === 1 ? 'Tu joues juste après' : `Tu joues dans ${tours} tours`}</div>
              <div className="places" style={{ gridTemplateColumns: `repeat(${Math.min(6, la.length)}, minmax(0, 1fr))` }}>
                {la.map((x) => <div key={x.id} className="place" data-joue={x.id === p.joueur || undefined}><Avatar emoji={x.emoji} photo={tete(x.id).photo} taille={42} /><span className="nom"><span>{x.prenom}</span></span></div>)}
              </div>
            </div></div>
          )}
        </>
      )}
    </Etape>
  );
}

// ------------------------------------------------------------- Règles et réglages
function Regles({ fermer }: { fermer: () => void }) {
  const ligne = (icones: ReactNode, titre: string, texte: string) => (
    <div className="sepa" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 18px 13px' }}><span className="vignette">{icones}</span><div><div style={{ lineHeight: '22px', fontWeight: 600 }}>{titre}</div><div className="petit" style={{ marginTop: 1 }}>{texte}</div></div></div>
  );
  return (
    <Etape cle="regles">
      <Nav titre="Les règles" versRetour={fermer} />
      <Etiquette>Ce que tu peux annoncer</Etiquette>
      <Bloc>
        {ligne(<><Forme n={0} /><Forme n={2} /></>, 'Rouge ou noir', 'La couleur de la prochaine carte.')}
        {ligne(<span className="rose-fonce"><Forme n={0} /><Forme n={2} /></span>, 'Purple', 'Deux cartes, une rouge et une noire.')}
        {ligne(<><ArrowUp size={20} strokeWidth={2.4} /><ArrowDown size={20} strokeWidth={2.4} /></>, 'Plus ou moins', 'L’as est la plus haute carte.')}
      </Bloc>
      <Etiquette>La partie</Etiquette>
      <ol className="bloc">
        {['Si tu trouves, la carte reste sur la table et tu continues.', 'Après 3 bonnes réponses, tu peux passer toute la pile au joueur suivant.', 'Si tu te trompes, tu bois une gorgée par carte sur la table, la dernière comprise.', 'Plus ou moins, et c’est la même valeur ? Raté, et ça compte double.', 'À la fin des 52 cartes, la victoire va à qui en a trouvé le plus.'].map((t, i) => (
          <li key={t} className="sepa" style={{ display: 'flex', gap: 14, padding: '11px 18px 12px', fontSize: 16, lineHeight: '21px' }}><span className="rose" style={{ width: 12, fontWeight: 600 }}>{i + 1}</span><span style={{ flex: 1 }}>{t}</span></li>
        ))}
      </ol>
      <div className="pousse"><Bouton onClick={fermer}>J’ai compris</Bouton></div>
    </Etape>
  );
}

function Compteur({ icone: I, children, valeur, quoi, bas, haut, changer }: { icone: LucideIcon; children: ReactNode; valeur: number; quoi: string; bas: boolean; haut: boolean; changer: (sens: 1 | -1) => void }) {
  return (
    <div className="ligne"><I size={22} strokeWidth={1.8} /><span className="fl">{children}</span><span className="gris">{valeur}</span>
      <span className="compteur"><button type="button" className="presse" aria-label={`${quoi} : moins`} disabled={bas} onClick={() => changer(-1)}><Minus size={18} /></button><button type="button" className="presse" aria-label={`${quoi} : plus`} disabled={haut} onClick={() => changer(1)}><Plus size={18} /></button></span>
    </div>
  );
}
export function Options({ n, versRetour, lancer, attend }: { n: number; versRetour: string; lancer: (r: Reglages) => void; attend?: boolean }) {
  const l = local.utiliser();
  const [regles, setRegles] = useState(false);
  const r = regler({ ...REGLAGES, compte: l.sansAlcool ? 'points' : 'gorgees', ...l.purple });
  const changer = (x: Partial<Reglages>) => local.changer({ purple: regler({ ...r, ...x }) });
  if (regles) return <Regles fermer={() => setRegles(false)} />;
  const gorgees = r.compte === 'gorgees';
  return (
    <Etape cle="options">
      <Nav titre="Purple" versRetour={versRetour} droite={<Rond icone={CircleHelp} nom="Règles du jeu" onClick={() => setRegles(true)} />} />
      <div style={{ marginTop: 'min(28px, 3vh)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}><IconeJeu nom="Purple" taille={84} /><h1 style={{ fontSize: 28, lineHeight: '34px', fontWeight: 600, letterSpacing: '-.02em' }}>Vous êtes {n}</h1></div>
      <p className="sous" style={{ width: 320, maxWidth: '100%', margin: '4px auto 6px' }}>Devine la prochaine carte. Plus la pile monte, plus l’erreur coûte cher.</p>
      <Etiquette>Règles</Etiquette>
      <Bloc>
        <Compteur icone={Hand} valeur={r.seuil} quoi="Bonnes réponses pour passer" bas={r.seuil <= 2} haut={r.seuil >= 5} changer={(s) => changer({ seuil: r.seuil + s })}>Passer après</Compteur>
        <Compteur icone={Gauge} valeur={r.max} quoi="Maximum" bas={r.max <= 5} haut={r.max >= 20} changer={(s) => changer({ max: r.max + 5 * s })}>Maximum</Compteur>
        <Bascule icone={Equal} oui={r.double} changer={(double) => changer({ double })}>Même valeur, ça double</Bascule>
      </Bloc>
      <p className="note" style={{ textWrap: 'balance' }}>On peut passer après {r.seuil} bonnes réponses. Une erreur coûte {r.max} {gorgees ? 'gorgées' : 'points'} au plus.</p>
      <Etiquette>On compte</Etiquette>
      <Segments choix={[['gorgees', 'Des gorgées'], ['points', 'Des points']]} valeur={r.compte} changer={(compte) => changer({ compte })} />
      <p className="note">{gorgees ? 'L’abus d’alcool est dangereux pour la santé.' : 'Personne ne boit, une erreur fait perdre des points.'}</p>
      <div className="pousse colle"><Bouton attend={attend} onClick={() => lancer(r)}>Retourner la première carte</Bouton></div>
    </Etape>
  );
}

// ------------------------------------------------------------- Fin
/** `profil` : points gagnés, null si la partie ne compte pas, undefined sur un seul téléphone. */
export function Fin({ joueurs, compte, profil, tete, children }: { joueurs: JoueurPurple[]; compte: Reglages['compte']; profil?: number | null; tete: (id: string) => Tete; children: ReactNode }) {
  useEffect(() => {
    // Première partie finie : l'accueil proposera d'ajouter l'app à l'écran d'accueil.
    if (local.lire().installer === 'non') local.changer({ installer: 'propose' });
    sentir('succes');
  }, []);
  const g = gagnants(joueurs);
  const max = g[0]?.trouvees ?? 0;
  const gorgees = compte === 'gorgees';
  const points = Math.round(useCompteur(profil ?? 0));
  const titre = !g.length ? 'Partie terminée' : g.length > 3 ? `${g.length} personnes ont gagné` : `${liste(g.map((j) => j.prenom))} ${g.length > 1 ? 'ont' : 'a'} gagné`;
  const sous = !g.length ? 'Personne n’a trouvé de carte.' : gorgees ? `Avec ${pluriel(max, 'carte')} trouvée${max > 1 ? 's' : ''}` : `Avec ${pluriel(max, 'point')}`;
  const t = Math.min(84, Math.floor(320 / (Math.max(1, g.length) * 0.8 + 0.2)));
  const partager = async () => {
    const text = `Purple : ${titre}. ${sous}.`;
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); dire('Résultat copié'); } } catch (e) { if ((e as Error).name !== 'AbortError') dire('Le résultat n’a pas pu être copié', true); }
  };
  return (
    <>
      <Nav titre="Fin de partie" sansRetour droite={<Rond icone={Share} nom="Partager le résultat" onClick={() => void partager()} />} />
      <div className="pile" style={{ marginTop: 14, justifyContent: 'center', '--t': `${t}px`, '--sur': 'var(--fond)' } as CSSProperties}>
        {g.map((j, i) => <motion.span key={j.id} style={{ display: 'flex' }} initial={{ y: 40, scale: 0.4, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 14, delay: 0.15 + i * 0.09 }}><Avatar emoji={j.emoji} photo={tete(j.id).photo} taille={t} /></motion.span>)}
      </div>
      <h1 className="h1" style={{ margin: '10px 0 4px' }}>{titre}</h1>
      <p style={{ marginBottom: 16, textAlign: 'center' }}>{sous}</p>
      <Bloc>
        {[...joueurs].sort((a, b) => +a.parti - +b.parti || b.trouvees - a.trouvees).map((j) => (
          <div key={j.id} className="ligne classement" style={{ fontWeight: g.includes(j) ? 600 : 400, opacity: j.parti ? 0.5 : 1 }}>
            <Avatar emoji={j.emoji} photo={tete(j.id).photo} taille={34} /><span className="fl">{j.prenom}</span><span>{pluriel(j.trouvees, gorgees ? 'carte' : 'point')}</span>
            {gorgees && <span className="gris" style={{ width: 92, textAlign: 'right', fontWeight: 400 }}>{pluriel(j.gorgees, 'gorgée')}</span>}
          </div>
        ))}
      </Bloc>
      {profil === null && <p className="note">Tout le monde n’a pas joué : cette partie ne compte pas pour ton profil.</p>}
      {typeof profil === 'number' && <><div style={{ height: 12 }} /><Bloc><div className="ligne"><span className="rond rose" style={{ width: 36, height: 36 }}><Trophy size={19} strokeWidth={1.8} /></span><span className="fl">Sur ton profil</span><span className="gris">+{points} points</span></div></Bloc></>}
      <div className="pousse colle" style={{ gap: 10 }}>{children}</div>
    </>
  );
}
