import { useEffect, useState, type ReactNode } from 'react';
import { ROLES } from './labels';
import { Logo } from './brand';

export interface RoleMeta {
  emoji: string;
  tagline: string;
}

/** Emoji et accroche de chaque rôle. L'illustration vient de /roles/<id>.jpg si le fichier existe. */
export const ROLE_META: Record<string, RoleMeta> = {
  villager: { emoji: '🧑‍🌾', tagline: 'Ton arme : ton flair' },
  werewolf: { emoji: '🐺', tagline: 'La nuit t’appartient' },
  seer: { emoji: '🔮', tagline: 'Rien ne t’échappe' },
  witch: { emoji: '🧙‍♀️', tagline: 'Deux potions, un destin' },
  'little-girl': { emoji: '👧', tagline: 'Curieuse… et courageuse' },
  cupid: { emoji: '💘', tagline: 'L’amour est dans l’air' },
  hunter: { emoji: '🏹', tagline: 'Un dernier tir' },
  scapegoat: { emoji: '🐐', tagline: 'Toujours pour ta pomme' },
  idiot: { emoji: '🤡', tagline: 'Trop bête pour mourir' },
  'bear-tamer': { emoji: '🐻', tagline: 'Son ours renifle les loups' },
  angel: { emoji: '😇', tagline: 'Mourir pour mieux gagner' },
  maid: { emoji: '🧹', tagline: 'Prendre la place d’un autre' },
  sister: { emoji: '👯‍♀️', tagline: 'Inséparables' },
  elder: { emoji: '🌳', tagline: 'Dur à cuire' },
  colossus: { emoji: '💪', tagline: 'Une force de la nature' },
  guard: { emoji: '🛡️', tagline: 'Personne ne passe' },
  fox: { emoji: '🦊', tagline: 'Le nez ne ment jamais' },
};

export const roleEmoji = (id: string | null | undefined) => (id ? (ROLE_META[id]?.emoji ?? '🎭') : '🎭');
export const teamOf = (id: string | null | undefined) => ROLES.find((r) => r.id === id)?.team ?? 'village';
const TEAM_LABEL: Record<string, string> = { village: 'Camp du village', wolves: 'Camp des loups', solo: 'Joue en solo' };

const EXT = ['jpg', 'png', 'webp'];

/**
 * Illustration d'un rôle : /roles/<id>.jpg (ou .png, .webp) si tu as déposé l'image dans
 * apps/web/public/roles/, sinon un emblème généré aux couleurs du camp.
 */
export function RoleArt({ id }: { id: string | null | undefined }) {
  const [i, setI] = useState(0);
  useEffect(() => setI(0), [id]);
  if (id && i < EXT.length) return <img className="roleart" src={`/roles/${id}.${EXT[i]}`} alt="" draggable={false} onError={() => setI(i + 1)} />;
  return (
    <div className={`roleart fallback team-${teamOf(id)}`}>
      <span className="rays" />
      <span className="emblem">{roleEmoji(id)}</span>
    </div>
  );
}

/** Dos de carte : /card-back.jpg si tu l'as déposé dans apps/web/public/, sinon un dos généré avec le logo. */
export function CardBack() {
  const [i, setI] = useState(0);
  return (
    <div className="cardback">
      <span className="pattern" />
      <div className="center">
        <Logo size={118} glow />
        <span className="wordmark">JOUEURS DU XI</span>
        <span className="apptitle">Loup-Garou</span>
      </div>
      {i < EXT.length && <img className="cardback-img" src={`/card-back.${EXT[i]}`} alt="" draggable={false} onError={() => setI(i + 1)} />}
    </div>
  );
}

/**
 * Carte de rôle : dos au repos, elle se retourne quand `shown` est vrai.
 * Face : grande illustration, puis nom et explication du rôle en bas.
 */
export function FlipCard({ roleId, name, description, shown, extra, onPress, bare }: {
  roleId: string | null;
  /** TV : pas de texte d'explication (illisible à 3 m), seulement l'illustration et le nom. */
  bare?: boolean;
  name: string;
  description: string;
  shown: boolean;
  extra?: ReactNode;
  onPress?: { down: () => void; up: () => void };
}) {
  const tag = roleId ? ROLE_META[roleId]?.tagline : '';
  return (
    <div
      className={`flipcard ${shown ? 'is-flipped' : ''} ${bare ? 'bare' : ''}`}
      onPointerDown={onPress?.down}
      onPointerUp={onPress?.up}
      onPointerLeave={onPress?.up}
      onPointerCancel={onPress?.up}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="flipinner">
        <div className="face back"><CardBack /></div>
        <div className="face front">
          <div className="art"><RoleArt id={roleId} /></div>
          <div className="info">
            <h3>{roleEmoji(roleId)} {name}</h3>
            <div className="tagline">{TEAM_LABEL[teamOf(roleId)]}{tag ? ` · ${tag}` : ''}</div>
            {!bare && <p>{description}</p>}
            {extra && <div className="meta">{extra}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
