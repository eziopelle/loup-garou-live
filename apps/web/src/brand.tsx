import type { ReactNode } from 'react';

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
