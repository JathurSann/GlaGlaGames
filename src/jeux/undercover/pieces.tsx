import { Beer, Check, CircleHelp, Eye, EyeOff, Fingerprint, Ghost, HatGlasses, Minus, Plus, Share, Timer, Trophy, User, type LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { local } from '../../lib/local';
import { pluriel } from '../../lib/regles';
import { sentir } from '../../lib/sensations';
import { Avatar, Bascule, Bloc, Bouton, Coche, Etiquette, IconeJeu, Nav, Pile, Rond, Segments, useCompteur } from '../../ui/base';
import { dire, Feuille } from '../../ui/calques';
import { aGagne, conseil, maxUndercovers, MIN_WHITE, regler, type Gagnant, type Reglages, type Role } from './regles';

export type Tete = { prenom: string; emoji: string; photo?: string | null };
const ROLES: Record<Role, { icone: LucideIcon; nom: string }> = { under: { icone: HatGlasses, nom: 'Undercover' }, white: { icone: Ghost, nom: 'Mr. White' }, civil: { icone: User, nom: 'Civil' } };

// ------------------------------------------------------------- Cadre
/** Une étape de la partie. Elle arrive en douceur et remonte la page. */
export function Etape({ cle, children }: { cle: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.closest('.page')?.scrollTo(0, 0); }, [cle]);
  return <motion.div ref={ref} key={cle} className="corps" initial={{ opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0, transitionEnd: { transform: 'none' } }} transition={{ type: 'spring', stiffness: 380, damping: 36 }}>{children}</motion.div>;
}
/** L'écran reste allumé pendant la partie, quand le téléphone le permet. */
export function useEcranAllume() {
  useEffect(() => {
    let verrou: WakeLockSentinel | undefined;
    let fini = false;
    const demander = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((v) => { if (fini) void v.release(); else verrou = v; }, () => {}); };
    demander();
    document.addEventListener('visibilitychange', demander);
    return () => { fini = true; document.removeEventListener('visibilitychange', demander); void verrou?.release().catch(() => {}); };
  }, []);
}
export function Question({ ouverte, fermer, titre, texte, action, faire, annuler }: { ouverte: boolean; fermer: () => void; titre: string; texte: string; action: string; faire: () => void; annuler?: string }) {
  return (
    <Feuille ouverte={ouverte} fermer={fermer} nom={titre} annuler={annuler}>
      <div style={{ padding: '22px 18px 18px', textAlign: 'center' }}>
        <h2 style={{ fontSize: 21, lineHeight: '26px', fontWeight: 600 }}>{titre}</h2>
        <p className="gris" style={{ margin: '6px 0 18px', textWrap: 'balance' }}>{texte}</p>
        <div style={{ display: 'flex' }}><Bouton onClick={faire}>{action}</Bouton></div>
      </div>
    </Feuille>
  );
}
/** Un message qui descend du haut, avec un choix à faire. */
export function Bandeau({ qui, titre, texte, children, cle }: { qui: Tete; titre: string; texte: string; children: ReactNode; cle: string }) {
  return (
    <motion.div key={cle} role="alertdialog" aria-label={titre} className="bandeau" initial={{ y: '-130%' }} animate={{ y: 0 }} exit={{ y: '-130%' }} transition={{ type: 'spring', stiffness: 380, damping: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Avatar {...qui} taille={48} />
        <div style={{ flex: 1, minWidth: 0 }}><div style={{ lineHeight: '22px', fontWeight: 600 }}>{titre}</div><div className="petit" style={{ marginTop: 1 }}>{texte}</div></div>
      </div>
      <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>{children}</div>
    </motion.div>
  );
}
export const Bandeaux = ({ children }: { children: ReactNode }) => createPortal(<AnimatePresence mode="wait">{children}</AnimatePresence>, document.getElementById('app')!);

// ------------------------------------------------------------- Règles et réglages
export function Regles({ fermer }: { fermer: () => void }) {
  const role = (r: Role, texte: string) => {
    const { icone: I, nom } = ROLES[r];
    return <div className="sepa" style={{ display: 'flex', gap: 14, padding: '14px 18px 15px' }}><span className="rond rose"><I size={23} strokeWidth={1.8} /></span><div><div style={{ lineHeight: '22px', fontWeight: 600 }}>{nom}</div><div className="petit" style={{ marginTop: 2 }}>{texte}</div></div></div>;
  };
  return (
    <Etape cle="regles">
      <Nav titre="Les règles" versRetour={fermer} />
      <Etiquette>Les rôles</Etiquette>
      <Bloc>{role('civil', 'Tous les civils ont le même mot.')}{role('under', 'Son mot est proche, mais sa carte ne le prévient pas.')}{role('white', 'Il n’a pas de mot et il le sait.')}</Bloc>
      <Etiquette>La partie</Etiquette>
      <ol className="bloc">
        {['Regarde ton mot en secret.', 'Pose des questions aux autres, sans dire ton mot.', 'Votez pour faire sortir quelqu’un.', 'Les civils gagnent quand tous les infiltrés sont sortis. S’il ne reste qu’un civil, les infiltrés gagnent.'].map((t, i) => (
          <li key={t} className="sepa" style={{ display: 'flex', gap: 14, padding: '13px 18px 14px', lineHeight: '22px' }}><span className="rose" style={{ width: 14, fontWeight: 600 }}>{i + 1}</span><span style={{ flex: 1 }}>{t}</span></li>
        ))}
      </ol>
      <div className="pousse"><Bouton onClick={fermer}>J’ai compris</Bouton></div>
    </Etape>
  );
}

/** Les réglages gardés sur le téléphone, ou ceux conseillés pour ce nombre de joueurs. */
function depart(n: number): Reglages {
  const { undercover: u, sansAlcool } = local.lire();
  const base = { mots: u?.mots ?? 'soft', minutes: u?.minutes ?? 3, compte: u?.compte ?? (sansAlcool ? 'points' : 'gorgees') } as const;
  return regler({ ...base, ...(u?.n === n ? { undercovers: u.undercovers, white: u.white } : conseil(n)) }, n);
}
const NOTES = { soft: 'Des mots pour tout le monde.', hard: 'Des mots osés, entre adultes.', mixte: 'Des mots soft et des mots hard mélangés.' };
export const Compteur = ({ quoi, moins, plus, bas, haut }: { quoi: string; moins: () => void; plus: () => void; bas: boolean; haut: boolean }) => (
  <span className="compteur">
    <button type="button" className="presse" aria-label={`${quoi} de moins`} disabled={bas} onClick={moins}><Minus size={18} /></button>
    <button type="button" className="presse" aria-label={`${quoi} de plus`} disabled={haut} onClick={plus}><Plus size={18} /></button>
  </span>
);
export function Options({ n, versRetour, lancer, attend }: { n: number; versRetour: string; lancer: (r: Reglages) => void; attend?: boolean }) {
  const [brut, setBrut] = useState(() => depart(n));
  const [regles, setRegles] = useState(false);
  const r = regler(brut, n);
  const changer = (x: Partial<Reglages>) => { const neuf = regler({ ...r, ...x }, n); setBrut(neuf); local.changer({ undercover: { ...neuf, n } }); };
  if (regles) return <Regles fermer={() => setRegles(false)} />;
  const infiltres = r.undercovers + (r.white ? 1 : 0);
  const stat = (v: number, t: string) => <div className="stat"><motion.div key={v} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 20 }} style={{ fontSize: 26, lineHeight: '32px', fontWeight: 600 }}>{v}</motion.div><div className="gris" style={{ fontSize: 14, lineHeight: '18px' }}>{t}</div></div>;
  const note = (t: string) => <p className="note">{t}</p>;
  return (
    <Etape cle="options">
      <Nav titre="Undercover" versRetour={versRetour} droite={<Rond icone={CircleHelp} nom="Règles du jeu" onClick={() => setRegles(true)} />} />
      <div style={{ marginTop: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14 }}><IconeJeu nom="Undercover" taille={56} /><h1 style={{ fontSize: 24, lineHeight: '30px', fontWeight: 600, letterSpacing: '-.016em' }}>Vous êtes {n}</h1></div>
      <div style={{ marginTop: 16, display: 'flex', gap: 10 }}>{stat(n - infiltres, 'Civils')}{stat(r.undercovers, 'Undercover')}{stat(r.white ? 1 : 0, 'Mr. White')}</div>
      <Etiquette>Les mots</Etiquette>
      <Segments choix={[['soft', 'Soft'], ['hard', 'Hard'], ['mixte', 'Mixte']]} valeur={r.mots} changer={(mots) => changer({ mots })} />
      {note(NOTES[r.mots])}
      <Etiquette>Règles</Etiquette>
      <Bloc>
        <div className="ligne"><HatGlasses size={22} strokeWidth={1.8} /><span className="fl">Undercover</span><span className="gris">{r.undercovers}</span><Compteur quoi="Un undercover" bas={r.undercovers <= 1} haut={r.undercovers >= maxUndercovers(n, r.white)} moins={() => changer({ undercovers: r.undercovers - 1 })} plus={() => changer({ undercovers: r.undercovers + 1 })} /></div>
        <div className="ligne"><Timer size={22} strokeWidth={1.8} /><span className="fl">Débat</span><span className="gris">{r.minutes} min</span><Compteur quoi="Une minute" bas={r.minutes <= 1} haut={r.minutes >= 10} moins={() => changer({ minutes: r.minutes - 1 })} plus={() => changer({ minutes: r.minutes + 1 })} /></div>
        {n >= MIN_WHITE ? <Bascule icone={Ghost} oui={r.white} changer={(white) => changer({ white })}>Mr. White</Bascule>
          : <div className="ligne"><Ghost size={22} strokeWidth={1.8} /><span className="fl">Mr. White</span><span className="gris" style={{ fontSize: 15 }}>À partir de 4 joueurs</span></div>}
      </Bloc>
      <Etiquette>On compte</Etiquette>
      <Segments choix={[['gorgees', 'Des gorgées'], ['points', 'Des points']]} valeur={r.compte} changer={(compte) => changer({ compte })} />
      {note(r.compte === 'gorgees' ? 'L’abus d’alcool est dangereux pour la santé.' : 'Personne ne boit, on garde le score.')}
      <div className="pousse"><Bouton attend={attend} onClick={() => lancer(r)}>Distribuer les mots</Bouton></div>
    </Etape>
  );
}

