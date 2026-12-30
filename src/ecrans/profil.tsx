import { Camera, CircleQuestionMark, CupSoda, GlassWater, History, Hourglass, LayoutGrid, Lock, LogOut, Mail, MessageCircle, QrCode, Settings, Shield, Smartphone, SquarePlus, Trash2, Trophy, User, UserPlus, Users, Vibrate, Volume2, Eye, Check, EllipsisVertical, Share, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { aller, retour } from '../lib/chemin';
import { actualiserProfil, compte, relireCompte } from '../lib/compte';
import { local, viderLocal } from '../lib/local';
import { jour, niveau, nombre, pluriel, rang } from '../lib/regles';
import * as serveur from '../lib/serveur';
import { Alerte, Avatar, Bascule, Bloc, Bouton, Champ, Entete, Etiquette, IconeJeu, Ligne, Message, Nav, Pastille, Rond, Segments, Titre, useCompteur } from '../ui/base';
import { dire, Feuille } from '../ui/calques';
import { direErreur, emailValide, texteErreur } from '../ui/erreurs';
import { useCreerSalon } from './accueil';
import logo from '/icone-app.svg?url';

const reglages = <Rond icone={Settings} nom="Réglages" onClick={() => aller('/reglages')} />;
const Identite = ({ avatar, nom, lien, vers }: { avatar: ReactNode; nom: string; lien: string; vers: string }) => (
  <div className="monte" style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 12, padding: '0 4px' }}>
    {avatar}<div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 26, lineHeight: '32px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>{nom}</div><button type="button" className="rose" style={{ padding: '6px 0', lineHeight: '22px' }} onClick={() => aller(vers)}>{lien}</button></div>
  </div>
);

export function Profil() {
  const { etat } = compte.utiliser();
  if (etat === 'charge') return <div className="corps onglet"><Entete titre="Profil" droite={reglages} /></div>;
  return etat === 'compte' ? <ProfilCompte /> : <ProfilInvite />;
}
function ProfilInvite() {
  const l = local.utiliser();
  const avantage = (I: LucideIcon, t: string) => <div style={{ display: 'flex', alignItems: 'center', gap: 14, lineHeight: '22px' }}><I size={24} strokeWidth={1.8} />{t}</div>;
  return (
    <div className="corps onglet">
      <Entete titre="Profil" droite={reglages} />
      <Identite avatar={<Avatar emoji={l.emoji} taille={84} />} nom={l.prenom} lien="Changer le prénom ou l’emoji" vers="/prenom" />
      <section className="bloc monte" style={{ '--i': 1, marginTop: 24, borderRadius: 32, padding: '26px 22px 16px' } as object}>
        <h2 style={{ fontSize: 28, lineHeight: '33px', fontWeight: 600, letterSpacing: '-.012em' }}>Garde tes points</h2>
        <p className="gris" style={{ margin: '6px 0 22px', lineHeight: '24px' }}>Le compte reprend ce que tu as déjà joué.</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>{avantage(Trophy, 'Tes points et ton niveau')}{avantage(History, 'Tes parties passées')}{avantage(Camera, 'Une photo de profil')}</div>
        <div style={{ marginTop: 26, display: 'flex' }}><Bouton onClick={() => aller('/compte')}>Créer un compte</Bouton></div>
        <div style={{ display: 'flex', marginTop: 6 }}><button type="button" className="lien" onClick={() => aller('/connexion')}>Se connecter</button></div>
      </section>
    </div>
  );
}
function ProfilCompte() {
  const { profil } = compte.utiliser();
  const l = local.utiliser();
  const [place, setPlace] = useState<number | null>(null);
  useEffect(() => {
    void actualiserProfil().catch(() => {});
    serveur.classement().then((c) => setPlace(c.length > 1 ? c.findIndex((x) => x.moi) + 1 : null), () => {});
  }, []);
  const points = profil?.points ?? 0;
  const n = niveau(points);
  const affiche = useCompteur(points);
  const stat = (v: number, t: string) => <div className="stat"><div style={{ fontSize: 26, lineHeight: '32px', fontWeight: 600 }}>{v}</div><div className="gris" style={{ fontSize: 14, lineHeight: '18px' }}>{t}</div></div>;
  return (
    <div className="corps onglet">
      <Entete titre="Profil" droite={reglages} />
      <Identite avatar={<Avatar emoji={l.emoji} photo={profil?.photo} taille={84} />} nom={l.prenom} lien="Modifier le profil" vers="/profil/modifier" />
      <section className="monte" style={{ '--i': 1, marginTop: 20, borderRadius: 28, background: 'linear-gradient(150deg,#DB379A,#D61F8C 70%)', color: '#fff', padding: '20px 22px 22px' } as object}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 600 }}><span>Niveau {n.niveau}</span><Trophy size={24} strokeWidth={1.8} /></div>
        <div style={{ marginTop: 6, fontSize: 44, lineHeight: '50px', fontWeight: 700, letterSpacing: '-.03em', fontVariantNumeric: 'tabular-nums' }} aria-label={pluriel(points, 'point')}>{nombre(affiche)} point{points > 1 ? 's' : ''}</div>
        <div className="jauge" style={{ marginTop: 14 }} role="progressbar" aria-label="Progression du niveau" aria-valuemin={n.bas} aria-valuemax={n.haut ?? points} aria-valuenow={points}>
          <motion.i style={{ width: '100%' }} initial={{ scaleX: 0 }} animate={{ scaleX: n.part }} transition={{ duration: 0.8, ease: [0.32, 0.72, 0, 1], delay: 0.15 }} />
        </div>
        <div style={{ marginTop: 9, fontSize: 15, lineHeight: '20px' }}>{n.haut === undefined ? 'Tu es au dernier niveau' : `Encore ${nombre(n.reste)} points avant le niveau ${n.niveau + 1}`}</div>
      </section>
      <div className="monte" style={{ '--i': 2, display: 'flex', gap: 10, margin: '12px 0' } as object}>{stat(profil?.parties ?? 0, 'Parties')}{stat(profil?.victoires ?? 0, 'Victoires')}{stat(profil?.jeux ?? 0, 'Jeux')}</div>
      <Bloc>
        <Ligne icone={History} chevron onClick={() => aller('/profil/parties')}>Parties jouées</Ligne>
        <Ligne icone={Trophy} chevron valeur={place && rang(place)} onClick={() => aller('/profil/classement')}>Classement</Ligne>
      </Bloc>
    </div>
  );
}

