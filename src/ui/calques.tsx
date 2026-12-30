import { Check, CircleAlert } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { creerMagasin } from '../lib/magasin';
import { sentir } from '../lib/sensations';
import { Bouton } from './base';

/** Feuille d'actions. On la ferme avec le bouton, en touchant le fond ou en la tirant vers le bas. */
export function Feuille({ ouverte, fermer, nom, children, annuler = 'Annuler' }: { ouverte: boolean; fermer: () => void; nom: string; children: ReactNode; annuler?: string }) {
  const boite = useRef<HTMLDivElement>(null);
  const fermeture = useRef(fermer);
  fermeture.current = fermer;
  useEffect(() => {
    if (!ouverte) return;
    const avant = document.activeElement as HTMLElement | null;
    boite.current?.focus({ preventScroll: true });
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fermeture.current();
      if (e.key !== 'Tab' || !boite.current) return;
      const f = [...boite.current.querySelectorAll<HTMLElement>('button:not(:disabled), input')];
      const i = f.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0]?.focus(); }
    };
    addEventListener('keydown', touche);
    return () => { removeEventListener('keydown', touche); avant?.focus({ preventScroll: true }); };
  }, [ouverte]);
  return createPortal(
    <AnimatePresence>
      {ouverte && <motion.div key="voile" className="voile-feuille" onClick={fermer} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }} />}
      {ouverte && (
        <motion.div key="feuille" ref={boite} tabIndex={-1} role="dialog" aria-modal aria-label={nom} className="feuille" style={{ outline: 'none' }}
          initial={{ y: '110%' }} animate={{ y: 0 }} exit={{ y: '115%', transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }} transition={{ type: 'spring', stiffness: 420, damping: 36 }}
          drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.04, bottom: 0.9 }}
          onDragEnd={(_, i) => { if (i.offset.y > 90 || i.velocity.y > 500) fermer(); }}>
          <div className="feuille-corps">{children}</div>
          <div style={{ display: 'flex' }}><Bouton genre="sec" onClick={fermer}>{annuler}</Bouton></div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.getElementById('app')!,
  );
}

const toast = creerMagasin<{ texte: string; souci: boolean; cle: number }>({ texte: '', souci: false, cle: 0 });
let minuteur = 0;
export function dire(texte: string, souci = false) {
  clearTimeout(minuteur);
  toast.changer((t) => ({ texte, souci, cle: t.cle + 1 }));
  if (souci) sentir('erreur');
  minuteur = window.setTimeout(() => toast.changer({ texte: '' }), 3200);
}
export function Toast() {
  const { texte, souci, cle } = toast.utiliser();
  return (
    <div className="toast" role="status">
      <AnimatePresence mode="popLayout">
        {texte && (
          <motion.div key={cle} className="verre" initial={{ y: -60, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -60, opacity: 0, scale: 0.9 }} transition={{ type: 'spring', stiffness: 420, damping: 28 }}>
            {souci ? <CircleAlert size={18} color="var(--erreur)" /> : <Check size={18} color="var(--lien)" />}{texte}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
