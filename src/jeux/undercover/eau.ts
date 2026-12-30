import { aller } from '../../lib/chemin';
import { local } from '../../lib/local';

/** Au début d'une partie avec alcool, on lance le compte à rebours de la pause eau. */
export function commencerEau(compte: 'gorgees' | 'points') {
  if (compte === 'gorgees' && Date.now() - local.lire().eau > 6 * 3600e3) local.changer({ eau: Date.now() });
}
/** Entre deux parties : une pause toutes les 30 minutes. Elle s'affiche par-dessus l'écran suivant. */
export function pauseEau(compte: 'gorgees' | 'points') {
  const { pauseEau: voulue, eau } = local.lire();
  if (compte !== 'gorgees' || !voulue || Date.now() - eau < 30 * 60e3) return;
  local.changer({ eau: Date.now() });
  aller('/pause-eau');
}
