import { Check, Crown, DoorClosed, Flag, Image, Hourglass, ImageOff, LogOut, Share, User, UserPlus, Users, UserX, WifiOff } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { create as creerQr } from 'qrcode';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { aller, adresseSalon, chemin, retour } from '../lib/chemin';
import { emojiLibre } from '../lib/emojis';
import { local } from '../lib/local';
import { nettoyerCode, pluriel } from '../lib/regles';
import { photoMasqueePourMoi, relire, salonEnCours, saluer } from '../lib/salon';
import { sentir } from '../lib/sensations';
import * as serveur from '../lib/serveur';
import { jeuDe, type NomJeu } from '../jeux/catalogue';
import { Alerte, Avatar, Bouton, Champ, Coche, Etiquette, GrilleEmojis, IconeJeu, Ligne, Message, Nav, Pastille, Rond, Titre } from '../ui/base';
import { dire, Feuille } from '../ui/calques';
import { direErreur, texteErreur } from '../ui/erreurs';
import { Bientot, CarteJeu, ListeJeux, useCreerSalon } from './accueil';

function QrSalon({ code }: { code: string }) {
  const { d, n } = useMemo(() => {
    const m = creerQr(adresseSalon(code), { errorCorrectionLevel: 'M' }).modules;
    let trait = '';
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.get(y, x)) trait += `M${x} ${y}h1v1h-1z`;
    return { d: trait, n: m.size };
  }, [code]);
  return <motion.svg role="img" aria-label={`QR code du salon ${code}`} className="qr" viewBox={`-3 -3 ${n + 6} ${n + 6}`} shapeRendering="crispEdges" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 20, delay: 0.08 }}><path d={d} fill="#1D1D1F" /></motion.svg>;
}

