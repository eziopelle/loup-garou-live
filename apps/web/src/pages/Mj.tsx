import { DURATION_KEYS, placeWords, type DurationKey, type GameEvent, type MjView, type Room } from '@lg/engine';
import QRCode from 'qrcode';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { DURATION_LABELS, PHASE_LABELS, ROLES, actionLabel, roleName } from '../labels';
import { fmt, tokens, useCountdown, useGame } from '../net';
import { winnerText } from '../components';
import { BrandBar, Avatar } from '../brand';
import { MasterBadge } from './Join';
import { MusicBar } from './MjMusic';
import { MasterPicker, VillageAdmin } from './MjVillage';
import { roleEmoji } from '../roles';
import { HouseMap } from '../housemap';
import { defaultLobby, gameRooms, useHouse, usesHouse } from '../house';
import { HousePicker } from '../housepicker';
import { pendingDefaults, saveDuration } from '../durations';
import { clock, journalLines, journalText } from '../journal';

export function Mj() {
  const code = useParams().code!.toUpperCase();
  const game = useGame<MjView>(code, 'mj');
  const v = game.view;

  if (!tokens.get('mj', code) || game.error?.code === 'BAD_TOKEN')
    return (
      <main>
        <div className="error">Cet appareil n’est pas celui du MJ de la partie {code}.</div>
        <Link to="/">Accueil</Link>
      </main>
    );
  if (!v) return <main><p className="muted">Connexion…</p></main>;
  const s = v.state;

  return (
    <main className="with-music">
      <BrandBar right={<span className="muted small"><span className={`dot ${game.connected ? '' : 'off'}`} />{PHASE_LABELS[s.phase] ?? s.phase}</span>} />
      <h1>🎲 Partie <span className="big">{code}</span></h1>
      <div className="row">
        <a className="button" href={`/tv/${code}`} target="_blank" rel="noreferrer">📺 TV {placeWords(s.config.rooms.find((r) => r.isLobby)?.name).of}</a>
        <a className="button secondary" href={`/plan/${code}`} target="_blank" rel="noreferrer">🗺️ Plan</a>
      </div>
      {game.error && <div className="error">{game.error.message}</div>}
      {s.status !== 'lobby' && s.config.master && <MasterBadge master={s.config.master} />}
      {s.status === 'lobby' ? <Lobby v={v} code={code} cmd={game.cmd} /> : <Running v={v} cmd={game.cmd} journal={game.journal} code={code} />}
      <MusicBar music={game.music} now={game.musicNow} cmd={game.cmd} />
    </main>
  );
}

