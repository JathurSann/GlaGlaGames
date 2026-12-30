import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { demarrerCompte } from './lib/compte';
import './style.css';

registerSW({ immediate: true });
// Safari n'active les états « appuyé » que si la page écoute le toucher.
document.addEventListener('touchstart', () => {}, { passive: true });
void demarrerCompte();
createRoot(document.getElementById('app')!).render(<App />);
