/** L'écran de celui qui raconte : la phrase à lire, ce que fait le joueur appelé, et de quoi continuer. */
import { Layers, Medal, Megaphone, MessagesSquare, Moon, MoonStar, Skull, Sunrise, Trophy, Vote, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Avatar, Bloc, Nav, Rond } from '../../ui/base';
import { Feuille } from '../../ui/calques';
import type { Tete } from '../undercover/pieces';
import { Cartes, et, marquer, Puce, Repere, ROLES, type Joueur } from './pieces';
import { sansMarque } from './phrases';
import type { Role } from './regles';

/** Une ou deux phrases, à lire à voix haute. */
export function Lire({ textes, petit }: { textes: string[]; petit?: boolean }) {
  const dit = textes.filter(Boolean);
  return <>
    <div className="a-lire"><Megaphone size={18} strokeWidth={1.9} />À lire à voix haute</div>
    <div className={`lire${petit ? ' petite' : ''}`} data-long={sansMarque(dit.join(' ')).length > 130 || undefined} aria-live="polite">{dit.map((t) => <p key={t}>{marquer(t)}</p>)}</div>
  </>;
}

const REPERES = { nuit: [MoonStar, 'Le village'], lune: [Moon, 'Le village'], jour: [Sunrise, 'Le matin'], sortie: [Skull, 'Sortie'], maire: [Medal, 'Maire'], election: [Medal, 'Élection du maire'], debat: [MessagesSquare, 'Débat'], vote: [Vote, 'Vote'], fin: [Trophy, 'La fin'] } satisfies Record<string, [LucideIcon, string]>;
export type Moment = keyof typeof REPERES | Role | 'amoureux' | 'charmes';
export function Quand({ m, pluriel }: { m: Moment; pluriel?: boolean }) {
  if (m === 'amoureux') return <Repere icone={ROLES.cupidon.icone}>Les amoureux</Repere>;
  if (m === 'charmes') return <Repere icone={ROLES.flute.icone}>Sous le charme</Repere>;
  if (m === 'loup' && pluriel) return <Repere icone={ROLES.loup.icone}>Loups-garous</Repere>;
  if (m in ROLES) return <Puce role={m as Role} />;
  const [I, nom] = REPERES[m as keyof typeof REPERES];
  return <Repere icone={I}>{nom}</Repere>;
}
/** Qui joue en ce moment, et ce qu'il fait. Sans tête : une carte restée au milieu, ou un décompte. */
export function Fiche({ gens = [], icone: I = Layers, titre, texte, droite }: { gens?: Tete[]; icone?: LucideIcon; titre: ReactNode; texte: ReactNode; droite?: ReactNode }) {
  return (
    <div className="fiche"><Bloc><div className="ligne">
      <span className="tetes">{gens.length ? gens.slice(0, 4).map((g, i) => <Avatar key={i} emoji={g.emoji} photo={g.photo} taille={44} />) : <span className="rond rose"><I size={22} strokeWidth={1.8} /></span>}</span>
      <span className="fl"><b>{titre}</b><small>{texte}</small></span>{droite}
    </div></Bloc></div>
  );
}
export const AU_MILIEU = { icone: Layers, titre: 'Cette carte est au milieu', texte: 'Personne ne l’a. Lis quand même et attends dix secondes, pour ne rien dévoiler.' };

export function ToutesLesCartes({ ouverte, fermer, joueurs, amour, maire, milieu }: { ouverte: boolean; fermer: () => void; joueurs: Joueur[]; amour?: string[] | null; maire?: string | null; milieu: Role[] }) {
  return (
    <Feuille ouverte={ouverte} fermer={fermer} nom="Toutes les cartes" annuler="Fermer">
      <div className="toutes">
        <h2 style={{ fontSize: 21, lineHeight: '26px', fontWeight: 600, textAlign: 'center' }}>Toutes les cartes</h2>
        {milieu.length > 0 && <p className="petit" style={{ textAlign: 'center', marginTop: 4 }}>Au milieu : {et(milieu.map((r) => ROLES[r].nom))}</p>}
        <Cartes joueurs={joueurs} amour={amour} maire={maire} estompe />
      </div>
    </Feuille>
  );
}
/** L'écran entier : le moment, la phrase, puis ce que l'on veut dessous. */
export function Raconte({ titre, quitter, voirCartes, droite, moment, pluriel, textes, petit, children, boutons }: { titre: string; quitter: () => void; voirCartes: () => void; droite?: ReactNode; moment: Moment; pluriel?: boolean; textes: string[]; petit?: boolean; children?: ReactNode; boutons: ReactNode }) {
  return <>
    <Nav titre={titre} versRetour={quitter} droite={droite ?? <Rond icone={Layers} nom="Toutes les cartes" onClick={voirCartes} />} />
    <div className="repere"><Quand m={moment} pluriel={pluriel} /></div>
    <Lire textes={textes} petit={petit} />
    {children}
    <div className="pousse colle" style={{ gap: 10 }}>{boutons}</div>
  </>;
}
