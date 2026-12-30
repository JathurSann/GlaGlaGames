import { DoorOpen, PartyPopper, Pencil, Plus, Smartphone, SquarePlus, Trash2, UserPlus, Users, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import { JEUX, jeuDe, type NomJeu } from '../jeux/catalogue';
import { aller, retour } from '../lib/chemin';
import { compte, garderGroupe, supprimerGroupe } from '../lib/compte';
import { emojiLibre } from '../lib/emojis';
import { local, type Joueur } from '../lib/local';
import { pluriel } from '../lib/regles';
import * as serveur from '../lib/serveur';
import { Avatar, Bloc, Bouton, Champ, Coche, Entete, Etiquette, IconeJeu, Ligne, Nav, Pile, Rond, Titre } from '../ui/base';
import { dire, Feuille } from '../ui/calques';
import { direErreur } from '../ui/erreurs';

/** Crée un salon et l'ouvre. */
export function useCreerSalon() {
  const [attend, setAttend] = useState(false);
  const creer = async (jeu: string = local.lire().jeu) => {
    if (attend) return;
    setAttend(true);
    try { aller(`/salon/${await serveur.creerSalon(jeu)}`); } catch (e) { direErreur(e); } finally { setAttend(false); }
  };
  return { creer, attend };
}

export function Accueil() {
  const { prenom, emoji, groupes, salon, installer } = local.utiliser();
  const installee = matchMedia('(display-mode: standalone)').matches;
  const { profil, etat } = compte.utiliser();
  const { creer, attend } = useCreerSalon();
  const [jeu, setJeu] = useState<NomJeu | null>(null);
  const [vu, setVu] = useState<NomJeu>('Undercover');
  const ouvrir = (n: NomJeu) => { setVu(n); setJeu(n); };
  return (
    <div className="corps onglet large">
      <Entete titre={`Salut ${prenom}`} droite={<button type="button" className="presse" aria-label="Mon profil" onClick={() => aller('/profil', { sens: 0 })}><Avatar emoji={emoji} photo={etat === 'compte' ? profil?.photo : null} taille={44} /></button>} />
      <section className="heros monte">
        <div aria-hidden className="heros-fond heros-icone"><div className="heros-icone" style={{ position: 'static' }}><PartyPopper size={132} strokeWidth={1.4} /></div></div>
        <h2 style={{ fontSize: 34, lineHeight: '38px', fontWeight: 700, letterSpacing: '-.03em' }}>Lance une partie</h2>
        <p style={{ marginTop: 4 }}>Chacun son téléphone, ou un pour tous.</p>
        <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
          <Bouton genre="blanc" attend={attend} onClick={() => void creer()}>Créer un salon</Bouton>
          <Bouton genre="voile" onClick={() => aller('/telephone')}>Un téléphone</Bouton>
        </div>
      </section>
      {salon && (
        <button type="button" className="carte-jeu presse doux monte" style={{ marginTop: 12 }} onClick={() => aller(`/salon/${salon}`)}>
          <span className="rond rose"><DoorOpen size={22} strokeWidth={1.8} /></span><span style={{ flex: 1, fontWeight: 600 }}>Salon {salon}</span><span className="rose">Revenir</span>
        </button>
      )}
      {installer === 'propose' && !installee && (
        <div className="carte-jeu monte" style={{ marginTop: 12, paddingRight: 6 }}>
          <button type="button" style={{ flex: 1, minHeight: 72, display: 'flex', alignItems: 'center', gap: 14 }} onClick={() => { local.changer({ installer: 'vu' }); aller('/installer/accueil'); }}>
            <span className="rond rose"><SquarePlus size={22} strokeWidth={1.8} /></span><span style={{ fontWeight: 600 }}>Garder l’app sous la main</span>
          </button>
          <Rond classe="nu gris" icone={X} taille={20} nom="Ne plus proposer" onClick={() => local.changer({ installer: 'vu' })} />
        </div>
      )}
      {groupes.length > 0 && (
        <>
          <h2 className="h2">Tes groupes</h2>
          <div className="rangee defile">
            {groupes.map((g, i) => (
              <button key={g.id} type="button" className="carte-groupe presse doux monte" style={{ '--i': i + 1 } as object} onClick={() => aller(`/groupe/${g.id}`)}>
                <Pile emojis={g.membres.slice(0, 4).map((m) => m.emoji)} taille={40} />
                <span style={{ display: 'block', marginTop: 10, lineHeight: '21px', fontWeight: 600 }}>{g.nom}</span>
                <span className="gris" style={{ display: 'block', fontSize: 14, lineHeight: '18px' }}>{pluriel(g.membres.length, 'joueur')}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <h2 className="h2">Jeux</h2>
      <div className="grille2">
        {JEUX.map((j) => (
          <div key={j.nom} className="defiler" style={{ display: 'grid' }}>
            <button type="button" className="tuile presse" onClick={() => ouvrir(j.nom)}><IconeJeu nom={j.nom} taille={60} />{j.nom}</button>
          </div>
        ))}
      </div>
      <Feuille ouverte={jeu !== null} fermer={() => setJeu(null)} nom={vu}>
        <div className="sepa" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 18 }}>
          <IconeJeu nom={vu} taille={56} />
          <div><div style={{ fontSize: 19, lineHeight: '24px', fontWeight: 600 }}>{vu}</div><div className="petit">{jeuDe(vu).pitch}{!jeuDe(vu).chemin && ' Bientôt jouable.'}</div></div>
        </div>
        <Ligne icone={Users} onClick={() => { setJeu(null); local.changer({ jeu: vu }); void creer(vu); }}>Créer un salon</Ligne>
        <Ligne icone={Smartphone} onClick={() => { setJeu(null); local.changer({ jeu: vu }); aller('/telephone'); }}>Jouer sur un seul téléphone</Ligne>
      </Feuille>
    </div>
  );
}

export function ListeJeux({ valeur, changer }: { valeur: string; changer: (n: NomJeu) => void }) {
  return (
    <div className="bloc" style={{ marginTop: 14 }} role="radiogroup" aria-label="Jeu">
      {JEUX.map((j) => (
        <button key={j.nom} type="button" role="radio" aria-checked={j.nom === valeur} className="ligne" style={{ minHeight: 84, padding: '0 18px 0 14px', fontSize: 19, letterSpacing: '-.012em', fontWeight: 600 }} onClick={() => changer(j.nom)}>
          <IconeJeu nom={j.nom} taille={56} />
          <span className="fl">{j.nom}{!j.chemin && <span className="petit" style={{ display: 'block', fontWeight: 400 }}>Bientôt jouable</span>}</span><Coche oui={j.nom === valeur} />
        </button>
      ))}
    </div>
  );
}
export function CarteJeu({ nom, changer }: { nom: string; changer?: () => void }) {
  return (
    <button type="button" className="carte-jeu presse doux" onClick={changer}>
      <IconeJeu nom={nom} taille={48} />
      <span style={{ flex: 1 }}><span className="gris" style={{ display: 'block', fontSize: 14, lineHeight: '18px' }}>On joue à</span><span style={{ display: 'block', lineHeight: '22px', fontWeight: 600 }}>{nom}</span></span>
      <span className="rose">Changer</span>
    </button>
  );
}

const MAX = 18;
/** Une ligne de joueur qu'on peut renommer ou retirer. */
function Joueurs({ joueurs, changer }: { joueurs: Joueur[]; changer: (j: Joueur[]) => void }) {
  const [neuf, setNeuf] = useState('');
  const ajouter = () => {
    const n = neuf.trim();
    if (!n) return;
    if (joueurs.some((j) => j.prenom.trim().toLowerCase() === n.toLowerCase())) return dire('Ce prénom est déjà pris', true);
    changer([...joueurs, { prenom: n, emoji: emojiLibre(joueurs.map((j) => j.emoji)) }]);
    setNeuf('');
  };
  return (
    <div className="bloc">
      <AnimatePresence initial={false}>
        {joueurs.map((j, i) => (
          <motion.div key={`${j.emoji}${joueurs.slice(0, i).filter((x) => x.emoji === j.emoji).length}`} className="sepa" style={{ overflow: 'hidden' }} initial={{ height: 0, opacity: 0 }} animate={{ height: 54, opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ type: 'spring', stiffness: 480, damping: 38 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, height: 54, padding: '0 4px 0 16px' }}>
              <Avatar emoji={j.emoji} taille={38} />
              <input aria-label="Prénom" value={j.prenom} maxLength={20} style={{ flex: 1, height: 44 }} onChange={(e) => changer(joueurs.map((x, k) => (k === i ? { ...x, prenom: e.target.value } : x)))} onBlur={(e) => { if (!e.target.value.trim()) changer(joueurs.filter((_, k) => k !== i)); }} />
              <Rond classe="nu gris" icone={X} taille={20} nom={`Retirer ${j.prenom}`} onClick={() => changer(joueurs.filter((_, k) => k !== i))} />
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
      {joueurs.length < MAX && (
        <form className="sepa" style={{ display: 'flex', alignItems: 'center', gap: 12, height: 56, padding: '0 10px 0 16px' }} onSubmit={(e) => { e.preventDefault(); ajouter(); }}>
          <span className="rose" style={{ width: 38, display: 'flex', justifyContent: 'center' }}><UserPlus size={22} strokeWidth={1.8} /></span>
          <input aria-label="Ajouter un prénom" placeholder="Ajouter un prénom" value={neuf} maxLength={20} enterKeyHint="done" autoComplete="off" style={{ flex: 1, height: 44 }} onChange={(e) => setNeuf(e.target.value)} />
          <button type="submit" className="rond presse" aria-label="Ajouter" style={{ width: 36, height: 36, background: neuf.trim() ? 'var(--fuchsia)' : undefined }}><Plus size={20} strokeWidth={2.2} /></button>
        </form>
      )}
    </div>
  );
}

export function Telephone() {
  const l = local.utiliser();
  const [bientot, setBientot] = useState(false);
  const joueurs = l.joueurs.length ? l.joueurs : [{ prenom: l.prenom, emoji: l.emoji }];
  const { min: enSalon, minSeul, chemin: ecrans } = jeuDe(l.jeu);
  const min = minSeul ?? enSalon;
  const manque = min - joueurs.length;
  const changer = (j: Joueur[]) => local.changer({ joueurs: j });
  return (
    <div className="corps">
      <Nav titre="Un seul téléphone" droite={joueurs.length > 1 ? <Rond icone={Users} nom="Enregistrer ce groupe" onClick={() => aller('/groupe/nouveau')} /> : undefined} />
      <Etiquette>{pluriel(joueurs.length, 'joueur')}</Etiquette>
      <Joueurs joueurs={joueurs} changer={changer} />
      <div style={{ marginTop: 12 }}><CarteJeu nom={l.jeu} changer={() => aller('/telephone/jeux')} /></div>
      <div className="pousse">
        {manque > 0 && <p className="petit" style={{ textAlign: 'center' }}>Il faut être {min} pour jouer à {l.jeu}{minSeul ? ', avec quelqu’un qui raconte' : ''}.</p>}
        <Bouton desactive={manque > 0} onClick={() => (ecrans ? aller(`/telephone/${ecrans}`) : setBientot(true))}>{manque > 0 ? `Il manque ${pluriel(manque, 'joueur')}` : 'Lancer la partie'}</Bouton>
        {(l.partie || l.partiePurple || l.partieLoup || l.partieAmbiance) && <Bouton genre="sec" onClick={() => aller(`/telephone/${l.partieLoup ? 'loup-garou/' : l.partiePurple ? 'purple/' : l.partieAmbiance ? `${l.partieAmbiance.jeu}/` : ''}partie`)}>Reprendre la partie</Bouton>}
      </div>
      <Bientot jeu={l.jeu} ouvert={bientot} fermer={() => setBientot(false)} />
    </div>
  );
}
export function TelephoneJeux() {
  const [jeu, setJeu] = useState<NomJeu>(local.lire().jeu);
  return (
    <div className="corps">
      <Nav titre="Choisir un jeu" versRetour="/telephone" />
      <ListeJeux valeur={jeu} changer={setJeu} />
      <div className="pousse"><Bouton onClick={() => { local.changer({ jeu }); retour('/telephone'); }}>Choisir ce jeu</Bouton></div>
    </div>
  );
}
/** Tant qu'aucun jeu n'est prêt, « Lancer la partie » le dit clairement. */
export function Bientot({ jeu, ouvert, fermer }: { jeu: string; ouvert: boolean; fermer: () => void }) {
  return (
    <Feuille ouverte={ouvert} fermer={fermer} nom={`${jeu} arrive bientôt`} annuler="D’accord">
      <div style={{ padding: '26px 22px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <IconeJeu nom={jeu} taille={72} />
        <div style={{ marginTop: 16, fontSize: 21, lineHeight: '26px', fontWeight: 600 }}>{jeu} arrive bientôt</div>
        <p className="gris" style={{ marginTop: 6, textWrap: 'balance' }}>Tout est prêt pour se réunir. La partie se lancera ici dès que le jeu sera fini.</p>
      </div>
    </Feuille>
  );
}

export function GroupeCreer() {
  const l = local.utiliser();
  const [nom, setNom] = useState('');
  const membres = l.joueurs.filter((j) => j.prenom.trim());
  const enregistrer = (e: FormEvent) => {
    e.preventDefault();
    if (!nom.trim()) return;
    garderGroupe({ id: crypto.randomUUID(), nom: nom.trim(), membres });
    dire('Groupe enregistré');
    const proposer = local.lire().installer !== 'vu' && !matchMedia('(display-mode: standalone)').matches;
    if (proposer) local.changer({ installer: 'vu' });
    aller(proposer ? '/installer/accueil' : '/', { remplacer: true });
  };
  return (
    <form className="corps" onSubmit={enregistrer}>
      <Nav versRetour="/telephone" />
      <motion.div style={{ display: 'flex', justifyContent: 'center', marginTop: 18 }} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 16 }}>
        <Pile emojis={membres.slice(0, 6).map((m) => m.emoji)} taille={64} sur="var(--fond)" />
      </motion.div>
      <div style={{ margin: '12px 0 26px' }}><Titre sous="Tu la retrouveras à l’accueil pour la prochaine soirée.">Garde cette bande</Titre></div>
      <Champ icone={Users} nom="Nom du groupe" valeur={nom} changer={setNom} maxLength={30} autoComplete="off" />
      <div className="pousse"><Bouton type="submit" desactive={!nom.trim() || !membres.length}>Enregistrer le groupe</Bouton><Bouton genre="sec" onClick={() => retour('/')}>Pas maintenant</Bouton></div>
    </form>
  );
}

export function UnGroupe({ id }: { id: string }) {
  const l = local.utiliser();
  const [g] = useState(() => l.groupes.find((x) => x.id === id));
  const actuel = l.groupes.find((x) => x.id === id) ?? g;
  const { creer, attend } = useCreerSalon();
  const [feuille, setFeuille] = useState<'nom' | 'membre' | 'supprimer' | null>(null);
  const [texte, setTexte] = useState('');
  if (!actuel) return <div className="corps"><Nav titre="Groupe" /><p className="sous" style={{ marginTop: 60 }}>Ce groupe n’existe plus.</p></div>;
  const ouvrir = (f: 'nom' | 'membre') => { setTexte(f === 'nom' ? actuel.nom : ''); setFeuille(f); };
  const valider = (e: FormEvent) => {
    e.preventDefault();
    const t = texte.trim();
    if (!t) return;
    if (feuille === 'nom') garderGroupe({ ...actuel, nom: t });
    else if (actuel.membres.some((m) => m.prenom.toLowerCase() === t.toLowerCase())) return dire('Ce prénom est déjà pris', true);
    else garderGroupe({ ...actuel, membres: [...actuel.membres, { prenom: t, emoji: emojiLibre(actuel.membres.map((m) => m.emoji)) }] });
    setFeuille(null);
  };
  return (
    <div className="corps">
      <Nav titre={actuel.nom} droite={<Rond icone={Pencil} nom="Renommer le groupe" onClick={() => ouvrir('nom')} />} />
      <Etiquette>{pluriel(actuel.membres.length, 'joueur')}</Etiquette>
      <Bloc>
        {actuel.membres.map((m) => (
          <div key={m.prenom} className="sepa" style={{ display: 'flex', alignItems: 'center', gap: 12, height: 54, padding: '0 4px 0 16px' }}>
            <Avatar emoji={m.emoji} taille={38} /><span style={{ flex: 1 }}>{m.prenom}</span>
            {m.prenom === l.prenom ? <span className="gris" style={{ paddingRight: 12 }}>Toi</span>
              : <Rond classe="nu gris" icone={X} taille={20} nom={`Retirer ${m.prenom}`} onClick={() => garderGroupe({ ...actuel, membres: actuel.membres.filter((x) => x !== m) })} />}
          </div>
        ))}
      </Bloc>
      <div style={{ height: 12 }} />
      <Bloc>
        {actuel.membres.length < MAX && <Ligne icone={UserPlus} onClick={() => ouvrir('membre')}>Ajouter quelqu’un</Ligne>}
        <Ligne icone={Trash2} danger onClick={() => setFeuille('supprimer')}>Supprimer le groupe</Ligne>
      </Bloc>
      <div className="pousse">
        <Bouton attend={attend} onClick={() => void creer()}>Créer un salon</Bouton>
        <Bouton genre="sec" onClick={() => { local.changer({ joueurs: actuel.membres }); aller('/telephone'); }}>Jouer sur un téléphone</Bouton>
      </div>
      <Feuille ouverte={feuille === 'nom' || feuille === 'membre'} fermer={() => setFeuille(null)} nom={feuille === 'nom' ? 'Renommer le groupe' : 'Ajouter quelqu’un'}>
        <form style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }} onSubmit={valider}>
          <div style={{ '--bloc': 'var(--gris)' } as object}><Champ icone={feuille === 'nom' ? Users : UserPlus} nom={feuille === 'nom' ? 'Nom du groupe' : 'Son prénom'} valeur={texte} changer={setTexte} maxLength={feuille === 'nom' ? 30 : 20} autoComplete="off" autoFocus /></div>
          <Bouton type="submit" desactive={!texte.trim()}>{feuille === 'nom' ? 'Renommer' : 'Ajouter'}</Bouton>
        </form>
      </Feuille>
      <Feuille ouverte={feuille === 'supprimer'} fermer={() => setFeuille(null)} nom="Supprimer le groupe ?">
        <Ligne icone={Trash2} danger onClick={() => { setFeuille(null); retour('/'); supprimerGroupe(id); }}>Supprimer « {actuel.nom} »</Ligne>
      </Feuille>
    </div>
  );
}