function Lobby({ v, code, cmd }: { v: MjView; code: string; cmd: (c: unknown) => void }) {
  const s = v.state;
  const [qr, setQr] = useState('');
  const joinUrl = `${location.origin}/join/${code}`;
  useEffect(() => {
    void QRCode.toDataURL(joinUrl, { margin: 1, width: 240 }).then(setQr);
  }, [joinUrl]);

  const config = (patch: object) => cmd({ type: 'mj.config', config: patch });
  const bots = s.players.filter((id) => s.playersById[id]?.bot).length;
  // Nouvelle partie : on reprend les durées que le MJ a retouchées lors des parties précédentes.
  const applied = useRef(false);
  useEffect(() => {
    if (applied.current) return;
    applied.current = true;
    const d = pendingDefaults(s.config.durations);
    if (Object.keys(d).length) config({ durations: d });
  }, []);
  const house = useHouse();
  const rooms = s.config.rooms;
  const needed = Math.max(s.players.length, 5);
  const setRooms = (r: Room[]) => config({ rooms: r });
  // Nouvelle partie avec le plan de la maison : le lieu de réunion par défaut est déjà en place.
  const placed = useRef(false);
  useEffect(() => {
    if (!house || placed.current) return;
    placed.current = true;
    if (!rooms.length) setRooms(gameRooms(house, [], defaultLobby(house)?.id, []));
  }, [house]);
  const counts = s.config.roleCounts;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  const generateRooms = () => {
    setRooms([
      { id: 'salon', name: 'Salon', number: 0, isLobby: true },
      ...Array.from({ length: needed }, (_, i) => ({ id: `ch${i + 1}`, name: `Chambre ${i + 1}`, number: i + 1, isLobby: false })),
    ]);
  };

  return (
    <>
      <MasterPicker code={code} master={s.config.master ?? null} players={s.players.map((id) => s.playersById[id]!)} cmd={cmd} />
      <div className="card row" style={{ alignItems: 'flex-start' }}>
        {qr && <img src={qr} alt="QR code pour rejoindre" width={180} height={180} style={{ borderRadius: 8 }} />}
        <div>
          <p>Les joueurs scannent ce QR code ou vont sur <strong>{location.host}/join</strong> avec le code <strong>{code}</strong>.</p>
          <p className="muted">Sur iPhone, ajouter l’app à l’écran d’accueil est conseillé mais pas obligatoire.</p>
        </div>
      </div>

      <h2>Joueurs ({s.players.length}/20)</h2>
      <div className="grid">
        {s.players.map((id) => {
          const p = s.playersById[id]!;
          return (
            <div className="player" key={id}>
              <Avatar p={p} className="avatar" />
              <div><span className={`dot ${p.connected ? '' : 'off'}`} />{p.bot ? '🤖 ' : ''}{p.pseudo}</div>
              <button className="secondary small" onClick={() => cmd({ type: 'mj.kick', playerId: id })}>Retirer</button>
            </div>
          );
        })}
      </div>

      <div className="card trial">
        <h3 style={{ marginTop: 0 }}>🤖 Mode essai</h3>
        <p className="muted">Pour tester seul : ajoute des joueurs fictifs. Ils votent et agissent au hasard, tout de suite. Si tous les loups sont des robots, ils choisissent aussi leur victime (pareil pour la Sorcière).</p>
        <div className="row">
          <button className="secondary" onClick={() => cmd({ type: 'mj.addBots', count: 1 })}>+1 robot</button>
          <button className="secondary" onClick={() => cmd({ type: 'mj.addBots', count: 5 })}>+5 robots</button>
          {bots > 0 && <button className="secondary" onClick={() => cmd({ type: 'mj.removeBots' })}>Retirer les {bots} robots</button>}
        </div>
      </div>

      <VillageAdmin code={code} />

      <h2>Salles</h2>
      <div className="card">
        {house ? (
          <HousePicker house={house} rooms={rooms} needed={needed} onChange={setRooms} />
        ) : (
          <p className="muted">Une chambre par joueur, plus le lieu de réunion. Les numéros servent aux voisinages (Montreur d’ours).</p>
        )}
        <table>
          <thead><tr><th>N°</th><th>Nom</th><th>Réunion</th><th /></tr></thead>
          <tbody>
            {rooms.map((r, i) => (
              <tr key={r.id}>
                <td><input key={r.number} type="number" defaultValue={r.number} onBlur={(e) => setRooms(rooms.map((x, j) => (j === i ? { ...x, number: Number(e.target.value) } : x)))} /></td>
                <td><input key={r.name} defaultValue={r.name} onBlur={(e) => setRooms(rooms.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /></td>
                <td><input type="radio" checked={r.isLobby} onChange={() => setRooms(rooms.map((x, j) => ({ ...x, isLobby: j === i })))} /></td>
                <td><button className="secondary small" onClick={() => setRooms(rooms.filter((_, j) => j !== i))}>✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row" style={{ marginTop: 10 }}>
          {house === null && <button className="secondary small" onClick={generateRooms}>Générer salon + {needed} chambres</button>}
          <button
            className="secondary small"
            onClick={() => {
              const n = Math.max(0, ...rooms.map((r) => r.number)) + 1;
              setRooms([...rooms, { id: `ch${Date.now()}`, name: `Chambre ${n}`, number: n, isLobby: rooms.length === 0 }]);
            }}
          >
            Ajouter une pièce
          </button>
        </div>
      </div>

      <h2>Composition ({total} rôles pour {s.players.length} joueurs)</h2>
      <div className="card">
        <table>
          <tbody>
            {ROLES.map((r) => (
              <tr key={r.id}>
                <td>{r.name}{r.exactCount ? ` (par ${r.exactCount})` : ''}</td>
                <td>
                  <input
                    type="number"
                    min={0}
                    step={r.exactCount ?? 1}
                    value={counts[r.id] ?? 0}
                    onChange={(e) => config({ roleCounts: { ...counts, [r.id]: Math.max(0, Number(e.target.value) || 0) } })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Vote</h2>
      <div className="card">
        <label className="inline" style={{ fontSize: '1rem', color: 'var(--text)' }}>
          <input type="checkbox" checked={Boolean(s.config.secretVote)} onChange={(e) => config({ secretVote: e.target.checked })} />
          🤫 On ne voit pas les votes en live
        </label>
        <p className="muted small" style={{ margin: '6px 0 0' }}>
          {s.config.secretVote
            ? `Le débat dure ${fmt(s.config.durations.vote * 1000)} sans vote. À la fin, chacun a ${s.config.durations.ballot ?? 20} s pour voter en secret, puis la TV dévoile qui a voté qui.`
            : 'Décoché : la TV montre en direct qui vote contre qui, et chacun peut changer d’avis jusqu’à la fin du timer.'}
        </p>
      </div>

      <h2>Timers (secondes)</h2>
      <p className="muted small">Chaque timer que tu modifies devient le réglage par défaut de tes prochaines parties.</p>
      <div className="card">
        <table>
          <tbody>
            {DURATION_KEYS.map((k: DurationKey) => (
              <tr key={k}>
                <td>{DURATION_LABELS[k]}</td>
                <td>
                  <input
                    key={`${k}:${s.config.durations[k]}`}
                    type="number"
                    min={0}
                    defaultValue={s.config.durations[k]}
                    onBlur={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      if (val === s.config.durations[k]) return;
                      saveDuration(k, val);
                      config({ durations: { ...s.config.durations, [k]: val } });
                    }}
                  />
                </td>
                <td className="muted">{fmt(s.config.durations[k] * 1000)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {v.configErrors.length > 0 && (
        <ul className="errors">{v.configErrors.map((e) => <li key={e}>{e}</li>)}</ul>
      )}
      <button disabled={v.configErrors.length > 0} onClick={() => cmd({ type: 'mj.start' })}>Prêt : lancer la partie</button>
    </>
  );
}

function Running({ v, cmd, journal, code }: { v: MjView; cmd: (c: unknown) => void; journal: GameEvent[]; code: string }) {
  const s = v.state;
  const paused = s.pausedRemaining !== null;
  const left = useCountdown(s.deadline, paused, s.pausedRemaining);
  const roomName = (id: string | null) => s.config.rooms.find((r) => r.id === id)?.name ?? '—';
  const running = s.status === 'running';
  const house = useHouse();
  // Temps ajouté à l'étape en cours : il s'ajoute aussi à la durée par défaut de cette étape pour les prochaines parties.
  const added = useRef<{ key: string; secs: number }>({ key: '', secs: 0 });
  const addTime = (sec: number) => {
    cmd({ type: 'mj.control', op: 'addTime', seconds: sec });
    const dk = v.durationKey;
    if (!dk || !s.step) return;
    if (added.current.key !== s.step.key + s.step.sub) added.current = { key: s.step.key + s.step.sub, secs: 0 };
    added.current.secs += sec;
    saveDuration(dk, s.config.durations[dk] + added.current.secs);
  };
  const override = (op: 'kill' | 'revive', id: string) => {
    const pseudo = s.playersById[id]!.pseudo;
    const question = op === 'kill' ? `Tuer ${pseudo} ? Sa mort et son rôle seront annoncés à tous.` : `Ressusciter ${pseudo} ? À utiliser pour corriger une erreur : l’annonce de sa mort disparaît et son rôle redevient secret.`;
    if (confirm(question)) cmd({ type: 'mj.override', op, playerId: id });
  };
  return (
    <>
      <div className={`card ${paused ? 'paused' : ''}`}>
        {paused && <p className="pause-banner">⏸ Partie en pause : le temps est figé pour tout le monde</p>}
        <p className="timer">{fmt(left)}</p>
        <p>{s.step?.label ?? (s.status === 'over' ? winnerText(s.winner) : '')}{s.step?.sub === 'return' ? (s.step.defId === 'vote' ? ' · 🤫 fenêtre de vote secret' : ' (retour)') : s.step?.defId === 'vote' && s.step.returnDuration ? ' · 🗣️ débat (vote secret à la fin)' : ''}</p>
        {running && (
          <div className="row">
            {!paused ? (
              <button className="secondary" onClick={() => cmd({ type: 'mj.control', op: 'pause' })}>⏸ Pause</button>
            ) : (
              <button onClick={() => cmd({ type: 'mj.control', op: 'resume' })}>▶ Reprendre</button>
            )}
            {[30, 60, 120].map((sec) => (
              <button key={sec} className="secondary" onClick={() => addTime(sec)}>
                +{sec < 60 ? `${sec} s` : `${sec / 60} min`}
              </button>
            ))}
            <button
              className="secondary"
              disabled={paused || !s.step}
              title={paused ? 'Reprends la partie avant de passer une étape' : undefined}
              onClick={() => confirm(`Passer « ${s.step?.label} »${s.step?.sub === 'act' && s.step.returnDuration ? (s.step.defId === 'vote' ? ' (la fenêtre de vote secret s’ouvre)' : ' (le retour commence)') : ''} ?`) && cmd({ type: 'mj.control', op: 'skipStep' })}
            >
              ⏭ Passer l’étape
            </button>
          </div>
        )}
      </div>
      {running && (v.stage.canReveal || v.stage.canArrive) && (
        <div className="card stage-panel">
          <h2 style={{ marginTop: 0 }}>🎬 Mise en scène</h2>
          <p className="muted small">À lancer quand tout le monde est prêt devant la TV (ouverte avec le bouton 📺 en haut de cette page).</p>
          <div className="row">
            {v.stage.canArrive && (
              <button onClick={() => cmd({ type: 'mj.cue', kind: 'arrive' })}>
                {s.step?.defId === 'witch.potions' ? '🧪 La sorcière est arrivée : lancer l’animation' : '🐺 Les loups sont arrivés : lancer l’animation'}
              </button>
            )}
            {v.stage.canReveal && (
              <button onClick={() => cmd({ type: 'mj.cue', kind: 'dawn.reveal' })}>
                🌅 Tous les villageois sont là : révéler la nuit
              </button>
            )}
          </div>
        </div>
      )}
      {s.step?.defId === 'vote' && <VotePanel v={v} />}
      {s.step?.defId === 'tie' && <TiePanel v={v} cmd={cmd} />}
      {s.step && s.status === 'running' && !['vote', 'tie'].includes(s.step.defId) && <StepPanel v={v} cmd={cmd} />}
      <h2>Carte des lieux</h2>
      {usesHouse(house, s.config.rooms) && (
        <HouseMap
          rooms={s.config.rooms}
          mode="spectator"
          players={s.players.map((id) => ({ ...s.playersById[id]!, roomId: v.map[id] ?? null }))}
          badge={(p) => {
            const roleId = s.playersById[p.id]?.roleId;
            return `${roleEmoji(roleId)} ${roleName(roleId ?? null)}`;
          }}
        />
      )}
      <table>
        <thead><tr><th>Joueur</th><th>Rôle</th><th>Chambre</th><th>Où</th><th>État</th>{running && <th />}</tr></thead>
        <tbody>
          {s.players.map((id) => {
            const p = s.playersById[id]!;
            return (
              <tr key={id} style={{ opacity: p.alive ? 1 : 0.45 }}>
                <td><span className={`dot ${p.connected ? '' : 'off'}`} />{p.bot ? '🤖 ' : ''}{p.pseudo}</td>
                <td>{roleEmoji(p.roleId)} {roleName(p.roleId)}</td>
                <td>{roomName(p.roomId)}</td>
                <td>{roomName(v.map[id] ?? null)}</td>
                <td>{p.alive ? 'vivant' : 'mort'}</td>
                {running && (
                  <td>
                    {p.alive ? (
                      <button className="secondary small danger" onClick={() => override('kill', id)}>Tuer</button>
                    ) : (
                      <button className="secondary small" onClick={() => override('revive', id)}>Ressusciter</button>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      <Journal v={v} journal={journal} code={code} />
    </>
  );
}

/** Journal lisible de la partie : tout ce qui s'est passé, y compris les secrets (MJ seulement). */
function Journal({ v, journal, code }: { v: MjView; journal: GameEvent[]; code: string }) {
  const [all, setAll] = useState(false);
  const lines = useMemo(() => journalLines(journal, v.state), [journal, v.state]);
  const shown = all ? lines : lines.filter((l) => !l.detail);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 80) el.scrollTop = el.scrollHeight;
  }, [shown.length]);
  const download = () => {
    const url = URL.createObjectURL(new Blob([journalText(lines)], { type: 'text/plain;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `journal-${code}.txt` });
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginTop: 24 }}>
        <h2 style={{ margin: 0 }}>Journal</h2>
        <div className="row">
          <label className="inline"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Détails (connexions, votes un par un…)</label>
          <button className="secondary small" onClick={download}>Télécharger</button>
        </div>
      </div>
      <div className="journal card" ref={box}>
        {shown.length === 0 && <p className="muted">Rien pour l’instant.</p>}
        {shown.map((l) => (
          <div key={l.seq} className={`jl ${l.audience}`}>
            <span className="muted">{clock(l.at)}</span> {l.text}
            {l.audience !== 'public' && <span className="badge">{l.audience === 'mj' ? 'MJ' : l.audience === 'players' ? 'privé' : 'morts'}</span>}
          </div>
        ))}
      </div>
    </>
  );
}

/** Étape en cours côté MJ : qui est réveillé, et saisie des choix (victime des loups, potions). */
function StepPanel({ v, cmd }: { v: MjView; cmd: (c: unknown) => void }) {
  const s = v.state;
  const st = s.step!;
  const name = (id: string) => s.playersById[id]?.pseudo ?? s.config.rooms.find((r) => r.id === id)?.name ?? id;
  const [pending, setPending] = useState<{ type: string; target: string } | null>(null);
  useEffect(() => setPending(null), [st.key]);
  const victims = s.pendingDeaths;
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>{st.label}</h2>
      {st.actors.length > 0 && <p>Réveillés : {st.actors.map(name).join(', ')}</p>}
      {st.defId === 'witch.potions' && (
        <p>
          Victime(s) à montrer à la Sorcière :{' '}
          <strong>{victims.length ? victims.map((d) => name(d.playerId) + (d.final ? ' (définitif)' : '')).join(', ') : 'aucune'}</strong>
        </p>
      )}
      {st.actions.length > 0 && (
        <p className="muted">Déjà saisi : {st.actions.map((a) => `${actionLabel(st.defId, a.type)} → ${a.targetId ? name(a.targetId) : (a.targetIds ?? []).map(name).join(' + ')}`).join(' · ')}</p>
      )}
      {v.mjStep && st.sub === 'act' && (
        <>
          {v.mjStep.actionTypes.map((t) => (
            <div key={t}>
              <label>{actionLabel(st.defId, t)}</label>
              <div className="row">
                {v.mjStep!.targets[t]!.map((id) => (
                  <button
                    key={id}
                    className={pending?.type === t && pending.target === id ? '' : 'secondary'}
                    onClick={() => setPending({ type: t, target: id })}
                  >
                    {name(id)}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="row" style={{ marginTop: 12 }}>
            {pending && (
              <button onClick={() => { cmd({ type: 'mj.action', actionType: pending.type, targetId: pending.target }); setPending(null); }}>
                Confirmer : {actionLabel(st.defId, pending.type)} → {name(pending.target)}
              </button>
            )}
            <button className="secondary" onClick={() => cmd({ type: 'mj.action', actionType: 'done' })}>
              {v.mjStep.actionTypes.length ? 'Terminer sans choisir' : 'Terminer l’étape'}
            </button>
          </div>
        </>
      )}
      {st.sub === 'return' && <p className="muted">Retour en cours : les acteurs regagnent leur pièce.</p>}
    </div>
  );
}

/** Décompte du vote en direct (le MJ seulement). */
function VotePanel({ v }: { v: MjView }) {
  const s = v.state;
  const vote = s.vote!;
  const name = (id: string | null) => (id ? s.playersById[id]?.pseudo ?? '?' : 'personne');
  const counts = new Map<string, number>();
  for (const [voter, target] of Object.entries(vote.ballots)) {
    if (target && s.playersById[voter]?.alive) counts.set(target, (counts.get(target) ?? 0) + 1);
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>{vote.round === 2 ? 'Second tour' : 'Vote'}{s.config.secretVote ? ' secret 🤫' : ''} : {Object.keys(vote.ballots).length}/{vote.voters.length} votes reçus</h2>
      {s.config.secretVote && <p className="muted small">Toi seul vois les bulletins avant la fin du vote.</p>}
      <p>{sorted.map(([id, c]) => `${name(id)} : ${c}`).join(' · ') || 'Aucun vote pour l’instant.'}</p>
      <p className="muted">{vote.voters.filter((id) => !(id in vote.ballots)).map((id) => name(id)).join(', ') || 'Tout le monde a voté.'}{vote.voters.some((id) => !(id in vote.ballots)) ? ' n’ont pas encore voté.' : ''}</p>
    </div>
  );
}

/** Égalité : relancer un second tour limité aux ex aequo, ou trancher. */
function TiePanel({ v, cmd }: { v: MjView; cmd: (c: unknown) => void }) {
  const s = v.state;
  const st = s.step!;
  const tied = st.data.tied as string[];
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Égalité entre {tied.map((id) => s.playersById[id]!.pseudo).join(', ')}</h2>
      {!st.data.final && (
        <p><button onClick={() => cmd({ type: 'mj.tieBreak', mode: 'revote' })}>Relancer un vote entre les ex aequo</button></p>
      )}
      <p className="muted">{st.data.final ? 'Nouvelle égalité : tu tranches.' : 'Ou tu tranches toi-même :'}</p>
      <div className="row">
        {tied.map((id) => (
          <button key={id} className="secondary" onClick={() => cmd({ type: 'mj.tieBreak', mode: 'decide', playerId: id })}>
            Éliminer {s.playersById[id]!.pseudo}
          </button>
        ))}
      </div>
    </div>
  );
}
