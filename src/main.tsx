import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { demarrerCompte } from './lib/compte';
import { Secours } from './ui/secours';
import './style.css';

registerSW({
  immediate: true,
  onRegisteredSW(_, sw) {
    // L'app installée reste ouverte des jours : on cherche une nouvelle version en y revenant, une fois par heure au plus.
    let vu = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || Date.now() - vu < 3600e3) return;
      vu = Date.now();
      void sw?.update().catch(() => {});
    });
  },
});
// Safari n'active les états « appuyé » que si la page écoute le toucher.
document.addEventListener('touchstart', () => {}, { passive: true });
void demarrerCompte();
createRoot(document.getElementById('app')!).render(<Secours><App /></Secours>);