// ------------------------------------------------------------- Carte secrète
/** Vrai tant que le doigt reste posé. Le moindre doute (appel, changement d'app) recache la carte. */
export function useMaintien() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!on) return;
    const cacher = () => setOn(false);
    const evenements = ['pointerup', 'pointercancel', 'blur'] as const;
    evenements.forEach((e) => addEventListener(e, cacher));
    document.addEventListener('visibilitychange', cacher);
    return () => { evenements.forEach((e) => removeEventListener(e, cacher)); document.removeEventListener('visibilitychange', cacher); };
  }, [on]);
  const montrer = () => { setOn(true); if (local.lire().vibrations) navigator.vibrate?.(8); };
  return {
    on,
    props: {
      onPointerDown: montrer, onPointerLeave: () => setOn(false), onBlur: () => setOn(false),
      onKeyDown: (e: { key: string; repeat: boolean }) => { if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) montrer(); }, onKeyUp: () => setOn(false),
      onContextMenu: (e: { preventDefault(): void }) => e.preventDefault(),
    },
  };
}
/** La taille suit le mot le plus long, pour qu'il ne soit jamais coupé. */
const tailleMot = (mot: string, max: number) => `min(${max}px, calc(${Math.floor(150 / Math.max(...mot.split(/[\s-]/).map((m) => m.length)))} * 1cqw))`;
export const Face = ({ mot, aide }: { mot: string | null; aide?: string }) => mot === null ? (
  <div className="face"><Ghost size={76} strokeWidth={1.2} /><h1 style={{ margin: '14px 0 8px', fontSize: 40, lineHeight: '44px', fontWeight: 600, letterSpacing: '-.025em' }}>Tu es<br />Mr. White</h1><p style={{ fontSize: 19, lineHeight: '25px', letterSpacing: 0 }}>Tu n’as pas de mot. Écoute les autres et fais semblant.</p></div>
) : (
  <div className="face"><p style={{ fontSize: 19 }}>Ton mot</p><h1 className="mot" style={{ fontSize: tailleMot(mot, 64) }}>{mot}</h1>{aide && <p className="face-aide">{aide}</p>}</div>
);
/** `face` et `titre` : la carte d'un autre jeu. */
export function CarteSecrete({ mot = null, neuf, boutons, face, titre = 'Undercover' }: { mot?: string | null; neuf?: boolean; boutons: ReactNode; face?: ReactNode; titre?: string }) {
  const { on, props } = useMaintien();
  return (
    <>
      <div className="carte-secrete">
        <motion.div key={on ? 'vue' : 'cachee'} className="carte-face" data-jeu={titre} initial={{ rotateY: on ? -80 : 80 }} animate={{ rotateY: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 30 }}>
          <div className="carte-titre">{titre}</div>
          {on ? face ?? <Face mot={mot} aide="Tu pourras le revoir pendant le débat." /> : (
            <div className="face"><EyeOff size={96} strokeWidth={0.9} /><p style={{ marginTop: 24, maxWidth: 280, fontSize: 28, lineHeight: '32px', fontWeight: 600, letterSpacing: '-.012em', textWrap: 'balance' }}>{neuf ? 'Nouveaux mots, nouvelle carte' : 'Personne ne regarde ton écran ?'}</p></div>
          )}
        </motion.div>
      </div>
      <div className="pousse" style={{ alignItems: 'center' }}>
        <button type="button" className="empreinte" data-on={on || undefined} aria-label="Maintenir pour voir ta carte" {...props}><Fingerprint size={50} strokeWidth={1.3} /></button>
        <p aria-hidden>{on ? 'Relâche pour cacher' : 'Maintiens pour voir ta carte'}</p>
        <div style={{ display: 'flex', width: '100%', gap: 10, marginTop: 4 }}>{boutons}</div>
      </div>
    </>
  );
}
/** « Ma carte », pendant le débat : la carte s'affiche par-dessus tant qu'on appuie. */
export function RevoirMaCarte({ mot = null, face, jeu }: { mot?: string | null; face?: ReactNode; jeu?: string }) {
  const { on, props } = useMaintien();
  return (
    <>
      <button type="button" className="bouton sec presse maintien" aria-label="Maintenir pour revoir ta carte" {...props}><span><Eye size={19} strokeWidth={1.8} />Ma carte</span></button>
      {on && createPortal(<motion.div className="carte-dessus" data-jeu={jeu} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 30 }}>{face ?? <Face mot={mot} aide="Relâche pour le cacher." />}</motion.div>, document.getElementById('app')!)}
    </>
  );
}
export function ChoisirCarte({ ouverte, fermer, gens, choisir }: { ouverte: boolean; fermer: () => void; gens: (Tete & { id: string })[]; choisir: (id: string) => void }) {
  return (
    <Feuille ouverte={ouverte} fermer={fermer} nom="Revoir une carte">
      <h2 style={{ padding: '20px 18px 12px', fontSize: 21, lineHeight: '26px', fontWeight: 600, textAlign: 'center' }}>Qui veut revoir sa carte ?</h2>
      <div className="places" style={{ padding: '6px 10px 22px' }}>{gens.map((g) => <button key={g.id} type="button" className="place presse" onClick={() => choisir(g.id)}><Avatar emoji={g.emoji} photo={g.photo} taille={60} /><span className="nom"><span>{g.prenom}</span></span></button>)}</div>
    </Feuille>
  );
}

