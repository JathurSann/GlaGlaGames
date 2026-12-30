import { useSyncExternalStore } from 'react';

/** Un petit magasin d'état partagé entre les écrans. */
export function creerMagasin<T extends object>(depart: T) {
  let etat = depart;
  const abonnes = new Set<() => void>();
  const lire = () => etat;
  return {
    lire,
    changer(x: Partial<T> | ((e: T) => Partial<T>)) {
      etat = { ...etat, ...(typeof x === 'function' ? x(etat) : x) };
      abonnes.forEach((f) => f());
    },
    abonner(f: () => void) {
      abonnes.add(f);
      return () => void abonnes.delete(f);
    },
    utiliser: () => useSyncExternalStore((f) => { abonnes.add(f); return () => void abonnes.delete(f); }, lire),
  };
}
