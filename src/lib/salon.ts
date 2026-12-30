import { useEffect } from 'react';
import { jeuDe } from '../jeux/catalogue';
import { local } from './local';
import { creerMagasin } from './magasin';
import { sentir } from './sensations';
import * as serveur from './serveur';

/** `perdu` : plus de réseau. `parti` : retiré du salon, ou salon fermé. */
type Etat = { code: string; salon: serveur.Salon | null; etat: 'charge' | 'ok' | 'perdu' | 'parti'; presents: Set<string> | null; bonjours: (serveur.Bonjour & { cle: number })[]; finLe: number | null };
export const salonEnCours = creerMagasin<Etat>({ code: '', salon: null, etat: 'charge', presents: null, bonjours: [], finLe: null });

/** La partie affichée par ce salon, quel que soit le jeu. */
export const jeuEnCours = (s: serveur.Salon) => s.partie ?? s.purple ?? s.loup ?? s.ambiance ?? null;

let canal: Awaited<ReturnType<typeof serveur.ecouterSalon>> | undefined;
let tour = 0;
let lecture = 0;
let cle = 0;

/** Relit la vue du salon. Le numéro de version évite de remplacer du neuf par du vieux. */
export async function relire() {
  const { code } = salonEnCours.lire();
  const ici = tour;
  const n = ++lecture;
  try {
    const s = await serveur.lireSalon(code);
    if (ici !== tour || n < lecture) return;
    if (s) s.jeu = jeuDe(s.jeu).nom;
    const avant = salonEnCours.lire().salon;
    if (!s || s.statut === 'ferme') { if (local.lire().salon === code) local.changer({ salon: '' }); return salonEnCours.changer({ etat: 'parti' }); }
    if (avant && s.version < avant.version) return;
    if (avant) {
      if (s.places.length > avant.places.length) sentir('arrivee');
      else if (s.places.length < avant.places.length) sentir('depart');
    }
    // L'heure de fin est calculée ici, à partir du temps restant : l'horloge du téléphone peut être fausse.
    const reste = jeuEnCours(s)?.reste ?? null;
    const neuve = reste === null ? null : Date.now() + reste;
    const { finLe } = salonEnCours.lire();
    salonEnCours.changer({ salon: s, etat: 'ok', finLe: neuve !== null && finLe !== null && Math.abs(neuve - finLe) < 900 ? finLe : neuve });
    if (local.lire().salon !== code) local.changer({ salon: code });
    if (!canal) await ecouter(s, ici);
  } catch (e) {
    if (ici === tour && e instanceof serveur.Erreur && e.code === 'reseau') salonEnCours.changer({ etat: 'perdu' });
  }
}

async function ecouter(s: serveur.Salon, ici: number) {
  const moi = s.places.find((p) => p.moi);
  if (!moi) return;
  let deja = false;
  const c = await serveur.ecouterSalon(s.id, moi.id, {
    maj: () => void relire(),
    presents: (presents) => salonEnCours.changer({ presents }),
    // À chaque reconnexion on relit tout : c'est ce qui rattrape une coupure.
    relie: (ok) => { if (ok && deja) void relire(); if (ok) deja = true; },
    bonjour,
  });
  if (ici === tour && !canal) canal = c;
  else c.fermer();
}

function bonjour(b: serveur.Bonjour) {
  const k = ++cle;
  salonEnCours.changer((e) => ({ bonjours: [...e.bonjours.slice(-14), { ...b, cle: k }] }));
  setTimeout(() => salonEnCours.changer((e) => ({ bonjours: e.bonjours.filter((x) => x.cle !== k) })), 2400);
}
export function saluer(emoji: string) {
  const place = salonEnCours.lire().salon?.places.find((p) => p.moi)?.id;
  if (!place) return;
  const b = { emoji, place };
  bonjour(b);
  canal?.saluer(b);
  sentir('emoji');
}

function arreter() {
  tour++;
  canal?.fermer();
  canal = undefined;
}

/** Suit un salon tant que l'écran affiché en fait partie. */
export function useSuivreSalon(code: string | null) {
  useEffect(() => {
    if (!code) return;
    tour++;
    salonEnCours.changer((e) => ({ code, salon: e.salon?.code === code ? e.salon : null, etat: e.salon?.code === code ? 'ok' : 'charge', presents: null, bonjours: [], finLe: e.salon?.code === code ? e.finLe : null }));
    void relire();
    const vie = setInterval(() => {
      const { salon } = salonEnCours.lire();
      if (salon && document.visibilityState === 'visible') void serveur.signeDeVie(salon.id).catch(() => {});
    }, 20_000);
    // Filet de sécurité si le temps réel est bloqué par le réseau.
    const filet = setInterval(() => { if (document.visibilityState === 'visible') void relire(); }, 8_000);
    const revenir = () => { if (document.visibilityState === 'visible') void relire(); };
    const coupe = () => salonEnCours.changer({ etat: 'perdu' });
    document.addEventListener('visibilitychange', revenir);
    addEventListener('online', revenir);
    addEventListener('offline', coupe);
    return () => {
      arreter();
      clearInterval(vie);
      clearInterval(filet);
      document.removeEventListener('visibilitychange', revenir);
      removeEventListener('online', revenir);
      removeEventListener('offline', coupe);
    };
  }, [code]);
}

export const photoMasqueePourMoi = (place: serveur.Place) => local.lire().photosMasquees.includes(place.photo ?? '');
