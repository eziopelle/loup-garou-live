import type { PlanView } from '@lg/engine';
import { UserPlus } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { gameExists, tokens, useGame } from '../net';
import { Avatar, BrandBar, Signature } from '../brand';
import { NewAccountForm, PeoplePicker, photoOf, rememberAccount, sameName, useAccounts, villageChanged, type Account } from '../village';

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
  const game = useGame<PlanView>(code, 'player');
  const { accounts, error: listError } = useAccounts(code);
  const [picked, setPicked] = useState<Account | null>(null);
  const [creating, setCreating] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (game.welcome?.role === 'player') {
      if (picked) rememberAccount(picked.id);
      nav(`/play/${code}`, { replace: true });
    }
  }, [game.welcome, code, nav, picked]);
  useEffect(() => {
    if (game.error) setSending(false);
  }, [game.error]);

  const v = game.view;
  const status = v?.status;
  const inGame = (a: Account): string | false =>
    v?.master && sameName(v.master.name, a.name) ? 'maître du jeu' : v?.players.some((p) => sameName(p.pseudo, a.name)) ? 'déjà là' : false;
  const join = async (a: Account, photo?: string | null) => {
    setSending(true);
    setPicked(a);
    const ph = photo !== undefined ? photo : await photoOf(a);
    game.send({ t: 'join', pseudo: a.name, photo: ph });
  };
  const noAccounts = accounts !== null && accounts.length === 0;

  return (
    <main className="join">
      <BrandBar />
      <h1>Partie {code}</h1>
      {v?.master && <MasterBadge master={v.master} />}
      {status && status !== 'lobby' ? (
        <div className="error">La partie a déjà commencé.</div>
      ) : creating || noAccounts ? (
        <>
          <h2 className="join-q">Crée ton compte</h2>
          <p className="muted">Ton prénom et ta photo te suivront dans les prochaines parties.</p>
          <NewAccountForm code={code} submitLabel="Créer mon compte et rejoindre" onCreated={(a, photo) => { villageChanged(); void join(a, photo); }} />
          {!noAccounts && <button className="secondary small" onClick={() => setCreating(false)}>← Revenir à la liste</button>}
        </>
      ) : (
        <>
          <h2 className="join-q">Es-tu l’un de ces participants ?</h2>
          {accounts === null ? <p className="muted">Chargement…</p> : (
            <PeoplePicker accounts={accounts} taken={inGame} selected={picked?.id ?? null} onPick={setPicked} />
          )}
          {listError && <div className="error">{listError}</div>}
          <div className="join-actions">
            <button className="big-cta" disabled={!picked || !game.connected || sending} onClick={() => picked && void join(picked)}>
              {picked ? `Oui, je suis ${picked.name}` : 'Choisis ton prénom'}
            </button>
            <button className="secondary" onClick={() => { setPicked(null); setCreating(true); }}>
              <UserPlus /> Non, je ne suis pas dans la liste
            </button>
          </div>
        </>
      )}
      {game.error && <div className="error">{game.error.message}</div>}
      <Signature />
    </main>
  );
}

/** « Maître du jeu : X », avec sa photo. */
export function MasterBadge({ master, big }: { master: { name: string; photoUrl: string | null }; big?: boolean }) {
  return (
    <div className={`master-badge ${big ? 'big' : ''}`}>
      <Avatar p={{ pseudo: master.name, photoUrl: master.photoUrl }} className="mb-face" />
      <span><small>Maître du jeu</small><b>{master.name}</b></span>
    </div>
  );
}
