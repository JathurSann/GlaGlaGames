import { Beer, CupSoda, Lock, Mail, MailCheck, User, Check, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { aller, chemin, retour } from '../lib/chemin';
import { compte, photoEnAttente, relireCompte } from '../lib/compte';
import { EMOJIS, fondEmoji } from '../lib/emojis';
import { local } from '../lib/local';
import * as serveur from '../lib/serveur';
import { Alerte, Avatar, Bouton, Champ, Etiquette, GrilleEmojis, Lien, Message, Nav, Pastille, Rond, Titre } from '../ui/base';
import { dire } from '../ui/calques';
import { emailValide, texteErreur } from '../ui/erreurs';
import { Camera } from 'lucide-react';
import logo from '/icone-app.svg?url';

/** Où aller après « Ton prénom » : un lien de salon évite les écrans de réglage. */
const suite = () => new URLSearchParams(chemin.lire().chemin.split('?')[1]).get('suite');

export function Bienvenue() {
  return (
    <div className="corps centre">
      <motion.img src={logo} alt="Logo GlaGlaGames" width={220} height={220} style={{ borderRadius: 50, marginTop: 'max(24px, 9vh)' }}
        initial={{ scale: 0.7, rotate: -9, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 14, delay: 0.05 }} />
      <div className="monte" style={{ '--i': 3, marginTop: 'max(28px, 9vh)' } as object}>
        <h1 className="h1" style={{ fontSize: 48, lineHeight: '52px', fontWeight: 700, letterSpacing: '-.035em' }}>GlaGlaGames</h1>
        <p className="sous" style={{ marginTop: 10 }}>Des jeux de soirée,<br />sur vos téléphones.</p>
      </div>
      <div className="pousse">
        <Bouton onClick={() => aller('/prenom')}>Commencer</Bouton>
        <Bouton genre="sec" onClick={() => aller('/connexion')}>J’ai déjà un compte</Bouton>
      </div>
    </div>
  );
}

export function Prenom() {
  const l = local.utiliser();
  const [prenom, setPrenom] = useState(l.prenom);
  const [emoji, setEmoji] = useState(l.emoji);
  const valider = (e: FormEvent) => {
    e.preventDefault();
    if (!prenom.trim()) return;
    local.changer({ prenom: prenom.trim(), emoji });
    if (serveur.sessionGardee()) void serveur.enregistrerProfil().then(relireCompte).catch(() => {});
    const s = suite();
    if (s) { local.changer({ pret: true }); aller(s, { remplacer: true }); }
    else if (l.pret) retour('/profil');
    else aller('/alcool');
  };
  return (
    <form className="corps" onSubmit={valider}>
      <Nav versRetour="/bienvenue" />
      <Titre>Comment tu t’appelles ?</Titre>
      <div style={{ display: 'flex', justifyContent: 'center', margin: '24px 0 20px' }}>
        <motion.span key={emoji} className="avatar" aria-hidden initial={{ scale: 0.8 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 12 }}
          style={{ width: 128, height: 128, fontSize: 72, background: fondEmoji(emoji) }}>{emoji}</motion.span>
      </div>
      <Champ icone={User} nom="Ton prénom" valeur={prenom} changer={setPrenom} maxLength={20} autoComplete="given-name" enterKeyHint="done" />
      <Etiquette>Ton emoji</Etiquette>
      <GrilleEmojis emojis={EMOJIS} valeur={emoji} changer={setEmoji} />
      <div className="pousse"><Bouton type="submit" desactive={!prenom.trim()}>{l.pret && !suite() ? 'Enregistrer' : 'Continuer'}</Bouton></div>
    </form>
  );
}

export function Alcool() {
  const { sansAlcool } = local.utiliser();
  const choix = (sans: boolean, I: LucideIcon, titre: string, detail: string) => (
    <button type="button" className="presse doux monte" aria-pressed={sansAlcool === sans} onClick={() => local.changer({ sansAlcool: sans })}
      style={{ '--i': sans ? 1 : 2, display: 'flex', alignItems: 'center', gap: 16, minHeight: 104, padding: '16px 18px', borderRadius: 28, background: 'var(--bloc)', textAlign: 'left', boxShadow: `inset 0 0 0 2px ${sansAlcool === sans ? 'var(--marque)' : 'transparent'}` } as object}>
      <span className="icone-jeu" style={{ width: 60, height: 60, borderRadius: 18, background: 'var(--gris)' }}><I size={32} strokeWidth={1.8} /></span>
      <span><span style={{ display: 'block', fontSize: 21, lineHeight: '26px', fontWeight: 600 }}>{titre}</span><span className="gris" style={{ display: 'block', marginTop: 2 }}>{detail}</span></span>
    </button>
  );
  return (
    <div className="corps">
      <Nav versRetour="/prenom" />
      <Titre sous="Tu pourras changer à chaque partie.">Avec ou<br />sans alcool ?</Titre>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 36 }}>
        {choix(true, CupSoda, 'Sans alcool', 'On compte des points.')}
        {choix(false, Beer, 'Avec alcool', 'On compte des gorgées.')}
      </div>
      <div className="pousse" style={{ gap: 20 }}>
        <p className="petit" style={{ textAlign: 'center', textWrap: 'balance' }}>L’alcool est réservé aux plus de 18 ans. L’abus d’alcool est dangereux pour la santé.</p>
        <Bouton onClick={() => { local.changer({ pret: true }); aller('/', { sens: 1, remplacer: true }); }}>Continuer</Bouton>
      </div>
    </div>
  );
}

