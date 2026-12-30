import { useEffect, useRef, useState, type ReactNode } from 'react';
import { salonEnCours } from '../lib/salon';
import { sentir } from '../lib/sensations';
import * as serveur from '../lib/serveur';
import { Bouton } from '../ui/base';
import { Bandeau, Bandeaux, type Tete } from './undercover/pieces';

type Annonce = { cle: string; genre: 'depart' | 'hote'; id: string };
/**
 * Ce qui arrive pendant une partie en salon : un départ, un réseau perdu, un nouvel hôte.
 * `role` ajoute une phrase sur celui qui part. `avant` et `apres` : les bandeaux propres au jeu, avant ou après l'alerte de réseau.
 */
export function Annonces({ salon, partie, joueurs, fini, suite, role, agir, tete, avant: duJeu, apres }: {
  salon: serveur.Salon; partie: string; joueurs: { id: string; parti: boolean; sorti?: boolean }[]; fini: boolean; suite: string; role?: (id: string) => string;
  agir: (f: () => Promise<unknown>) => void; tete: (id: string) => Tete; avant?: ReactNode; apres?: ReactNode;
}) {
  const { presents, etat } = salonEnCours.utiliser();
  const [file, setFile] = useState<Annonce[]>([]);
  const [ignores, setIgnores] = useState<string[]>([]);
  const [lents, setLents] = useState<string[]>([]);
  const hote = salon.je_suis_hote;
  const avant = useRef<{ id: string; partis: string[]; hote: boolean } | null>(null);
  useEffect(() => {
    const partis = joueurs.filter((j) => j.parti).map((j) => j.id);
    const a = avant.current;
    avant.current = { id: partie, partis, hote };
    // Une nouvelle partie : les départs de la précédente ne concernent plus personne.
    if (a && a.id !== partie) setFile([]);
    if (!a || a.id !== partie) return;
    const neufs = partis.filter((id) => !a.partis.includes(id));
    if (neufs.length) sentir('depart');
    const devenu = hote && !a.hote;
    setFile((f) => [...f, ...(devenu ? [{ cle: `hote${neufs[0] ?? ''}`, genre: 'hote' as const, id: neufs[0] ?? '' }] : []), ...neufs.slice(devenu ? 1 : 0).map((id) => ({ cle: `depart${id}`, genre: 'depart' as const, id }))]);
  }, [joueurs, partie, hote]);

  // Une coupure de quelques secondes ne mérite pas d'alerte.
  const coupes = hote && etat === 'ok' && presents && !fini ? salon.places.filter((x) => x.avec_telephone && !x.moi && !presents.has(x.id) && joueurs.some((j) => j.id === x.id && !j.sorti && !j.parti)).map((x) => x.id).join() : '';
  useEffect(() => {
    setLents([]);
    setIgnores((i) => i.filter((id) => coupes.includes(id)));
    if (!coupes) return;
    const t = setTimeout(() => setLents(coupes.split(',')), 10_000);
    return () => clearTimeout(t);
  }, [coupes]);

  const phrase = (id: string) => (role ? `${role(id)} ` : '');
  const lire = () => setFile((f) => f.slice(1));
  const ok = <Bouton genre="sec" onClick={lire}>D’accord</Bouton>;
  const coupe = lents.find((id) => !ignores.includes(id));
  const un = file.find((x) => !x.id || joueurs.some((j) => j.id === x.id));
  return (
    <Bandeaux>
      {un?.genre === 'hote' ? <Bandeau key={un.cle} cle={un.cle} qui={un.id ? tete(un.id) : salon.places.find((x) => x.moi)!} titre="C’est toi l’hôte maintenant" texte={un.id ? `${tete(un.id).prenom} a quitté la partie. ${phrase(un.id)}`.trim() : 'Tu fais avancer la partie.'}>{ok}</Bandeau>
        : un ? <Bandeau key={un.cle} cle={un.cle} qui={tete(un.id)} titre={`${tete(un.id).prenom} a quitté la partie`} texte={`${phrase(un.id)}${suite}`}>{ok}</Bandeau>
        : duJeu ? duJeu
        : coupe && tete(coupe) ? (
          <Bandeau key={`reseau${coupe}`} cle={`reseau${coupe}`} qui={tete(coupe)} titre={`${tete(coupe).prenom} n’a plus de réseau`} texte="Sa place est gardée.">
            <Bouton genre="sec" onClick={() => setIgnores((i) => [...i, coupe])}>Attendre</Bouton><Bouton onClick={() => agir(() => serveur.retirerPlace(coupe))}>Continuer sans</Bouton>
          </Bandeau>)
        : !hote && salon.hote_absent && !fini && !ignores.includes('hote') ? (
          <Bandeau key="absent" cle="absent" qui={salon.places.find((x) => x.hote) ?? salon.places[0]} titre="L’hôte ne répond plus" texte="Quelqu’un peut prendre sa place.">
            <Bouton genre="sec" onClick={() => setIgnores((i) => [...i, 'hote'])}>Attendre</Bouton><Bouton onClick={() => agir(() => serveur.reprendreHote(salon.id))}>Devenir l’hôte</Bouton>
          </Bandeau>)
        : apres ?? null}
    </Bandeaux>
  );
}
