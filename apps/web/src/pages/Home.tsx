import { Crown, DeviceMobile } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Logo, Signature } from '../brand';
import { createGame, gameExists, tokens } from '../net';

/** Parties connues sur cet appareil (jeton gardé), pour reprendre depuis l'app installée. */
function useKnownGames() {
  const [games, setGames] = useState<{ code: string; kind: 'player' | 'mj' }[]>([]);
  useEffect(() => {
    const found: { code: string; kind: 'player' | 'mj' }[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const m = localStorage.key(i)?.match(/^lg\.(player|mj)\.([A-Z0-9]{6})$/);
      if (m) found.push({ kind: m[1] as 'player' | 'mj', code: m[2]! });
    }
    void Promise.all(found.map(async (g) => ((await gameExists(g.code).catch(() => false)) ? g : null))).then((r) =>
      setGames(r.filter((g): g is { code: string; kind: 'player' | 'mj' } => g !== null)),
    );
  }, []);
  return games;
}

export function Home() {
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const known = useKnownGames();
  const create = async () => {
    setBusy(true);
    try {
      const { code, mjToken } = await createGame();
      tokens.set('mj', code, mjToken);
      nav(`/mj/${code}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <main>
      <div className="hero">
        <Logo size={150} glow />
        <h1>Loup-Garou Live</h1>
        <p className="muted">Le jeu du village, dans la vraie maison</p>
      </div>
      {known.length > 0 && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Reprendre</h2>
          <div className="row">
            {known.map((g) => (
              <Link key={g.kind + g.code} className="button" to={`/${g.kind === 'mj' ? 'mj' : 'play'}/${g.code}`}>
                {g.kind === 'mj' ? 'MJ de la partie' : 'Ma partie'} {g.code}
              </Link>
            ))}
          </div>
        </div>
      )}
      <div className="card">
        <h2><DeviceMobile /> Joueur</h2>
        <p className="muted">Scanne le QR code affiché par le MJ, ou entre le code de la partie.</p>
        <Link className="button" to="/join">Rejoindre une partie</Link>
      </div>
      <div className="card">
        <h2><Crown /> Maître du jeu</h2>
        <p className="muted">Crée une partie depuis l’ordinateur qui pilotera le jeu.</p>
        <button onClick={create} disabled={busy}>Créer une partie</button>
        {error && <div className="error">{error}</div>}
      </div>
    <Signature />
    </main>
  );
}