export function ModifierProfil() {
  const { profil, email } = compte.utiliser();
  const l = local.utiliser();
  const [pseudo, setPseudo] = useState(l.prenom);
  const [mail, setMail] = useState(email);
  const [erreur, setErreur] = useState('');
  const [attend, setAttend] = useState(false);
  useEffect(() => setMail(email), [email]);
  const enregistrer = async (e: FormEvent) => {
    e.preventDefault();
    if (!pseudo.trim()) return setErreur('Il manque ton pseudo.');
    if (!emailValide(mail)) return setErreur('Vérifie ton adresse e-mail.');
    setErreur('');
    setAttend(true);
    try {
      if (pseudo.trim() !== l.prenom) { local.changer({ prenom: pseudo.trim() }); await serveur.enregistrerProfil(); }
      const confirmer = mail.trim() !== email && (await serveur.changerEmail(mail.trim()));
      await relireCompte();
      dire(confirmer ? 'Confirme ta nouvelle adresse par mail' : 'Profil enregistré');
      retour('/profil');
    } catch (x) { setErreur(texteErreur(x)); } finally { setAttend(false); }
  };
  return (
    <form className="corps" onSubmit={(e) => void enregistrer(e)} noValidate>
      <Nav titre="Modifier le profil" versRetour="/profil" />
      <div style={{ display: 'flex', justifyContent: 'center', margin: '24px 0 30px' }}><span className="modifiable"><Avatar emoji={l.emoji} photo={profil?.photo} taille={144} /><Rond icone={Camera} nom="Changer la photo de profil" onClick={() => aller('/photo')} /></span></div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Champ icone={User} nom="Pseudo" valeur={pseudo} changer={setPseudo} maxLength={20} autoComplete="nickname" />
        <Champ icone={Mail} nom="Adresse e-mail" type="email" inputMode="email" autoCapitalize="none" valeur={mail} changer={setMail} autoComplete="email" />
      </div>
      <Alerte>{erreur}</Alerte>
      <div style={{ height: 12 }} />
      <Bloc><Ligne icone={Lock} chevron onClick={() => aller('/nouveau-mot-de-passe')}>Changer le mot de passe</Ligne></Bloc>
      <div className="pousse"><Bouton type="submit" attend={attend}>Enregistrer</Bouton></div>
    </form>
  );
}

