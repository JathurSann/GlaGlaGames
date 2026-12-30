import { Check, ChevronLeft, ChevronRight, CircleAlert, Eye, EyeOff, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { retour } from '../lib/chemin';
import { emojiLibre, fondEmoji } from '../lib/emojis';
import { photo as chargerPhoto } from '../lib/serveur';
import { jeuDe } from '../jeux/catalogue';

export { emojiLibre };
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

export function Bouton({ children, genre = '', icone: I, attend, desactive, onClick, type = 'button' }: {
  children: ReactNode; genre?: string; icone?: LucideIcon; attend?: boolean; desactive?: boolean; onClick?: () => void; type?: 'button' | 'submit';
}) {
  return (
    <button type={type} className={cx('bouton presse', genre)} disabled={desactive || attend} data-attend={attend || undefined} aria-busy={attend || undefined} onClick={onClick}>
      <span>{I && <I size={19} strokeWidth={1.8} />}{children}</span>
      {attend && <i className="tourne" />}
    </button>
  );
}
export function Rond({ icone: I, nom, onClick, classe, taille = 21 }: { icone: LucideIcon; nom: string; onClick?: () => void; classe?: string; taille?: number }) {
  return <button type="button" className={cx('rond presse', classe)} aria-label={nom} onClick={onClick}><I size={taille} strokeWidth={1.8} /></button>;
}
export const Lien = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => <button type="button" className="lien" onClick={onClick}>{children}</button>;

export function Nav({ titre = '', versRetour, sansRetour, droite }: { titre?: string; versRetour?: string | (() => void); sansRetour?: boolean; droite?: ReactNode }) {
  return (
    <header className="nav">
      {sansRetour ? <span className="nav-vide" /> : <Rond icone={ChevronLeft} nom="Retour" onClick={() => (typeof versRetour === 'function' ? versRetour() : retour(versRetour))} />}
      <div className="nav-titre">{titre}</div>
      {droite ?? <span className="nav-vide" />}
    </header>
  );
}
export const Entete = ({ titre, droite }: { titre: string; droite?: ReactNode }) => <header className="nav"><h1 className="grand">{titre}</h1>{droite}</header>;

export const Titre = ({ children, sous }: { children: ReactNode; sous?: ReactNode }) => (
  <div className="monte" style={{ margin: '14px 0 0' }}><h1 className="h1">{children}</h1>{sous && <p className="sous">{sous}</p>}</div>
);
export const Etiquette = ({ children }: { children: ReactNode }) => <div className="etiquette">{children}</div>;
export const Bloc = ({ children }: { children: ReactNode }) => <div className="bloc">{children}</div>;
export const Alerte = ({ children }: { children?: ReactNode }) => children
  ? <motion.div role="alert" className="erreur" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ type: 'spring', stiffness: 700, damping: 12 }}><CircleAlert size={17} />{children}</motion.div>
  : null;

export function Ligne({ icone: I, children, valeur, danger, chevron, onClick }: { icone?: LucideIcon; children: ReactNode; valeur?: ReactNode; danger?: boolean; chevron?: boolean; onClick?: () => void }) {
  return (
    <button type="button" className={cx('ligne', danger && 'danger')} onClick={onClick}>
      {I && <I size={22} strokeWidth={1.8} />}<span className="fl">{children}</span>
      {valeur && <span className="gris">{valeur}</span>}
      {chevron && <ChevronRight className="gris chevron" size={19} />}
    </button>
  );
}
export function Bascule({ icone: I, children, oui, changer }: { icone: LucideIcon; children: ReactNode; oui: boolean; changer: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={oui} className="ligne" style={{ paddingRight: 16 }} onClick={() => changer(!oui)}>
      <I size={22} strokeWidth={1.8} /><span className="fl">{children}</span><span className="bascule" data-oui={oui || undefined}><i /></span>
    </button>
  );
}
export function Segments<T extends string>({ choix, valeur, changer }: { choix: [T, string][]; valeur: T; changer: (v: T) => void }) {
  const id = useId();
  return (
    <div className="segments" role="group">
      {choix.map(([k, t]) => (
        <button key={k} type="button" aria-pressed={k === valeur} onClick={() => changer(k)}>
          {k === valeur && <motion.i layoutId={id} className="pastille" transition={{ type: 'spring', stiffness: 520, damping: 38 }} />}<span>{t}</span>
        </button>
      ))}
    </div>
  );
}
export const Coche = ({ oui }: { oui: boolean }) => <span className="choix" data-oui={oui || undefined}><Check size={17} strokeWidth={2.6} /></span>;

