import { Camera } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { gameExists, tokens, useGame } from '../net';
import { BrandBar, Signature } from '../brand';
import { compressSelfie } from '../photo';

export function Join() {
  const params = useParams();
  const nav = useNavigate();
  const [code, setCode] = useState((params.code ?? '').toUpperCase());
  const [checked, setChecked] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    // Déjà inscrit sur ce téléphone : on reprend la partie.
    if (params.code && tokens.get('player', params.code.toUpperCase())) nav(`/play/${params.code.toUpperCase()}`, { replace: true });
  }, [params.code, nav]);

  const check = async (raw = code) => {
    const c = raw.trim().toUpperCase();
    setNotFound(false);
    if (await gameExists(c)) setChecked(c);
    else setNotFound(true);
  };
  // Lien du QR code : le code est déjà connu, on passe directement au pseudo et au selfie.
  useEffect(() => {
    if (params.code && !tokens.get('player', params.code.toUpperCase())) void check(params.code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.code]);

  if (!checked)
    return (
      <main>
        <BrandBar />
        <h1>Rejoindre une partie</h1>
        <label htmlFor="code">Code de la partie</label>
        <div className="row">
          <input id="code" value={code} maxLength={6} autoCapitalize="characters" onChange={(e) => setCode(e.target.value.toUpperCase())} />
          <button onClick={() => void check()} disabled={code.trim().length !== 6}>Continuer</button>
        </div>
        {notFound && <div className="error">Aucune partie avec ce code.</div>}
        <Signature />
      </main>
    );
  return <JoinForm code={checked} />;
}

function JoinForm({ code }: { code: string }) {
  const nav = useNavigate();
  const game = useGame(code, 'player');
  const [pseudo, setPseudo] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (game.welcome?.role === 'player') nav(`/play/${code}`, { replace: true });
  }, [game.welcome, code, nav]);
  useEffect(() => {
    if (game.error) setSending(false);
  }, [game.error]);

  const onFile = async (f: File | undefined) => {
    if (f) setPhoto(await compressSelfie(f));
  };
  const status = (game.view as any)?.status;

  return (
    <main>
      <BrandBar />
      <h1>Partie {code}</h1>
      {status && status !== 'lobby' ? (
        <div className="error">La partie a déjà commencé.</div>
      ) : (
        <>
          <label htmlFor="pseudo">Ton pseudo</label>
          <input id="pseudo" value={pseudo} maxLength={20} onChange={(e) => setPseudo(e.target.value)} />
          <label>Ton selfie</label>
          <div className="row">
            {photo ? <img className="avatar" src={photo} alt="" /> : <div className="avatar" />}
            <label className="button secondary selfie-btn">
              <Camera size="1.4em" /> {photo ? 'Reprendre la photo' : 'Prendre mon selfie'}
              <input type="file" accept="image/*" capture="user" hidden onChange={(e) => onFile(e.target.files?.[0])} />
            </label>
          </div>
          <p>
            <button
              disabled={!pseudo.trim() || !game.connected || sending}
              onClick={() => {
                setSending(true);
                game.send({ t: 'join', pseudo: pseudo.trim(), photo });
              }}
            >
              Rejoindre
            </button>
          </p>
          {game.error && <div className="error">{game.error.message}</div>}
        </>
      )}
      <Signature />
    </main>
  );
}