/** Charge une liste, avec son état d'attente et son erreur. */
function useListe<T>(charger: () => Promise<T[]>) {
  const [liste, setListe] = useState<T[] | null>(null);
  const [erreur, setErreur] = useState('');
  useEffect(() => { charger().then(setListe, (e) => setErreur(texteErreur(e))); }, [charger]);
  return { liste, erreur };
}
const Vide = ({ icone, titre, children }: { icone: LucideIcon; titre: string; children: ReactNode }) => (
  <div className="centre" style={{ margin: '9vh 0 0', display: 'flex', flexDirection: 'column', alignItems: 'center' }}><Pastille icone={icone} /><h2 style={{ marginTop: 24, fontSize: 28, lineHeight: '33px', fontWeight: 600 }}>{titre}</h2><p className="sous" style={{ maxWidth: 300 }}>{children}</p></div>
);

export function Parties() {
  const { liste, erreur } = useListe(serveur.mesParties);
  const jours = new Map<string, serveur.PartieJouee[]>();
  liste?.forEach((p) => { const j = jour(new Date(p.finie_le)); jours.set(j, [...(jours.get(j) ?? []), p]); });
  return (
    <div className="corps">
      <Nav titre="Parties jouées" versRetour="/profil" />
      <Alerte>{erreur}</Alerte>
      {liste?.length === 0 && <Vide icone={History} titre="Rien pour l’instant">Tes parties en salon s’afficheront ici.</Vide>}
      {[...jours].map(([j, parties]) => (
        <section key={j}>
          <Etiquette>{j}</Etiquette>
          <Bloc>
            {parties.map((p) => (
              <div key={p.id} className="sepa" style={{ display: 'flex', alignItems: 'center', gap: 14, height: 72, padding: '0 16px 0 12px' }}>
                <IconeJeu nom={p.jeu} taille={48} />
                <div style={{ flex: 1 }}><div style={{ lineHeight: '22px', fontWeight: 600 }}>{p.jeu}</div><div className="petit">{p.gagne ? 'Gagnée, ' : ''}{pluriel(p.joueurs, 'joueur')}</div></div>
                <span className={p.gagne ? 'rose' : 'gris'} style={{ fontWeight: 600 }}>+{p.points}</span>
              </div>
            ))}
          </Bloc>
        </section>
      ))}
      <div className="pousse"><p className="bloc" style={{ padding: '16px 18px', lineHeight: '24px' }}>Une partie finie en salon rapporte 5 points. Si tu gagnes, c’est 15 de plus.</p></div>
    </div>
  );
}

export function Classement() {
  const { liste, erreur } = useListe(serveur.classement);
  const seul = liste && liste.length < 2;
  return (
    <div className="corps">
      <Nav titre="Classement" versRetour="/profil" />
      <Alerte>{erreur}</Alerte>
      {seul && <Vide icone={Trophy} titre="Personne à battre">Joue une partie en salon pour te comparer à tes amis.</Vide>}
      {liste && !seul && (
        <>
          <div style={{ margin: '4px 0 28px' }}><Titre sous="Parmi les gens avec qui tu as joué.">Tu es {rang(liste.findIndex((x) => x.moi) + 1)}</Titre></div>
          <Bloc>
            {liste.map((x, i) => (
              <div key={i} className="sepa monte" style={{ '--i': i, display: 'flex', alignItems: 'center', gap: 12, height: 64, padding: '0 16px', fontWeight: x.moi ? 600 : 400 } as object}>
                <span className="gris" style={{ width: 20 }}>{i + 1}</span><Avatar emoji={x.emoji} photo={x.photo} taille={36} /><span style={{ flex: 1 }}>{x.prenom}</span><span className={x.moi ? undefined : 'gris'} style={{ fontWeight: 400 }}>{nombre(x.points)}</span>
              </div>
            ))}
          </Bloc>
        </>
      )}
    </div>
  );
}

