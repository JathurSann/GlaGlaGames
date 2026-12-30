import { useEffect, useState } from 'react';

const synthese = typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis;
/** La meilleure voix française du téléphone, de préférence de France et déjà installée. */
function trouver() {
  const fr = synthese?.getVoices().filter((v) => /^fr/i.test(v.lang)) ?? [];
  const note = (v: SpeechSynthesisVoice) => (/fr[-_]fr/i.test(v.lang) ? 4 : 0) + (v.localService ? 2 : 0) + (v.default ? 1 : 0);
  return fr.sort((a, b) => note(b) - note(a))[0];
}
/** Vrai, faux, ou null tant que le téléphone n'a pas encore donné la liste de ses voix. */
export function useVoix(): boolean | null {
  const [la, setLa] = useState<boolean | null>(() => (!synthese ? false : trouver() ? true : null));
  useEffect(() => {
    if (!synthese) return;
    const lire = () => { if (trouver()) setLa(true); else if (synthese.getVoices().length) setLa(false); };
    lire();
    synthese.addEventListener?.('voiceschanged', lire);
    const t = setTimeout(() => setLa(!!trouver()), 2500);
    return () => { synthese.removeEventListener?.('voiceschanged', lire); clearTimeout(t); };
  }, []);
  return la;
}
/** Lit ces phrases l'une après l'autre. Sur iPhone, la première doit suivre un appui sur un bouton. */
export function parler(...phrases: string[]) {
  const voix = trouver();
  if (!synthese || !voix) return;
  synthese.cancel();
  for (const t of phrases) {
    const u = new SpeechSynthesisUtterance(t);
    u.voice = voix;
    u.lang = voix.lang;
    u.rate = 0.92;
    synthese.speak(u);
  }
}
export const seTaire = () => synthese?.cancel();
