/** Règles des points, communes au profil et aux écrans d'aide. */
export const SEUILS = [0, 100, 300, 600, 1000, 1500];

export function niveau(points: number) {
  let n = 1;
  while (n < SEUILS.length && points >= SEUILS[n]) n++;
  const bas = SEUILS[n - 1];
  const haut = SEUILS[n] as number | undefined;
  return { niveau: n, bas, haut, reste: haut === undefined ? 0 : haut - points, part: haut === undefined ? 1 : (points - bas) / (haut - bas) };
}

export const nombre = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
export const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
export const rang = (n: number) => (n === 1 ? '1er' : `${n}e`);

export const CODE = /^[A-HJ-NP-Z2-9]{4}$/;
export const nettoyerCode = (t: string) => t.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 4);

/** Lit un QR code : soit l'adresse d'un salon, soit le code seul. */
export function codeDuQr(texte: string): string | null {
  const t = texte.trim();
  const m = /#\/r\/([A-Za-z0-9]{4})\/?$/.exec(t);
  const c = (m ? m[1] : t).toUpperCase();
  return CODE.test(c) ? c : null;
}

/** « Hier soir », « Aujourd'hui » ou « Samedi 19 décembre ». Une partie finie avant 6 h compte pour la veille au soir. */
export function jour(d: Date, maintenant = new Date()) {
  const debut = (x: Date) => { const y = new Date(x.getTime() - 6 * 3600e3); return new Date(y.getFullYear(), y.getMonth(), y.getDate()); };
  const a = debut(d);
  const ecart = Math.round((debut(maintenant).getTime() - a.getTime()) / 864e5);
  if (ecart === 0) return 'Aujourd’hui';
  if (ecart === 1) return d.getHours() >= 18 || d.getHours() < 6 ? 'Hier soir' : 'Hier';
  const t = a.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return t[0].toUpperCase() + t.slice(1);
}