function Google({ lier = false }: { lier?: boolean }) {
  const [actif, setActif] = useState(false);
  useEffect(() => { void serveur.googleActif().then(setActif); }, []);
  if (!actif) return null;
  return (
    <Bouton genre="google" onClick={() => void serveur.connexionGoogle(lier).catch((e) => dire(texteErreur(e), true))}>
      <svg aria-hidden width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>
      Continuer avec Google
    </Bouton>
  );
}

/** Formulaire avec attente et erreur, partagé par les écrans de compte. */
function useEnvoi() {
  const [attend, setAttend] = useState(false);
  const [erreur, setErreur] = useState('');
  const envoyer = (action: () => Promise<void>) => async (e: FormEvent) => {
    e.preventDefault();
    if (attend) return;
    setErreur('');
    setAttend(true);
    try { await action(); } catch (x) { setErreur(texteErreur(x)); } finally { setAttend(false); }
  };
  return { attend, erreur, setErreur, envoyer };
}
const Colonne = ({ children }: { children: ReactNode }) => <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>{children}</div>;

export function CreerCompte() {
  const l = local.utiliser();
  const { adresse } = photoEnAttente.utiliser();
  const { attenteMail } = compte.utiliser();
  const [pseudo, setPseudo] = useState(l.prenom);
  const [email, setEmail] = useState('');
  const [mdp, setMdp] = useState('');
  const { attend, erreur, setErreur, envoyer } = useEnvoi();
  const valider = envoyer(async () => {
    if (!pseudo.trim()) return setErreur('Il manque ton pseudo.');
    if (!emailValide(email)) return setErreur('Vérifie ton adresse e-mail.');
    if (mdp.length < 8) return setErreur('8 caractères minimum pour le mot de passe.');
    local.changer({ prenom: pseudo.trim(), pret: true });
    const r = await serveur.creerCompte(email.trim(), mdp);
    await relireCompte();
    if (r === 'ok') { dire('Ton compte est créé'); aller('/profil', { remplacer: true, sens: 1 }); }
  });
  if (attenteMail) {
    return (
      <Message nav={<Nav versRetour="/profil" />} symbole={<Pastille icone={MailCheck} />} titre="Regarde tes mails"
        boutons={<Bouton onClick={() => void relireCompte()}>J’ai ouvert le lien</Bouton>}>Ouvre le lien envoyé à {attenteMail} pour finir. Pense aux indésirables.</Message>
    );
  }
  return (
    <form className="corps" onSubmit={valider} noValidate>
      <Nav versRetour="/profil" />
      <Titre sous="Tes points te suivent d’une partie à l’autre.">Crée ton compte</Titre>
      <div style={{ display: 'flex', justifyContent: 'center', margin: '20px 0' }}>
        <span className="modifiable"><Avatar initiale={pseudo.trim() || '?'} adresse={adresse} taille={96} /><Rond icone={Camera} nom="Choisir une photo de profil" onClick={() => aller('/photo')} /></span>
      </div>
      <Colonne>
        <Champ icone={User} nom="Pseudo" valeur={pseudo} changer={setPseudo} maxLength={20} autoComplete="nickname" />
        <Champ icone={Mail} nom="Adresse e-mail" type="email" inputMode="email" autoCapitalize="none" valeur={email} changer={setEmail} autoComplete="email" />
        <Champ icone={Lock} nom="Mot de passe" motDePasse valeur={mdp} changer={setMdp} autoComplete="new-password" placeholder="8 caractères minimum" />
      </Colonne>
      <Alerte>{erreur}</Alerte>
      <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 12 }}><Bouton type="submit" attend={attend}>Créer mon compte</Bouton><Google lier /></div>
      <div style={{ display: 'flex', marginTop: 6 }}><Lien onClick={() => aller('/connexion')}>J’ai déjà un compte</Lien><Lien onClick={() => aller('/confidentialite')}>Confidentialité</Lien></div>
      <div className="pousse"><Bouton genre="sec" onClick={() => aller('/', { sens: 0 })}>Jouer sans compte</Bouton></div>
    </form>
  );
}

