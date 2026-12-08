import { Camera, Check, UserPlus } from '@phosphor-icons/react';
import { useCallback, useEffect, useState } from 'react';
import { Avatar } from './brand';
import { compressSelfie } from './photo';

/** Un compte du village : un habitué de la maison, avec sa photo. */
export interface Account {
  id: string;
  name: string;
  photoUrl: string | null;
}

const base = (code: string) => `/api/games/${code}/accounts`;

export async function listAccounts(code: string): Promise<Account[]> {
  const r = await fetch(base(code));
  if (!r.ok) throw new Error('Impossible de charger les participants');
  return r.json();
}

export async function createAccount(code: string, name: string, photo: string | null, mjToken?: string | null): Promise<Account> {
  const r = await fetch(base(code), {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(mjToken ? { 'x-mj-token': mjToken } : {}) },
    body: JSON.stringify({ name, photo }),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.message ?? 'Création du compte impossible');
  return { id: body.id, name: body.name, photoUrl: body.hasPhoto ? `${base(code)}/${body.id}/photo` : null };
}

export async function deleteAccount(code: string, id: string, mjToken: string): Promise<void> {
  const r = await fetch(`${base(code)}/${id}`, { method: 'DELETE', headers: { 'x-mj-token': mjToken } });
  if (!r.ok) throw new Error('Suppression impossible');
}

/** La photo d'un compte, prête à être envoyée en rejoignant une partie. */
export async function photoOf(a: Account): Promise<string | null> {
  if (!a.photoUrl) return null;
  const r = await fetch(a.photoUrl);
  if (!r.ok) return null;
  return compressSelfie(await r.blob());
}

/** « marie-claire_dupont.jpg » → « Marie-Claire Dupont ». */
export function nameFromFile(file: string): string {
  return file
    .replace(/\.[a-z0-9]{2,4}$/i, '')
    .replace(/_+/g, ' ')
    .trim()
    .replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toUpperCase());
}

// Le compte choisi sur ce téléphone, pour le proposer en premier la prochaine fois.
const ME = 'lg.account';
export const rememberedAccount = (): string | null => localStorage.getItem(ME);
export const rememberAccount = (id: string) => localStorage.setItem(ME, id);

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
export const sameName = (a: string, b: string) => fold(a) === fold(b);

/** Prévient toutes les listes de comptes affichées qu'elles doivent se recharger. */
export const villageChanged = () => window.dispatchEvent(new Event('lg:village'));

export function useAccounts(code: string) {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    listAccounts(code)
      .then((a) => {
        setAccounts(a);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, [code]);
  useEffect(() => {
    reload();
    window.addEventListener('lg:village', reload);
    return () => window.removeEventListener('lg:village', reload);
  }, [reload]);
  return { accounts, error, reload };
}

/**
 * Grille « Qui es-tu ? » : les comptes du village, celui de ce téléphone en premier.
 * Les comptes déjà pris (dans la partie, ou maître du jeu) sont grisés.
 */
export function PeoplePicker({ accounts, taken, selected, onPick }: {
  accounts: Account[];
  /** Raison pour laquelle ce compte n'est pas disponible (« déjà là », « MJ »), ou false. */
  taken: (a: Account) => string | false;
  selected: string | null;
  onPick: (a: Account) => void;
}) {
  const mine = rememberedAccount();
  const sorted = [...accounts].sort((a, b) => Number(b.id === mine) - Number(a.id === mine));
  return (
    <div className="people">
      {sorted.map((a) => {
        const off = taken(a);
        // (bouton désactivé quand le compte est déjà pris)
        const on = selected === a.id;
        return (
          <button key={a.id} type="button" className={`person ${on ? 'on' : ''} ${a.id === mine ? 'mine' : ''}`} disabled={Boolean(off)} aria-pressed={on} onClick={() => onPick(a)}>
            <Avatar p={{ id: a.id, pseudo: a.name, photoUrl: a.photoUrl }} className="person-face" />
            <span className="person-name">{a.name}</span>
            {off && <span className="person-tag">{off}</span>}
            {!off && a.id === mine && !on && <span className="person-tag gold">c’est toi ?</span>}
            {on && <span className="vp-check"><Check weight="bold" /></span>}
          </button>
        );
      })}
    </div>
  );
}

/** Création d'un compte : prénom + selfie (facultatif). */
export function NewAccountForm({ code, mjToken, onCreated, submitLabel = 'Créer mon compte' }: {
  code: string;
  mjToken?: string | null;
  onCreated: (a: Account, photo: string | null) => void;
  submitLabel?: string;
}) {
  const [name, setName] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const a = await createAccount(code, name.trim(), photo, mjToken);
      onCreated(a, photo);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="new-account">
      <label htmlFor="acc-name">Ton prénom</label>
      <input id="acc-name" value={name} maxLength={40} autoComplete="given-name" onChange={(e) => setName(e.target.value)} />
      <label>Ta photo</label>
      <div className="row">
        {photo ? <img className="avatar" src={photo} alt="" /> : <Avatar p={{ pseudo: name || '?', photoUrl: null }} className="avatar" />}
        <label className="button secondary selfie-btn">
          <Camera size="1.4em" /> {photo ? 'Reprendre la photo' : 'Prendre une photo'}
          <input type="file" accept="image/*" capture="user" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhoto(await compressSelfie(f)); }} />
        </label>
      </div>
      <p>
        <button className="big-cta" disabled={!name.trim() || busy} onClick={() => void submit()}><UserPlus /> {submitLabel}</button>
      </p>
      {error && <div className="error">{error}</div>}
    </div>
  );
}