/** Les joueurs présents. Un téléphone qui a perdu le réseau passe en gris. */
function Presents({ taille, choisir }: { taille: number; choisir: (p: serveur.Place) => void }) {
  const { salon, presents, bonjours } = salonEnCours.utiliser();
  local.utiliser();
  if (!salon) return null;
  return (
    <section className="bloc" style={{ padding: '16px 8px 18px', marginTop: 12, overflow: 'visible' }} aria-label="Joueurs">
      <h2 style={{ margin: '0 0 14px', fontSize: 19, lineHeight: '23px', fontWeight: 600, letterSpacing: '-.012em', textAlign: 'center' }} aria-live="polite">
        {salon.places.length === 1 ? 'On attend les autres' : `${pluriel(salon.places.length, 'joueur')} sont là`}
      </h2>
      <div className="places">
        <AnimatePresence mode="popLayout" initial={false}>
          {salon.places.map((p) => (
            <motion.div key={p.id} layout style={{ position: 'relative' }} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 22 }}>
              <button type="button" className="place presse" disabled={p.moi} onClick={() => choisir(p)} aria-label={p.moi ? `${p.prenom}, toi` : `${salon.je_suis_hote ? 'Gérer' : 'Voir'} ${p.prenom}`}>
                <Avatar emoji={p.emoji} photo={photoMasqueePourMoi(p) ? null : p.photo} taille={taille} absent={!!presents && p.avec_telephone && !p.moi && !presents.has(p.id)} />
                <span className="nom"><span>{p.prenom}</span>{p.hote && <Crown size={14} className="rose" />}</span>
                <AnimatePresence>
                  {bonjours.filter((b) => b.place === p.id).map((b) => (
                    <motion.i key={b.cle} className="vole" style={{ fontStyle: 'normal' }} initial={{ y: 6, scale: 0.4, opacity: 0 }} animate={{ y: -58, scale: 1.15, opacity: [0, 1, 1, 0], rotate: b.cle % 2 ? 12 : -12, x: b.cle % 2 ? 14 : -14 }} exit={{ opacity: 0 }} transition={{ duration: 1.7, ease: 'easeOut' }}>{b.emoji}</motion.i>
                  ))}
                </AnimatePresence>
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </section>
  );
}

async function partager(code: string) {
  const url = adresseSalon(code);
  try {
    if (navigator.share) await navigator.share({ title: 'GlaGlaGames', text: `Rejoins mon salon ${code} sur GlaGlaGames`, url });
    else { await navigator.clipboard.writeText(url); dire('Lien copié'); }
  } catch (e) {
    if ((e as Error).name !== 'AbortError') dire('Le lien n’a pas pu être copié', true);
  }
}

export function Salon({ code }: { code: string }) {
  const { salon, etat } = salonEnCours.utiliser();
  const [visee, setVisee] = useState<serveur.Place | null>(null);
  const [gardee, setGardee] = useState<serveur.Place | null>(null);
  const [feuille, setFeuille] = useState<'ajouter' | 'bientot' | 'quitter' | null>(null);
  const choisir = (p: serveur.Place) => { setGardee(p); setVisee(p); };
  const agir = (f: () => Promise<unknown>) => { setVisee(null); setFeuille(null); f().then(() => relire(), direErreur); };
  const quitter = () => { setFeuille(null); const id = salon?.id; local.changer({ salon: '' }); aller('/', { remplacer: true, sens: -1 }); if (id) serveur.quitterSalon(id).catch(() => {}); };

  if (etat === 'parti') return <SalonQuitte />;
  if (!salon) return <div className="corps"><Nav titre="Salon" versRetour="/" />{etat === 'perdu' ? <Perdu /> : <span className="tourne" style={{ position: 'static', margin: '34vh auto 0', width: 30, height: 30 }} />}</div>;

  const hote = salon.places.find((p) => p.hote);
  const { min, chemin: ecrans } = jeuDe(salon.jeu);
  const manque = min - salon.places.length;
  const masquee = gardee ? photoMasqueePourMoi(gardee) : false;
  return (
    <div className="corps">
      {salon.je_suis_hote ? (
        <>
          <Nav titre="Salon" versRetour={() => setFeuille('quitter')} droite={<Rond icone={Share} nom="Envoyer le lien" onClick={() => void partager(code)} />} />
          <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <QrSalon code={code} />
            <h1 className="code" aria-label={`Code ${code}`}>{[...code].map((c, i) => <motion.span key={i} initial={{ y: 22, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 18, delay: 0.16 + i * 0.05 }}>{c}</motion.span>)}</h1>
          </div>
          <div style={{ marginTop: 16 }}><CarteJeu nom={salon.jeu} changer={() => aller(`/salon/${code}/jeux`)} /></div>
          <Presents taille={56} choisir={choisir} />
          <div className="pousse">
            {manque > 0 && <p className="sous" style={{ margin: 0 }}>Il faut être {min} pour jouer à {salon.jeu}.</p>}
            <div style={{ display: 'flex', gap: 12 }}>
              <Rond icone={UserPlus} classe="moyen" nom="Ajouter quelqu’un sans téléphone" onClick={() => setFeuille('ajouter')} />
              <Bouton genre={manque > 0 ? 'sec' : ''} desactive={manque > 0} onClick={() => (ecrans ? aller(`/salon/${code}/${ecrans}`) : setFeuille('bientot'))}>{manque > 0 ? `Il manque ${pluriel(manque, 'joueur')}` : 'Lancer la partie'}</Bouton>
            </div>
          </div>
        </>
      ) : (
        <>
          <Nav titre={`Salon ${code}`} sansRetour droite={<Rond icone={LogOut} nom="Quitter le salon" onClick={() => setFeuille('quitter')} />} />
          <div style={{ margin: '20px 0 4px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <motion.div key={salon.jeu} initial={{ rotate: -14, scale: 0.7, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 15 }}><IconeJeu nom={salon.jeu} taille={104} /></motion.div>
            <h1 className="h1" style={{ marginTop: 18 }}>{salon.jeu}</h1>
            <p className="sous" style={{ width: 300 }}>{hote && !salon.hote_absent ? `${hote.prenom} lance la partie quand tout le monde est là.` : 'L’hôte ne répond plus.'}</p>
            {salon.hote_absent && <button type="button" className="lien" onClick={() => agir(async () => { if (await serveur.reprendreHote(salon.id)) dire('Tu es l’hôte maintenant'); })}>Devenir l’hôte</button>}
          </div>
          <Presents taille={60} choisir={choisir} />
          <div className="pousse" style={{ gap: 0, paddingTop: 0 }}>
            <Etiquette>Dis bonjour</Etiquette>
            <div className="emojis-bonjour" role="group" aria-label="Envoyer un emoji">{['👋', '😂', '🔥', '🍻', '❤️'].map((e) => <button key={e} type="button" className="presse" aria-label={`Envoyer ${e}`} onClick={() => saluer(e)}>{e}</button>)}</div>
          </div>
        </>
      )}

      <Feuille ouverte={visee !== null} fermer={() => setVisee(null)} nom={gardee?.prenom ?? ''}>
        {gardee && (
          <>
            <div className="sepa" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 18 }}>
              <Avatar emoji={gardee.emoji} photo={masquee ? null : gardee.photo} taille={56} />
              <div><div style={{ fontSize: 19, lineHeight: '24px', fontWeight: 600 }}>{gardee.prenom}</div><div className="petit">{gardee.avec_telephone ? 'Sur son téléphone' : 'Sans téléphone, tu lui passes le tien'}</div></div>
            </div>
            {salon.je_suis_hote && gardee.avec_telephone && <Ligne icone={Crown} onClick={() => agir(() => serveur.donnerHote(gardee.id))}>Donner le rôle d’hôte</Ligne>}
            {salon.je_suis_hote && (gardee.photo || gardee.photo_masquee) && <Ligne icone={gardee.photo_masquee ? Image : ImageOff} onClick={() => agir(() => serveur.masquerPhoto(gardee.id, !gardee.photo_masquee))}>{gardee.photo_masquee ? 'Remontrer sa photo à tous' : 'Masquer sa photo pour tous'}</Ligne>}
            {!salon.je_suis_hote && gardee.photo && <Ligne icone={masquee ? Image : ImageOff} onClick={() => { setVisee(null); local.changer((l) => ({ photosMasquees: masquee ? l.photosMasquees.filter((x) => x !== gardee.photo) : [...l.photosMasquees, gardee.photo!] })); }}>{masquee ? 'Remontrer sa photo' : 'Masquer sa photo pour moi'}</Ligne>}
            {gardee.avec_telephone && <Ligne icone={Flag} danger={!salon.je_suis_hote} onClick={() => { setVisee(null); aller(`/salon/${code}/signaler/${gardee.id}`); }}>Signaler</Ligne>}
            {salon.je_suis_hote && <Ligne icone={UserX} danger onClick={() => agir(() => serveur.retirerPlace(gardee.id))}>Retirer du salon</Ligne>}
            {!salon.je_suis_hote && !gardee.avec_telephone && <p className="gris" style={{ padding: 18 }}>L’hôte lui passe son téléphone à son tour.</p>}
          </>
        )}
      </Feuille>
      <Ajouter ouvert={feuille === 'ajouter'} fermer={() => setFeuille(null)} salon={salon} />
      <Bientot jeu={salon.jeu} ouvert={feuille === 'bientot'} fermer={() => setFeuille(null)} />
      <Feuille ouverte={feuille === 'quitter'} fermer={() => setFeuille(null)} nom="Quitter le salon ?" annuler="Rester">
        {salon.je_suis_hote && <p className="gris sepa" style={{ padding: '16px 18px', textAlign: 'center' }}>{salon.places.some((p) => p.avec_telephone && !p.moi) ? 'Quelqu’un d’autre deviendra l’hôte.' : 'Le salon fermera et son code ne marchera plus.'}</p>}
        <Ligne icone={LogOut} danger onClick={quitter}>Quitter le salon</Ligne>
      </Feuille>
      <FeuillePerdue />
    </div>
  );
}
/** Le réseau est tombé pendant qu'on était dans le salon ou dans une partie. */
export function FeuillePerdue() {
  const { etat } = salonEnCours.utiliser();
  return (
    <Feuille ouverte={etat === 'perdu'} fermer={() => void relire()} nom="Connexion perdue" annuler="Réessayer">
      <div style={{ padding: '24px 22px 0', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <WifiOff size={44} strokeWidth={1.5} className="rose" />
        <h2 style={{ marginTop: 12, fontSize: 21, lineHeight: '26px', fontWeight: 600 }}>Connexion perdue</h2>
        <p className="gris" style={{ margin: '4px 0 18px' }}>Ta place est gardée. Tu reviens dès que le réseau est là.</p>
      </div>
      <Ligne onClick={() => aller('/telephone')}><span className="rose" style={{ display: 'block', textAlign: 'center' }}>Jouer sur un seul téléphone</span></Ligne>
    </Feuille>
  );
}
export const SalonQuitte = () => <Message symbole={<Pastille icone={DoorClosed} />} titre="Tu n’es plus dans ce salon" boutons={<><CreerMien /><Bouton genre="sec" onClick={() => aller('/rejoindre', { remplacer: true, sens: 0 })}>Entrer un code</Bouton></>}>Il est fermé, ou l’hôte t’a retiré.</Message>;
function CreerMien() {
  const { creer, attend } = useCreerSalon();
  return <Bouton attend={attend} onClick={() => void creer()}>Créer mon salon</Bouton>;
}
/** Le salon n'a jamais pu s'ouvrir : l'écran entier le dit. */
export const Perdu = () => (
  <Message symbole={<Pastille icone={WifiOff} />} titre="Connexion perdue" boutons={<><Bouton onClick={() => void relire()}>Réessayer</Bouton><Bouton genre="sec" onClick={() => aller('/telephone')}>Jouer sur un seul téléphone</Bouton></>}>Ta place est gardée. Tu reviens dès que le réseau est là.</Message>
);

function Ajouter({ ouvert, fermer, salon }: { ouvert: boolean; fermer: () => void; salon: serveur.Salon }) {
  const [prenom, setPrenom] = useState('');
  const [erreur, setErreur] = useState('');
  const [attend, setAttend] = useState(false);
  useEffect(() => { if (ouvert) { setPrenom(''); setErreur(''); } }, [ouvert]);
  const ajouter = async (e: FormEvent) => {
    e.preventDefault();
    if (!prenom.trim() || attend) return;
    setAttend(true);
    try {
      const r = await serveur.ajouterPlace(salon.id, prenom.trim(), emojiLibre(salon.places.map((p) => p.emoji)));
      if (r === 'ok') { fermer(); void relire(); } else setErreur(r === 'plein' ? 'Le salon est complet.' : 'Ce prénom est déjà pris.');
    } catch (x) { setErreur(texteErreur(x)); } finally { setAttend(false); }
  };
  return (
    <Feuille ouverte={ouvert} fermer={fermer} nom="Quelqu’un sans téléphone ?">
      <form style={{ padding: '22px 18px 18px' }} onSubmit={(e) => void ajouter(e)}>
        <h2 style={{ fontSize: 21, lineHeight: '26px', fontWeight: 600, textAlign: 'center' }}>Quelqu’un sans téléphone ?</h2>
        <p className="gris" style={{ margin: '6px 0 18px', textAlign: 'center' }}>Tu lui passeras le tien à son tour.</p>
        <div style={{ '--bloc': 'var(--gris)' } as object}><Champ icone={User} nom="Son prénom" valeur={prenom} changer={setPrenom} maxLength={20} autoComplete="off" /></div>
        <Alerte>{erreur}</Alerte>
        <div style={{ marginTop: 12, display: 'flex' }}><Bouton type="submit" attend={attend} desactive={!prenom.trim()}>Ajouter au salon</Bouton></div>
      </form>
    </Feuille>
  );
}

export function SalonJeux({ code }: { code: string }) {
  const { salon } = salonEnCours.utiliser();
  const [choisi, setChoisi] = useState<NomJeu | null>(null);
  const jeu = choisi ?? salon?.jeu ?? '';
  return (
    <div className="corps">
      <Nav titre="Choisir un jeu" versRetour={`/salon/${code}`} />
      <ListeJeux valeur={jeu} changer={setChoisi} />
      <div className="pousse"><Bouton desactive={!salon} onClick={() => {
        if (salon && choisi && choisi !== salon.jeu) { 
          local.changer({ jeu: choisi });
          // Affiché tout de suite : sur un réseau lent, « Lancer la partie » ouvrirait sinon l'ancien jeu.
          salonEnCours.changer({ salon: { ...salon, jeu: choisi } });
          serveur.choisirJeu(salon.id, choisi).then(relire, (e) => { direErreur(e); void relire(); });
        }
        retour(`/salon/${code}`);
      }}>Choisir ce jeu</Bouton></div>
    </div>
  );
}

const MOTIFS = ['Sa photo est choquante', 'Son prénom est insultant', 'Ce n’est pas sa photo', 'Autre chose'];
export function Signaler({ code, place }: { code: string; place: string }) {
  const { salon } = salonEnCours.utiliser();
  const trouve = salon?.places.find((p) => p.id === place);
  const [garde, setGarde] = useState(trouve);
  useEffect(() => { if (trouve) setGarde(trouve); }, [trouve]);
  const [motif, setMotif] = useState(MOTIFS[0]);
  const [envoye, setEnvoye] = useState(false);
  const [attend, setAttend] = useState(false);
  if (envoye) {
    return <Message symbole={<Pastille icone={Check} />} titre="C’est envoyé" boutons={<Bouton onClick={() => retour(`/salon/${code}`)}>Revenir au salon</Bouton>}>{garde?.photo ? 'Sa photo est masquée sur ton téléphone.' : 'Merci, on regarde ça.'}</Message>;
  }
  const envoyer = async () => {
    setAttend(true);
    try {
      await serveur.signaler(place, motif);
      if (garde?.photo) local.changer((l) => ({ photosMasquees: [...new Set([...l.photosMasquees, garde.photo!])] }));
      setEnvoye(true);
    } catch (e) { direErreur(e); } finally { setAttend(false); }
  };
  return (
    <div className="corps">
      <Nav titre="Signaler" versRetour={`/salon/${code}`} />
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 20 }}>{garde && <Avatar emoji={garde.emoji} photo={garde.photo} taille={96} />}</div>
      <h1 className="h1" style={{ marginTop: 18, fontSize: 32, lineHeight: '38px' }}>Qu’est-ce qui ne va pas ?</h1>
      <p className="sous" style={{ marginBottom: 26 }}>{garde?.prenom ?? 'Cette personne'} ne saura pas que ça vient de toi.</p>
      <div className="bloc" role="radiogroup" aria-label="Motif">{MOTIFS.map((m) => <button key={m} type="button" role="radio" aria-checked={m === motif} className="ligne" style={{ minHeight: 60 }} onClick={() => setMotif(m)}><span className="fl">{m}</span><Coche oui={m === motif} /></button>)}</div>
      <div className="pousse"><Bouton attend={attend} desactive={!garde} onClick={() => void envoyer()}>Envoyer</Bouton></div>
    </div>
  );
}

/** Suit la réponse du serveur quand on entre un code. */
async function entrer(code: string, erreur: (t: string) => void, confirme = false) {
  const r = await serveur.rejoindreSalon(code, confirme);
  const vers = (c: string) => aller(c, { remplacer: confirme || chemin.lire().chemin.startsWith('/r/') });
  if (r === 'ok') { sentir('succes'); vers(`/salon/${code}`); }
  else if (r === 'introuvable') { sentir('erreur'); erreur('Aucun salon avec ce code.'); }
  else if (r === 'trop_essais') erreur('Trop d’essais. Attends quelques minutes.');
  else if (r === 'ferme') vers('/salon-ferme');
  else if (r === 'plein') vers('/salon-complet');
  else if (r === 'en_cours') vers(`/partie-en-cours/${code}`);
  else if (r.startsWith('meme_prenom:')) {
    if (confirme) erreur('Cet emoji est pris aussi. Change-le, ou ajoute ton initiale.');
    else vers(`/meme-prenom/${code}/${r.split(':')[1]}`);
  }
}

export function Rejoindre({ codeRecu = '' }: { codeRecu?: string }) {
  const l = local.utiliser();
  const [code, setCode] = useState(nettoyerCode(codeRecu));
  const [prenom, setPrenom] = useState(l.prenom);
  const [erreur, setErreur] = useState('');
  const [attend, setAttend] = useState(false);
  const [actif, setActif] = useState(false);
  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (attend || code.length < 4 || !prenom.trim()) return;
    if (prenom.trim() !== l.prenom) local.changer({ prenom: prenom.trim() });
    setErreur('');
    setAttend(true);
    try { await entrer(code, setErreur); } catch (x) { setErreur(texteErreur(x)); } finally { setAttend(false); }
  };
  return (
    <form className={codeRecu ? 'corps' : 'corps onglet'} onSubmit={(e) => void valider(e)}>
      {codeRecu ? <Nav versRetour="/" /> : <div style={{ height: 44, flex: 'none' }} />}
      <div style={{ margin: '14px 0 18px' }}><Titre sous="Le code est sur le téléphone de l’hôte.">Rejoindre</Titre></div>
      <Etiquette>Code du salon</Etiquette>
      <motion.div className="cases" key={erreur} animate={erreur ? { x: [0, -10, 9, -6, 4, 0] } : undefined} transition={{ duration: 0.4 }}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="case" aria-hidden data-erreur={erreur ? '' : undefined} data-actif={!erreur && (actif || !code) && i === Math.min(code.length, 3) ? '' : undefined}>
            {code[i] && <motion.b key={code[i]} style={{ fontWeight: 600 }} initial={{ scale: 0.4, y: 10, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 20 }}>{code[i]}</motion.b>}
          </span>
        ))}
        <input aria-label="Code du salon" value={code} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" onFocus={() => setActif(true)} onBlur={() => setActif(false)}
          onChange={(e) => { setErreur(''); setCode(nettoyerCode(e.target.value)); }} />
      </motion.div>
      <Alerte>{erreur}</Alerte>
      <Etiquette>Ton prénom</Etiquette>
      <Champ avant={<Avatar emoji={l.emoji} taille={36} />} nom="Ton prénom" valeur={prenom} changer={setPrenom} maxLength={20} autoComplete="given-name" enterKeyHint="go" />
      <div style={{ marginTop: 28, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Bouton type="submit" attend={attend} desactive={code.length < 4 || !prenom.trim()}>{erreur ? 'Réessayer' : 'Entrer dans le salon'}</Bouton>
        {erreur && <Bouton genre="sec" onClick={() => aller('/scanner')}>Scanner le QR code</Bouton>}
      </div>
    </form>
  );
}