export function Connexion() {
  const [email, setEmail] = useState('');
  const [mdp, setMdp] = useState('');
  const { attend, erreur, setErreur, envoyer } = useEnvoi();
  const valider = envoyer(async () => {
    if (!emailValide(email)) return setErreur('Vérifie ton adresse e-mail.');
    await serveur.seConnecter(email.trim(), mdp);
    await relireCompte();
    aller('/profil', { remplacer: true, sens: 1 });
  });
  return (
    <form className="corps" onSubmit={valider} noValidate>
      <Nav versRetour="/bienvenue" />
      <div style={{ margin: '14px 0 32px' }}><Titre>Te revoilà</Titre></div>
      <Colonne>
        <Champ icone={Mail} nom="Adresse e-mail" type="email" inputMode="email" autoCapitalize="none" valeur={email} changer={setEmail} autoComplete="username" />
        <Champ icone={Lock} nom="Mot de passe" motDePasse valeur={mdp} changer={setMdp} autoComplete="current-password" />
      </Colonne>
      <Alerte>{erreur}</Alerte>
      <div style={{ margin: '20px 0 6px', display: 'flex', flexDirection: 'column', gap: 12 }}><Bouton type="submit" attend={attend} desactive={!email || !mdp}>Se connecter</Bouton><Google /></div>
      <div style={{ display: 'flex' }}><Lien onClick={() => aller('/mot-de-passe-oublie')}>Mot de passe oublié</Lien></div>
      <div className="pousse"><Bouton genre="sec" onClick={() => aller(local.lire().pret ? '/compte' : '/prenom')}>{local.lire().pret ? 'Créer un compte' : 'Commencer sans compte'}</Bouton></div>
    </form>
  );
}

export function MotDePasseOublie() {
  const { email: mienne } = compte.utiliser();
  const [email, setEmail] = useState(mienne);
  const [parti, setParti] = useState(false);
  const { attend, erreur, setErreur, envoyer } = useEnvoi();
  if (parti) {
    return (
      <Message nav={<Nav versRetour="/connexion" />} symbole={<Pastille icone={Mail} />} titre="Regarde tes mails" boutons={<Bouton onClick={() => retour('/connexion')}>{mienne ? 'Revenir au profil' : 'Retour à la connexion'}</Bouton>}>
        Le lien vient de partir. Pense aux indésirables.
      </Message>
    );
  }
  return (
    <form className="corps" noValidate onSubmit={envoyer(async () => {
      if (!emailValide(email)) return setErreur('Vérifie ton adresse e-mail.');
      await serveur.motDePasseOublie(email.trim());
      setParti(true);
    })}>
      <Nav versRetour="/connexion" />
      <div style={{ margin: '14px 0 32px' }}><Titre sous="On t’envoie un lien pour en choisir un nouveau.">Mot de passe<br />oublié</Titre></div>
      <Champ icone={Mail} nom="Adresse e-mail" type="email" inputMode="email" autoCapitalize="none" valeur={email} changer={setEmail} autoComplete="email" />
      <Alerte>{erreur}</Alerte>
      <div style={{ marginTop: 20 }}><Bouton type="submit" attend={attend} desactive={!email}>Envoyer le lien</Bouton></div>
    </form>
  );
}

export function NouveauMotDePasse() {
  const { email, etat } = compte.utiliser();
  const [mdp, setMdp] = useState('');
  const [fait, setFait] = useState(false);
  const { attend, erreur, setErreur, envoyer } = useEnvoi();
  if (fait) {
    return <Message symbole={<Pastille icone={Check} />} titre="C’est changé" boutons={<Bouton onClick={() => aller('/profil', { remplacer: true })}>Voir mon profil</Bouton>}>Ton nouveau mot de passe marche déjà.</Message>;
  }
  if (etat === 'invite') {
    return <Message symbole={<Pastille icone={Mail} />} titre="Ce lien a expiré" boutons={<Bouton onClick={() => aller('/mot-de-passe-oublie', { remplacer: true })}>Recevoir un nouveau lien</Bouton>}>Il ne marche qu’une fois, et pendant une heure.</Message>;
  }
  return (
    <form className="corps" onSubmit={envoyer(async () => {
      if (mdp.length < 8) return setErreur('8 caractères minimum.');
      await serveur.changerMotDePasse(mdp);
      setFait(true);
    })}>
      <Nav versRetour="/profil" />
      <div style={{ margin: '14px 0 32px' }}><Titre sous={email && `Pour le compte ${email}.`}>Nouveau<br />mot de passe</Titre></div>
      <input className="sr" type="email" autoComplete="username" value={email} readOnly tabIndex={-1} aria-hidden />
      <Champ icone={Lock} nom="Nouveau mot de passe" motDePasse valeur={mdp} changer={setMdp} autoComplete="new-password" />
      {erreur ? <Alerte>{erreur}</Alerte> : <p className="petit" style={{ margin: '8px 16px 0', fontSize: 14 }}>8 caractères minimum.</p>}
      <div style={{ marginTop: 20 }}><Bouton type="submit" attend={attend}>Enregistrer</Bouton></div>
    </form>
  );
}