export function Champ({ icone: I, nom, valeur, changer, erreur, motDePasse, avant, ...reste }: {
  icone?: LucideIcon; nom: string; valeur: string; changer: (v: string) => void; erreur?: string; motDePasse?: boolean; avant?: ReactNode;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) {
  const [vu, setVu] = useState(false);
  return (
    <div>
      <label className="champ" data-erreur={erreur ? '' : undefined}>
        {avant}{I && <I size={21} strokeWidth={1.8} />}
        <input aria-label={nom} placeholder={nom} value={valeur} onChange={(e) => changer(e.target.value)} aria-invalid={!!erreur} {...reste} type={motDePasse ? (vu ? 'text' : 'password') : reste.type} />
        {motDePasse && <Rond classe="nu" icone={vu ? EyeOff : Eye} nom={vu ? 'Cacher le mot de passe' : 'Afficher le mot de passe'} onClick={() => setVu(!vu)} />}
      </label>
      <Alerte>{erreur}</Alerte>
    </div>
  );
}

/** Photo, sinon emoji, sinon initiale. */
export function Avatar({ emoji, photo, adresse, initiale, taille = 36, absent, fond }: { emoji?: string; photo?: string | null; adresse?: string | null; initiale?: string; taille?: number; absent?: boolean; fond?: string }) {
  const [chargee, setChargee] = useState<{ chemin: string; adresse: string } | null>(null);
  useEffect(() => {
    if (!photo) return;
    let la = true;
    chargerPhoto(photo).then((a) => la && setChargee({ chemin: photo, adresse: a }), () => {});
    return () => { la = false; };
  }, [photo]);
  const src = adresse ?? (photo && chargee?.chemin === photo ? chargee.adresse : null);
  return (
    <span className="avatar" aria-hidden data-absent={absent || undefined}
      style={{ width: taille, height: taille, fontSize: Math.floor(taille * (initiale ? 0.42 : 0.56)), background: fond ?? (initiale ? '#5E0C3D' : fondEmoji(emoji ?? '')), fontWeight: 600 }}>
      {src ? <img src={src} alt="" /> : initiale ? initiale[0]?.toUpperCase() : emoji}
    </span>
  );
}
export const Pile = ({ emojis, taille, sur }: { emojis: string[]; taille: number; sur?: string }) => (
  <span className="pile" style={{ '--t': `${taille}px`, '--sur': sur } as object}>{emojis.map((e, i) => <span key={i}><Avatar emoji={e} taille={taille} /></span>)}</span>
);
export function IconeJeu({ nom, taille }: { nom: string; taille: number }) {
  const { icone: I, fond, encre } = jeuDe(nom);
  return <span className="icone-jeu" aria-hidden style={{ width: taille, height: taille, borderRadius: taille * 0.3, background: fond, color: encre }}><I size={Math.floor(taille * 0.58)} strokeWidth={1.9} /></span>;
}
export const Pastille = ({ icone: I, danger }: { icone: LucideIcon; danger?: boolean }) => (
  <motion.span className="pastille-ronde" aria-hidden initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 16, delay: 0.12 }} style={danger ? { color: 'var(--erreur)' } : undefined}>
    <I size={56} strokeWidth={1.5} />
  </motion.span>
);

/** Écran avec un symbole, un titre, une phrase et des boutons en bas. */
export function Message({ symbole, titre, children, boutons, nav }: { symbole: ReactNode; titre: ReactNode; children: ReactNode; boutons: ReactNode; nav?: ReactNode }) {
  return (
    <div className="corps centre">
      {nav}<div style={{ marginTop: nav ? '11vh' : '19vh' }}>{symbole}</div>
      <div className="monte" style={{ marginTop: 28, maxWidth: 340 }}><h1 className="h1">{titre}</h1><p className="sous" style={{ marginTop: 8 }}>{children}</p></div>
      <div className="pousse">{boutons}</div>
    </div>
  );
}

export function GrilleEmojis({ emojis, valeur, changer, rangee }: { emojis: string[]; valeur: string; changer: (e: string) => void; rangee?: boolean }) {
  const id = useId();
  return (
    <div role="group" aria-label="Ton emoji" className="grille-emojis" style={rangee ? { gridTemplateColumns: 'repeat(5,1fr)', borderRadius: 36, padding: '12px 14px' } : undefined}>
      {emojis.map((e) => (
        <button key={e} type="button" className="emoji presse" aria-label={e} aria-pressed={e === valeur} onClick={() => changer(e)}>
          {e === valeur && <motion.i layoutId={id} className="fond-choix" transition={{ type: 'spring', stiffness: 480, damping: 30 }} />}<b>{e}</b>
        </button>
      ))}
    </div>
  );
}

/** Les nombres montent jusqu'à leur valeur. */
export function useCompteur(cible: number) {
  const [n, setN] = useState(cible);
  const avant = useRef(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setN(cible); return; }
    const de = avant.current;
    const debut = performance.now();
    let f = 0;
    const pas = (t: number) => {
      const k = Math.min(1, (t - debut) / 700);
      setN(de + (cible - de) * (1 - (1 - k) ** 3));
      if (k < 1) f = requestAnimationFrame(pas);
      else avant.current = cible;
    };
    f = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(f);
  }, [cible]);
  return n;
}
