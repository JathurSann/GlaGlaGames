import { local } from './local';

let audio: AudioContext | undefined;
/** Petits sons synthétisés : rien à télécharger. */
function note(frequence: number, quand: number, duree = 0.12, volume = 0.06) {
  if (!audio) return;
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.type = 'sine';
  o.frequency.value = frequence;
  const t = audio.currentTime + quand;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(volume, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + duree);
}
const SONS = { arrivee: [523, 784], depart: [523, 392], emoji: [880], succes: [523, 659, 784], erreur: [220, 196], temps: [988, 988, 988] };

export function sentir(quoi: keyof typeof SONS) {
  const r = local.lire();
  if (r.vibrations) navigator.vibrate?.(quoi === 'erreur' ? [12, 60, 12] : quoi === 'temps' ? [90, 70, 90, 70, 160] : 10);
  if (!r.sons) return;
  try {
    audio ??= new AudioContext();
    void audio.resume();
    SONS[quoi].forEach((f, i) => note(f, i * 0.08));
  } catch {
    // Pas de son sur ce navigateur.
  }
}
