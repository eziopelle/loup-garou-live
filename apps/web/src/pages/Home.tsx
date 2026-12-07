import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { createGame, tokens } from '../net';

export function Home() {
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
      <h1>🐺 Loup-Garou Live</h1>
      <div className="card">
        <h2>Joueur</h2>
        <p className="muted">Scanne le QR code affiché par le MJ, ou entre le code de la partie.</p>
        <Link className="button" to="/join">Rejoindre une partie</Link>
      </div>
      <div className="card">
        <h2>Maître du jeu</h2>
        <p className="muted">Crée une partie depuis l’ordinateur qui pilotera le jeu.</p>
        <button onClick={create} disabled={busy}>Créer une partie</button>
        {error && <div className="error">{error}</div>}
      </div>
    </main>
  );
}