export function Reglages() {
  const l = local.utiliser();
  const { etat } = compte.utiliser();
  const [feuille, setFeuille] = useState(false);
  const installee = matchMedia('(display-mode: standalone)').matches;
  const sortir = async () => {
    setFeuille(false);
    try { await serveur.seDeconnecter(); } catch (e) { return direErreur(e); }
    viderLocal();
    await relireCompte();
    aller('/bienvenue', { remplacer: true, sens: 0 });
  };
  return (
    <div className="corps">
      <Nav titre="Réglages" versRetour="/profil" />
      <Etiquette>Pendant la partie</Etiquette>
      <Bloc>
        <Bascule icone={Volume2} oui={l.sons} changer={(sons) => local.changer({ sons })}>Sons</Bascule>
        <Bascule icone={Vibrate} oui={l.vibrations} changer={(vibrations) => local.changer({ vibrations })}>Vibrations</Bascule>
        <Bascule icone={CupSoda} oui={l.sansAlcool} changer={(sansAlcool) => local.changer({ sansAlcool })}>Sans alcool</Bascule>
        <Bascule icone={GlassWater} oui={l.pauseEau} changer={(pauseEau) => local.changer({ pauseEau })}>Pause eau (30 min)</Bascule>
      </Bloc>
      <Etiquette>Aide</Etiquette>
      <Bloc>
        <Ligne icone={CircleQuestionMark} chevron onClick={() => aller('/aide')}>Comment ça marche</Ligne>
        {!installee && <Ligne icone={SquarePlus} chevron onClick={() => aller('/installer')}>Garder l’app sous la main</Ligne>}
        <Ligne icone={Mail} chevron onClick={() => aller('/ecrire')}>Nous écrire</Ligne>
        <Ligne icone={Shield} chevron onClick={() => aller('/confidentialite')}>Confidentialité</Ligne>
      </Bloc>
      <Etiquette>{etat === 'compte' ? 'Compte' : 'Tes données'}</Etiquette>
      <Bloc>
        {etat === 'compte' && <Ligne icone={LogOut} onClick={() => setFeuille(true)}>Se déconnecter</Ligne>}
        <Ligne icone={Trash2} danger onClick={() => aller('/supprimer')}>{etat === 'compte' ? 'Supprimer mon compte' : 'Tout effacer'}</Ligne>
      </Bloc>
      <Feuille ouverte={feuille} fermer={() => setFeuille(false)} nom="Se déconnecter ?"><Ligne icone={LogOut} danger onClick={() => void sortir()}>Se déconnecter</Ligne></Feuille>
    </div>
  );
}

export function Supprimer() {
  const { etat, profil } = compte.utiliser();
  const [attend, setAttend] = useState(false);
  const [avecCompte] = useState(etat === 'compte');
  const supprimer = async () => {
    setAttend(true);
    try {
      if (serveur.sessionGardee()) await serveur.supprimerCompte(profil?.photo ?? null);
      viderLocal();
      await relireCompte();
      aller('/bienvenue', { remplacer: true, sens: 0 });
      dire('Tout est effacé');
    } catch (e) { direErreur(e); } finally { setAttend(false); }
  };
  return (
    <Message nav={<Nav versRetour="/reglages" />} symbole={<Pastille icone={Trash2} danger />} titre={avecCompte ? 'Supprimer ton compte ?' : 'Tout effacer ?'}
      boutons={<><Bouton onClick={() => retour('/reglages')}>{avecCompte ? 'Garder mon compte' : 'Annuler'}</Bouton><Bouton genre="sec danger" attend={attend} onClick={() => void supprimer()}>{avecCompte ? 'Supprimer' : 'Effacer'}</Bouton></>}>
      {avecCompte ? 'Tes points, tes parties et ta photo seront effacés pour de bon.' : 'Ton prénom, tes groupes et tes parties seront effacés pour de bon.'}
    </Message>
  );
}