// ------------------------------------------------------------- Passer le téléphone, qui commence
export const Rang = ({ children }: { children: ReactNode }) => <span className="gris rang">{children}</span>;
export const Temps = ({ ms }: { ms: number }) => <span className="rang" role="timer">{minutes(ms)}</span>;
export function GrandeTete({ qui, titre, texte, children }: { qui: Tete; titre: ReactNode; texte: ReactNode; children: ReactNode }) {
  return (
    <>
      <div className="grande-tete">
        <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 17 }}><Avatar emoji={qui.emoji} photo={qui.photo} taille={168} /></motion.div>
        <h1 className="h1" style={{ marginTop: 32 }}>{titre}</h1>
        <p className="sous">{texte}</p>
      </div>
      <div className="pousse">{children}</div>
    </>
  );
}
/** Le hasard fait défiler les têtes avant de s'arrêter sur celle qui commence. */
export function QuiCommence({ gens, qui, children }: { gens: Tete[]; qui: number; children: ReactNode }) {
  const [pas, setPas] = useState(() => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 11));
  useEffect(() => {
    if (!pas) { sentir('succes'); return; }
    const t = setTimeout(() => setPas(pas - 1), 60 + (11 - pas) ** 2 * 2.4);
    return () => clearTimeout(t);
  }, [pas]);
  const g = gens[(qui + pas) % gens.length];
  const trouve = pas === 0;
  return (
    <>
      <div className="grande-tete" aria-live="polite">
        <motion.div animate={trouve ? { scale: [1, 1.16, 1] } : { scale: 0.94 }} transition={trouve ? { duration: 0.45 } : { duration: 0.06 }}><Avatar emoji={g.emoji} photo={g.photo} taille={168} /></motion.div>
        <div style={{ visibility: trouve ? 'visible' : 'hidden' }}>
          <h1 className="h1" style={{ marginTop: 32 }}>{gens[qui].prenom}<br />commence</h1>
          <p className="sous">Le hasard a choisi. C’est {gens[qui].prenom} qui pose la première question.</p>
        </div>
      </div>
      <div className="pousse" style={{ visibility: trouve ? 'visible' : 'hidden' }}>{children}</div>
    </>
  );
}
/** Qui a fini, qui on attend. */
export function Presence({ gens }: { gens: (Tete & { id: string; fait: boolean; absent?: boolean })[] }) {
  return (
    <div className="bloc places presence">
      {gens.map((g) => (
        <div key={g.id} className="place" style={{ fontSize: 15, color: g.fait ? undefined : 'var(--texte2)' }}>
          <span style={{ position: 'relative', display: 'flex' }}>
            <span style={{ display: 'flex', opacity: g.fait ? 1 : 0.45, transition: 'opacity .3s' }}><Avatar emoji={g.emoji} photo={g.photo} taille={68} absent={g.absent} /></span>
            <AnimatePresence>{g.fait && <motion.span className="fait" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 18 }}><Check size={13} strokeWidth={3} /></motion.span>}</AnimatePresence>
          </span>
          <span className="nom"><span>{g.prenom}</span></span>
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------- Chronomètre
const minutes = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** Le temps qui reste. `zero` est appelé une fois, quand il est écoulé. */
export function useReste(finLe: number | null, zero?: () => void) {
  const [, setN] = useState(0);
  const appel = useRef(zero);
  appel.current = zero;
  useEffect(() => {
    if (finLe === null) return;
    let sonne = Date.now() >= finLe + 1500;
    const t = setInterval(() => {
      setN((x) => x + 1);
      if (!sonne && Date.now() >= finLe) { sonne = true; appel.current?.(); }
    }, 250);
    return () => clearInterval(t);
  }, [finLe]);
  return finLe === null ? 0 : Math.max(0, finLe - Date.now());
}
export function Chrono({ ms, total, petit }: { ms: number; total: number; petit?: boolean }) {
  const part = Math.min(1, ms / total);
  const urgent = ms > 0 && ms <= 10_500;
  return (
    <div className={petit ? 'chrono petit-chrono' : 'chrono'} role="timer" data-urgent={urgent || undefined}>
      <svg viewBox="0 0 336 336" aria-hidden><circle cx="168" cy="168" r="164" /><circle className="arc" cx="168" cy="168" r="164" pathLength="1" style={{ strokeDasharray: `${part} 1`, opacity: part ? 1 : 0 }} /></svg>
      <h1 key={urgent ? Math.ceil(ms / 1000) : 'calme'}>{minutes(ms)}</h1>
    </div>
  );
}

// ------------------------------------------------------------- Vote
export function ListeVote({ gens, choisi, choisir }: { gens: (Tete & { id: string })[]; choisi: string | null; choisir: (id: string) => void }) {
  return (
    <div className="bloc" role="radiogroup" aria-label="Vote">
      {gens.map((g) => (
        <button key={g.id} type="button" role="radio" aria-checked={g.id === choisi} className="ligne" style={{ minHeight: gens.length > 5 ? 62 : 72, fontSize: 19, letterSpacing: '-.012em', fontWeight: g.id === choisi ? 600 : 400 }} onClick={() => choisir(g.id)}>
          <Avatar emoji={g.emoji} photo={g.photo} taille={44} /><span className="fl">{g.prenom}</span><Coche oui={g.id === choisi} />
        </button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------- Qui sort ?
const reste = (n: number) => (n === 1 ? 'Il reste un infiltré parmi vous.' : `Il reste ${n} infiltrés parmi vous.`);
export function texteSortie(role: Role, essai: string | null, infiltres: number, gagnant: Gagnant | null) {
  const suite = gagnant === 'infiltres' ? 'Il ne reste qu’un civil.' : gagnant === 'civils' ? 'Il n’y a plus d’infiltré.' : reste(infiltres);
  if (role === 'white') return `${essai ? `« ${essai} », ce n’est pas le bon mot.` : 'Pas de réponse.'} ${suite}`;
  return `${role === 'civil' ? 'Raté.' : 'Bien vu.'} ${suite}`;
}
export const Gorgee = ({ children, combien = '1 gorgée' }: { children: ReactNode; combien?: string }) => <Bloc><div className="ligne" style={{ minHeight: 60 }}><Beer size={22} strokeWidth={1.8} /><span className="fl" style={{ whiteSpace: 'normal' }}>{children}</span><span className="gris">{combien}</span></div></Bloc>;
export function Sortie({ qui, role, texte, children }: { qui: Tete; role: Role; texte: string; children: ReactNode }) {
  const { icone: I, nom } = ROLES[role];
  return (
    <>
      <div className="grande-tete">
        <motion.div initial={{ scale: 1.25, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}><Avatar emoji={qui.emoji} photo={qui.photo} taille={160} /></motion.div>
        <motion.div className="role" data-role={role} initial={{ scale: 0, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 15, delay: 0.7 }}><I size={21} strokeWidth={1.8} />{nom}</motion.div>
        <h1 className="h1" style={{ marginTop: 12 }}>{qui.prenom} sort de la partie</h1>
        <p className="sous" style={{ marginTop: 10 }}>{texte}</p>
      </div>
      <div className="pousse">{children}</div>
    </>
  );
}
export function Egalite({ egaux, children }: { egaux: Tete[]; children: ReactNode }) {
  return (
    <>
      <div className="grande-tete">
        {egaux.length > 1 ? <div className="egaux">{egaux.slice(0, 3).map((g, i) => <motion.span key={i} initial={{ x: i ? 60 : -60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}><Avatar emoji={g.emoji} photo={g.photo} taille={egaux.length > 2 ? 104 : 128} /></motion.span>)}</div>
          : <motion.span className="egal" initial={{ rotate: -16, scale: 0.6, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 12 }}>=</motion.span>}
        <h1 className="h1" style={{ marginTop: 32 }}>Égalité</h1>
        <p className="sous">Personne ne sort. On reprend le débat.</p>
      </div>
      <div className="pousse">{children}</div>
    </>
  );
}
export function Deviner({ valider, attend }: { valider: (mot: string) => void; attend?: boolean }) {
  const [essai, setEssai] = useState('');
  const envoyer = (e: FormEvent) => { e.preventDefault(); if (essai.trim() && !attend) valider(essai); };
  return (
    <form onSubmit={envoyer} style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <div className="rose" style={{ display: 'flex', justifyContent: 'center', marginTop: '4vh' }}><motion.span animate={{ y: [0, -7, 0] }} transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}><Ghost size={84} strokeWidth={1.3} /></motion.span></div>
      <h1 className="h1" style={{ marginTop: 18 }}>Devine leur mot</h1>
      <p className="sous" style={{ marginBottom: 28 }}>Si tu trouves, tu gagnes la partie.</p>
      <input className="deviner" aria-label="Le mot des civils" placeholder="Le mot des civils" value={essai} maxLength={40} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" onChange={(e) => setEssai(e.target.value)} />
      <p className="note">Un seul essai. Les accents ne comptent pas.</p>
      <div className="pousse"><Bouton type="submit" attend={attend} desactive={!essai.trim()}>Valider</Bouton></div>
    </form>
  );
}

// ------------------------------------------------------------- Fin de partie
const TITRES: Record<Gagnant, string> = { civils: 'Les civils ont gagné', infiltres: 'Les infiltrés ont gagné', white: 'Mr. White a trouvé le mot' };
export type JoueurFin = Tete & { id: string; role: Role; parti?: boolean; score: number };
export function Fin({ gagnant, mots, joueurs, compte, profil, children }: { gagnant: Gagnant; mots: [string, string]; joueurs: JoueurFin[]; compte: Reglages['compte']; profil?: number; children: ReactNode }) {
  // Première partie finie : l'accueil proposera d'ajouter l'app à l'écran d'accueil.
  useEffect(() => { if (local.lire().installer === 'non') local.changer({ installer: 'propose' }); }, []);
  const gagnants = joueurs.filter((j) => aGagne(j.role, gagnant));
  const perdants = joueurs.filter((j) => !aGagne(j.role, gagnant) && !j.parti);
  const scores = joueurs.filter((j) => !j.parti && j.score > 0).sort((a, b) => b.score - a.score);
  const t = Math.min(gagnants.length < 3 ? 84 : 68, Math.floor(320 / (gagnants.length * 0.8 + 0.2)));
  const points = Math.round(useCompteur(profil ?? 0));
  useEffect(() => { sentir('succes'); }, []);
  const partager = async () => {
    const text = `Undercover : ${TITRES[gagnant].toLowerCase()}. Les mots étaient « ${mots[0]} » et « ${mots[1]} ».`;
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); dire('Résultat copié'); } } catch (e) { if ((e as Error).name !== 'AbortError') dire('Le résultat n’a pas pu être copié', true); }
  };
  const mot = (titre: string, m: string, clair: boolean) => <div className="mot-fin" data-clair={clair || undefined}><span>{titre}</span><b style={{ fontSize: tailleMot(m, 28) }}>{m}</b></div>;
  return (
    <>
      <Nav titre="Fin de partie" sansRetour droite={<Rond icone={Share} nom="Partager le résultat" onClick={() => void partager()} />} />
      <div className="pile" style={{ marginTop: 18, justifyContent: 'center', '--t': `${t}px`, '--sur': 'var(--fond)' } as object}>
        {gagnants.map((g, i) => <motion.span key={g.id} style={{ display: 'flex' }} initial={{ y: 40, scale: 0.4, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 14, delay: 0.15 + i * 0.09 }}><Avatar emoji={g.emoji} photo={g.photo} taille={t} /></motion.span>)}
      </div>
      <h1 className="h1" style={{ margin: '14px 0 20px' }}>{TITRES[gagnant]}</h1>
      <div style={{ display: 'flex', gap: 12 }}>{mot('Civils', mots[0], false)}{mot('Undercover', mots[1], true)}</div>
      {compte === 'points' ? (scores.length > 0 && <>
        <Etiquette>Le score de la soirée</Etiquette>
        <Bloc>{scores.map((j) => <div key={j.id} className="ligne"><Avatar emoji={j.emoji} photo={j.photo} taille={38} /><span className="fl">{j.prenom}</span><span className="gris">{pluriel(j.score, 'point')}</span></div>)}</Bloc>
      </>) : (perdants.length > 0 && <>
        <Etiquette>À boire</Etiquette>
        <Bloc>{perdants.length < 3 ? perdants.map((j) => <div key={j.id} className="ligne" style={{ minHeight: 60 }}><Avatar emoji={j.emoji} photo={j.photo} taille={40} /><span className="fl">{j.prenom}</span><span className="gris">2 gorgées</span></div>)
          : <div className="ligne" style={{ minHeight: 60, justifyContent: 'space-between', ...(perdants.length > 4 && { flexWrap: 'wrap', gap: '6px 14px', padding: '12px 18px' }) }}><Pile emojis={perdants.map((j) => j.emoji)} taille={perdants.length > 6 ? 30 : 34} /><span className="gris" style={{ whiteSpace: 'nowrap' }}>2 gorgées chacun</span></div>}</Bloc>
      </>)}
      {profil !== undefined && <><div style={{ height: 12 }} /><Bloc><div className="ligne" style={{ minHeight: 60 }}><span className="rond rose" style={{ width: 40, height: 40 }}><Trophy size={21} strokeWidth={1.8} /></span><span className="fl">Sur ton profil</span><span className="gris">+{points} points</span></div></Bloc></>}
      <div className="pousse" style={{ gap: 10 }}>{children}</div>
    </>
  );
}
