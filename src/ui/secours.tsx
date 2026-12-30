import { CircleX } from 'lucide-react';
import { Component, type ReactNode } from 'react';
import { Bouton, Message, Pastille } from './base';

/** Si un écran plante, on propose de repartir de l'accueil au lieu de laisser une page noire. */
export class Secours extends Component<{ children: ReactNode }, { casse: boolean }> {
  state = { casse: false };
  static getDerivedStateFromError() { return { casse: true }; }
  componentDidCatch(e: unknown) { console.error(e); }
  render() {
    if (!this.state.casse) return this.props.children;
    const repartir = () => { location.hash = '#/'; location.reload(); };
    return <div className="page"><Message symbole={<Pastille icone={CircleX} danger />} titre="L’app a eu un souci" boutons={<Bouton onClick={repartir}>Revenir à l’accueil</Bouton>}>Si tu étais dans un salon, ta place est gardée.</Message></div>;
  }
}