export function Confidentialite() {
  const point = (I: LucideIcon, t: string, d: string) => <div className="sepa" style={{ display: 'flex', gap: 14, padding: '14px 18px 15px' }}><I size={22} strokeWidth={1.8} style={{ marginTop: 1 }} /><div><div style={{ lineHeight: '22px', fontWeight: 600 }}>{t}</div><div className="petit" style={{ marginTop: 2 }}>{d}</div></div></div>;
  return (
    <div className="corps">
      <Nav titre="Confidentialité" versRetour="/reglages" />
      <Etiquette>Ce qu’on garde</Etiquette>
      <Bloc>{point(User, 'Prénom, emoji et photo', 'Pour que les autres te reconnaissent dans le salon.')}{point(Mail, 'Adresse e-mail', 'Pour te connecter. Personne d’autre ne la voit.')}{point(History, 'Points et parties jouées', 'Pour ton niveau et le classement.')}</Bloc>
      <Etiquette>Qui les voit</Etiquette>
      <Bloc>{point(Users, 'Les gens avec qui tu as joué', 'Ils voient ton prénom, ta photo et tes points.')}</Bloc>
      <Etiquette>Combien de temps</Etiquette>
      <Bloc>{point(Hourglass, 'Tant que tu as un compte', 'Sans compte, tout part après 30 jours sans jouer.')}<Ligne icone={Trash2} danger onClick={() => aller('/supprimer')}>Tout effacer</Ligne></Bloc>
    </div>
  );
}

const ETAPES: Record<'salon' | 'seul', [LucideIcon, string, string][]> = {
  salon: [[QrCode, 'Crée un salon', 'Un code et un QR code s’affichent.'], [Users, 'Fais entrer tes amis', 'Ils scannent le QR code ou tapent le code.'], [LayoutGrid, 'Choisis le jeu', 'Quand tout le monde est là, lance la partie.'], [Eye, 'Regarde ton écran', 'Ta carte s’affiche seulement chez toi.']],
  seul: [[UserPlus, 'Note les prénoms', 'Ajoute tous ceux qui jouent.'], [LayoutGrid, 'Choisis le jeu', 'Puis lance la partie.'], [Smartphone, 'Fais passer le téléphone', 'Chacun regarde sa carte, puis la cache.'], [MessageCircle, 'Jouez ensemble', 'L’app vous guide jusqu’à la fin.']],
};
export function Aide() {
  const [mode, setMode] = useState<'salon' | 'seul'>('salon');
  const { creer, attend } = useCreerSalon();
  return (
    <div className="corps">
      <Nav titre="Comment ça marche" versRetour="/reglages" />
      <div style={{ height: 10 }} />
      <Segments choix={[['salon', 'Chacun le sien'], ['seul', 'Un téléphone']]} valeur={mode} changer={setMode} />
      <ol key={mode} className="bloc" style={{ marginTop: 14 }}>
        {ETAPES[mode].map(([I, t, d], i) => (
          <motion.li key={t} className="sepa" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '15px 18px 16px' }} initial={{ opacity: 0, x: mode === 'salon' ? -14 : 14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04, duration: 0.28 }}>
            <span className="rond rose"><I size={22} strokeWidth={1.8} /></span><div><div style={{ lineHeight: '22px', fontWeight: 600 }}>{i + 1}. {t}</div><div className="petit" style={{ marginTop: 2 }}>{d}</div></div>
          </motion.li>
        ))}
      </ol>
      <p className="petit" style={{ margin: '16px 18px 0' }}>{mode === 'salon' ? 'Une partie finie en salon rapporte 5 points. Si tu gagnes, c’est 15 de plus.' : 'Avec un seul téléphone, on joue sans gagner de points.'}</p>
      <div className="pousse">{mode === 'salon' ? <Bouton attend={attend} onClick={() => void creer()}>Créer un salon</Bouton> : <Bouton onClick={() => aller('/telephone')}>Ajouter les joueurs</Bouton>}</div>
    </div>
  );
}