export function MemePrenom({ code, autre }: { code: string; autre: string }) {
  const l = local.utiliser();
  const [prenom, setPrenom] = useState(l.prenom);
  const libres = useMemo(() => ['🐼', '🦄', '👻', '🤖', '🐯', '🍒'].filter((e) => e !== autre).slice(0, 5), [autre]);
  const [emoji, setEmoji] = useState(l.emoji === autre ? libres[0] : l.emoji);
  const [erreur, setErreur] = useState('');
  const [attend, setAttend] = useState(false);
  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (attend || !prenom.trim()) return;
    local.changer({ prenom: prenom.trim(), emoji });
    setAttend(true);
    setErreur('');
    try { await entrer(code, setErreur, true); } catch (x) { setErreur(texteErreur(x)); } finally { setAttend(false); }
  };
  const moitie = { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 } as const;
  return (
    <form className="corps" onSubmit={(e) => void valider(e)}>
      <Nav versRetour="/rejoindre" />
      <Titre sous="Quelqu’un a déjà ce prénom dans le salon.">Encore {l.prenom} ?</Titre>
      <div className="bloc" style={{ marginTop: 26, display: 'flex', alignItems: 'center', gap: 26, borderRadius: 28, padding: '22px 12px 20px', textAlign: 'center', lineHeight: '22px' }}>
        <div style={moitie}><Avatar emoji={autre} taille={84} /><span className="gris">{l.prenom}</span></div>
        <div style={moitie}><motion.span key={emoji} initial={{ scale: 0.8 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 12 }} style={{ borderRadius: '50%', boxShadow: '0 0 0 3px var(--marque)' }}><Avatar emoji={emoji} taille={84} fond="var(--gris)" /></motion.span><span style={{ fontWeight: 600 }}>{prenom || '…'}</span></div>
      </div>
      <Etiquette>Ajoute ton initiale</Etiquette>
      <Champ icone={User} nom="Ton prénom et ton initiale" valeur={prenom} changer={setPrenom} maxLength={20} autoComplete="off" />
      <Etiquette>Ou change d’emoji</Etiquette>
      <GrilleEmojis rangee emojis={libres} valeur={emoji} changer={setEmoji} />
      <Alerte>{erreur}</Alerte>
      <div className="pousse"><Bouton type="submit" attend={attend} desactive={!prenom.trim()}>Entrer dans le salon</Bouton></div>
    </form>
  );
}

