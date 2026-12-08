import type { CSSProperties, ReactNode } from 'react';

export const LOGO = '/logo-joueurs-du-xi.jpg';

export function Logo({ size = 40, glow = false }: { size?: number; glow?: boolean }) {
  return <img className={`logo ${glow ? 'glow' : ''}`} src={LOGO} width={size} height={size} alt="Joueurs du XI" />;
}

/** Bandeau du haut : logo, signature et titre de l'app. */
export function BrandBar({ right }: { right?: ReactNode }) {
  return (
    <header className="brandbar">
      <Logo size={38} />
      <div className="brandtext">
        <span className="wordmark">JOUEURS DU XI</span>
        <span className="apptitle">Loup-Garou Live</span>
      </div>
      <div className="spacer" />
      {right}
    </header>
  );
}

/** Signature de l'app, en bas des écrans. */
export function Signature() {
  return (
    <footer className="signature">
      <Logo size={22} />
      <span>
        Une création <strong>JOUEURS DU XI</strong>
      </span>
    </footer>
  );
}

/** Teintes d'avatar désaturées, tirées de la palette « Veillée ». */
const AVATAR_TINTS = ['#2f6b55', '#8a7440', '#8c5a3c', '#45586b', '#7a3a44', '#5f7a5c', '#5d4a6e', '#7d6a52'];
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
export const initials = (pseudo: string) => {
  const parts = pseudo.trim().split(/\s+/);
  return (parts.length > 1 ? parts[0]![0]! + parts[1]![0]! : (parts[0]?.[0] ?? '?')).toUpperCase();
};

/**
 * Portrait d'un joueur : son selfie, sinon ses initiales sur une teinte qui lui est propre
 * (toujours la même d'un écran à l'autre).
 */
export function Avatar({ p, className = '', style }: { p: { photoUrl?: string | null; pseudo?: string; id?: string }; className?: string; style?: CSSProperties }) {
  if (p.photoUrl) return <img className={className} src={p.photoUrl} alt="" style={style} draggable={false} />;
  const key = p.id ?? p.pseudo ?? '?';
  return (
    <span className={`${className} face-ph`} style={{ ...style, ['--tint' as string]: AVATAR_TINTS[hash(key) % AVATAR_TINTS.length] }} aria-hidden>
      <span className="ini">{initials(p.pseudo ?? '?')}</span>
    </span>
  );
}