const AIDES = { bug: 'Qu’est-ce qui s’est passé ?', idee: 'Qu’est-ce qu’on pourrait ajouter ?', autre: 'On t’écoute.' };
export function Ecrire() {
  const { email: mienne } = compte.utiliser();
  const [genre, setGenre] = useState<keyof typeof AIDES>('bug');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState(mienne);
  const [erreur, setErreur] = useState('');
  const [attend, setAttend] = useState(false);
  const [parti, setParti] = useState(false);
  if (parti) return <Message symbole={<Pastille icone={Check} />} titre="C’est envoyé" boutons={<Bouton onClick={() => retour('/reglages')}>Revenir aux réglages</Bouton>}>{email.trim() ? 'Merci. On te répond par e-mail.' : 'Merci de nous aider.'}</Message>;
  const envoyer = async (e: FormEvent) => {
    e.preventDefault();
    if (email.trim() && !emailValide(email)) return setErreur('Vérifie ton adresse e-mail.');
    setErreur('');
    setAttend(true);
    try { await serveur.nousEcrire(genre, message, email); setParti(true); } catch (x) { setErreur(texteErreur(x)); } finally { setAttend(false); }
  };
  return (
    <form className="corps" onSubmit={(e) => void envoyer(e)} noValidate>
      <Nav titre="Nous écrire" versRetour="/reglages" />
      <div style={{ marginBottom: 24 }}><Titre sous="On lit tous les messages.">Dis-nous tout</Titre></div>
      <Segments choix={[['bug', 'Un bug'], ['idee', 'Une idée'], ['autre', 'Autre chose']]} valeur={genre} changer={setGenre} />
      <Etiquette>Ton message</Etiquette>
      <textarea className="zone" aria-label="Ton message" placeholder={AIDES[genre]} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
      <Etiquette>Pour te répondre (facultatif)</Etiquette>
      <Champ icone={Mail} nom="Ton adresse e-mail" type="email" inputMode="email" autoCapitalize="none" valeur={email} changer={setEmail} autoComplete="email" />
      <Alerte>{erreur}</Alerte>
      <div className="pousse"><Bouton type="submit" attend={attend} desactive={!message.trim()}>Envoyer</Bouton></div>
    </form>
  );
}

export function Installer({ versAccueil }: { versAccueil: boolean }) {
  const [tel, setTel] = useState<'iphone' | 'android'>(/android/i.test(navigator.userAgent) ? 'android' : 'iphone');
  const icone = (I: LucideIcon) => <span className="rond"><I size={22} strokeWidth={1.8} /></span>;
  const app = <img src={logo} alt="" width={48} height={48} style={{ borderRadius: 11 }} />;
  const etapes: [string, ReactNode][] = tel === 'iphone'
    ? [['Dans Safari, touche le bouton Partager. S’il est caché, ouvre d’abord le menu de la page.', icone(Share)], ['Fais défiler et choisis « Sur l’écran d’accueil ».', icone(SquarePlus)], ['Touche « Ajouter ». L’app est avec les autres.', app]]
    : [['Dans Chrome, ouvre le menu en haut à droite.', icone(EllipsisVertical)], ['Choisis « Ajouter à l’écran d’accueil » ou « Installer ».', icone(Smartphone)], ['Confirme. L’app est avec les autres.', app]];
  const fini = () => (versAccueil ? aller('/', { remplacer: true, sens: -1 }) : retour('/reglages'));
  return (
    <div className="corps">
      <Titre sous="Ajoute&#8209;la à ton écran d’accueil, sans rien télécharger.">Garde l’app sous la main</Titre>
      <div style={{ margin: '24px 0 14px' }}><Segments choix={[['iphone', 'iPhone'], ['android', 'Android']]} valeur={tel} changer={setTel} /></div>
      <ol key={tel} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {etapes.map(([t, i], n) => <motion.li key={t} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: n * 0.06 }} style={{ display: 'flex', alignItems: 'center', gap: 14, borderRadius: 26, background: 'var(--bloc)', padding: '16px 18px', minHeight: 92 }}><span className="rose" style={{ fontSize: 28, fontWeight: 600, width: 20, flex: 'none' }}>{n + 1}</span><span style={{ flex: 1 }}>{t}</span>{i}</motion.li>)}
      </ol>
      <div className="pousse"><Bouton onClick={fini}>C’est fait</Bouton><Bouton genre="sec" onClick={fini}>Plus tard</Bouton></div>
    </div>
  );
}

/** Rappel toutes les 30 minutes, affiché pendant une partie avec alcool. */
export const PauseEau = () => <Message symbole={<Pastille icone={GlassWater} />} titre="Pause eau" boutons={<><Bouton onClick={() => retour('/')}>C’est bu</Bouton><Bouton genre="sec" onClick={() => retour('/')}>Plus tard</Bouton></>}>Un verre d’eau pour tout le monde avant de continuer.</Message>;
