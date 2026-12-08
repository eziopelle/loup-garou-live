import type { GameMaster } from '@lg/engine';
import { Crown, DownloadSimple, Trash, UserPlus, Users } from '@phosphor-icons/react';
import { useState } from 'react';
import { Avatar } from '../brand';
import { tokens } from '../net';
import { compressSelfie } from '../photo';
import { MasterBadge } from './Join';
import { NewAccountForm, PeoplePicker, createAccount, deleteAccount, nameFromFile, rememberAccount, sameName, useAccounts, villageChanged, type Account } from '../village';

/** « Qui est le maître du jeu ? » : choisi parmi les comptes du village (ou un nouveau compte). */
export function MasterPicker({ code, master, players, cmd }: { code: string; master: GameMaster | null; players: { pseudo: string }[]; cmd: (c: unknown) => void }) {
  const { accounts } = useAccounts(code);
  const [open, setOpen] = useState(!master);
  const [creating, setCreating] = useState(false);
  const choose = (a: Account) => {
    cmd({ type: 'mj.master', master: { name: a.name, photoUrl: a.photoUrl, accountId: a.id } });
    rememberAccount(a.id);
    setOpen(false);
    setCreating(false);
  };
  if (!open && master)
    return (
      <div className="card master-card">
        <MasterBadge master={master} big />
        <button className="secondary small" onClick={() => setOpen(true)}>Changer</button>
      </div>
    );
  return (
    <div className="card master-card open">
      <h2 style={{ marginTop: 0 }}><Crown /> Qui est le maître du jeu ?</h2>
      {creating || (accounts && accounts.length === 0) ? (
        <NewAccountForm code={code} mjToken={tokens.get('mj', code)} submitLabel="Créer et devenir MJ" onCreated={(a) => { villageChanged(); choose(a); }} />
      ) : accounts === null ? (
        <p className="muted">Chargement…</p>
      ) : (
        <>
          <PeoplePicker
            accounts={accounts}
            selected={master?.accountId ?? null}
            taken={(a) => (players.some((p) => sameName(p.pseudo, a.name)) ? 'joue' : false)}
            onPick={choose}
          />
          <p className="row">
            <button className="secondary small" onClick={() => setCreating(true)}><UserPlus /> Je ne suis pas dans la liste</button>
            {master && <button className="secondary small" onClick={() => setOpen(false)}>Annuler</button>}
          </p>
        </>
      )}
    </div>
  );
}

/**
 * Les comptes du village : import en masse des photos (le nom du fichier donne le prénom :
 * « Léa.jpg » → Léa), et suppression. Réservé au MJ.
 */
export function VillageAdmin({ code }: { code: string }) {
  const { accounts } = useAccounts(code);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const token = tokens.get('mj', code);
  const importFiles = async (files: FileList | null) => {
    if (!files?.length || !token) return;
    setError(null);
    const list = [...files].filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f.name));
    if (!list.length) return setError('Aucune image reconnue dans la sélection.');
    let i = 0;
    for (const f of list) {
      setBusy(`Import ${++i}/${list.length} : ${nameFromFile(f.name)}`);
      try {
        await createAccount(code, nameFromFile(f.name), await compressSelfie(f), token);
      } catch (e) {
        setError(`${f.name} : ${(e as Error).message}`);
      }
    }
    setBusy(null);
    villageChanged();
  };
  const remove = async (a: Account) => {
    if (!token || !confirm(`Supprimer le compte de ${a.name} ?`)) return;
    await deleteAccount(code, a.id, token).catch((e: Error) => setError(e.message));
    villageChanged();
  };
  return (
    <details className="card village-admin">
      <summary><h2><Users /> Participants du village{accounts ? ` (${accounts.length})` : ''}</h2></summary>
      <p className="muted small">
        Importe d’un coup les photos des habitués : <b>le nom de chaque fichier donne le prénom</b> (« Léa.jpg » → Léa).
        Un prénom déjà connu voit sa photo remplacée. Les joueurs les retrouvent en rejoignant une partie.
      </p>
      <label className="button secondary selfie-btn">
        <DownloadSimple size="1.3em" /> Importer des photos
        <input type="file" accept="image/*" multiple hidden onChange={(e) => void importFiles(e.target.files)} />
      </label>
      {busy && <p className="muted">{busy}</p>}
      {error && <div className="error">{error}</div>}
      <div className="village-grid">
        {accounts?.map((a) => (
          <figure key={a.id} className="village-p">
            <Avatar p={{ id: a.id, pseudo: a.name, photoUrl: a.photoUrl }} />
            <figcaption>{a.name}</figcaption>
            <button className="secondary small" aria-label={`Supprimer ${a.name}`} onClick={() => void remove(a)}><Trash /></button>
          </figure>
        ))}
      </div>
    </details>
  );
}