const autreCode = <Bouton genre="sec" onClick={() => aller('/rejoindre', { remplacer: true, sens: -1 })}>Essayer un autre code</Bouton>;
export const SalonComplet = () => <Message symbole={<Pastille icone={Users} />} titre="Le salon est complet" boutons={<><CreerMien />{autreCode}</>}>Demande à l’hôte de faire une place, ou lance ta propre partie.</Message>;
export const SalonFerme = () => <Message symbole={<Pastille icone={DoorClosed} />} titre="Ce salon est fermé" boutons={<><CreerMien />{autreCode}</>}>Tout le monde est parti, le code ne marche plus.</Message>;
/** On retente toutes les 5 secondes : on entre dès que la partie est finie. */
export function PartieEnCours({ code }: { code: string }) {
  const [attend, setAttend] = useState(false);
  useEffect(() => {
    if (!attend) return;
    const t = setInterval(() => { serveur.rejoindreSalon(code).then((r) => { if (r === 'ok') aller(`/salon/${code}`, { remplacer: true }); else if (r === 'ferme') aller('/salon-ferme', { remplacer: true }); }, () => {}); }, 5000);
    return () => clearInterval(t);
  }, [attend, code]);
  return (
    <Message symbole={<Pastille icone={Hourglass} />} titre="Partie en cours" boutons={<><Bouton attend={attend} onClick={() => setAttend(true)}>Attendre la prochaine</Bouton><Bouton genre="sec" onClick={() => aller('/', { remplacer: true, sens: -1 })}>Quitter</Bouton></>}>
      Les autres sont en train de jouer. Tu entres à la prochaine.
    </Message>
  );
}
