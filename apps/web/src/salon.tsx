import { placeWords, type Face, type SalonInfo } from '@lg/engine';
import { DoorOpen, Drop, Eyes, Flask, MagicWand, MoonStars, PawPrint, Skull } from '@phosphor-icons/react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Avatar } from './brand';
import { Cine, useBeats } from './cinema';
import { play } from './sound';

const FaceImg = ({ f, cls = '' }: { f: Face; cls?: string }) => <Avatar p={f} className={cls} />;
const Big = ({ children, cls = '' }: { children: ReactNode; cls?: string }) => <span className={`emoji-xl icon-xl ${cls}`}>{children}</span>;

/**
 * Écran de la TV quand des vivants descendent au salon (loups, Sorcière…).
 * Il n'affiche que ce que ces acteurs ont le droit de voir ; l'arrivée est mise en scène par le MJ.
 */
export function SalonStage({ salon, lobby }: { salon: SalonInfo; lobby?: string }) {
  const { at } = placeWords(lobby);
  if (salon.defId === 'wolves.kill') return <WolvesStage salon={salon} at={at} />;
  if (salon.defId === 'witch.potions') return <WitchStage salon={salon} at={at} />;
  return <GenericStage salon={salon} at={at} />;
}

function GenericStage({ salon, at }: { salon: SalonInfo; at: string }) {
  return (
    <Cine>
      <Big><DoorOpen /></Big>
      <div className="big-text">{salon.cue ? `Ils sont arrivés ${at}` : `Ils descendent ${at}…`}</div>
      <div className="sub-text">{salon.label}</div>
    </Cine>
  );
}

// ─────────────────────────── Loups ───────────────────────────

function WolvesStage({ salon, at }: { salon: SalonInfo; at: string }) {
  const beat = useBeats([0, 3200], salon.cue?.seq ?? 'none');
  useEffect(() => {
    if (!salon.cue) return;
    play(beat === 0 ? 'whoosh' : 'wolf');
  }, [beat, salon.cue?.seq]);
  const victimId = salon.actions.find((a) => a.type === 'kill')?.targetId;
  const candidates = salon.targets.kill ?? [];
  const chosen = victimId ? candidates.find((c) => c.id === victimId) : undefined;

  // Animation d'arrivée lancée par le MJ ; avant elle et après, la TV montre tous les joueurs.
  if (salon.cue && beat === 0 && !chosen)
    return (
      <Cine variant="wolves" back={<span className="vignette" />}>
        <Big cls="wolf beat"><PawPrint /></Big>
        <div className="big-text">Les loups-garous sont là !</div>
        <div className="eyes"><Eyes weight="fill" /></div>
      </Cine>
    );
  return (
    <Cine variant="wolves">
      <div className="big-text">{chosen ? 'Les loups ont choisi leur proie' : salon.cue ? 'Qui sera leur proie ?' : `Les loups-garous descendent ${at}…`}</div>
      {/* Tous les joueurs : les vivants, et les morts en grisé. */}
      <div className="candidates all-players">
        {salon.players.map((c) => (
          <div key={c.id} className={`cand ${c.alive ? '' : 'dead'} ${chosen?.id === c.id ? 'chosen' : ''}`} style={chosen && chosen.id !== c.id && c.alive ? { opacity: 0.35, animation: 'none' } : undefined}>
            <FaceImg f={c} />
            {c.pseudo}
          </div>
        ))}
      </div>
      <div className="sub-text">{chosen ? `${chosen.pseudo} sera dévoré(e) cette nuit…` : 'Désignez votre victime au MJ, en silence.'}</div>
    </Cine>
  );
}

// ─────────────────────────── Sorcière ───────────────────────────

function WitchStage({ salon, at }: { salon: SalonInfo; at: string }) {
  const beat = useBeats([0, 3000, 5800, 11200], salon.cue?.seq ?? 'none');
  useEffect(() => {
    if (!salon.cue) return;
    play(beat === 0 ? 'whoosh' : beat === 1 ? 'drum' : beat === 2 ? 'potion' : 'gong');
  }, [beat, salon.cue?.seq]);
  const witch = salon.actors[0];
  const st = (witch && salon.actorStates[witch.id]) || {};
  const saved = salon.actions.find((a) => a.type === 'save');
  const poisoned = salon.actions.find((a) => a.type === 'kill');

  // Une potion de vie sauve la victime : elle quitte la liste des victimes, on la garde en mémoire.
  const memory = useRef<(Face & { final: boolean })[]>([]);
  if (salon.victims.length) memory.current = salon.victims;
  const victims = memory.current;
  const victimsShown = victims.length ? victims : [];
  const poisonedFace = poisoned?.targetId ? salon.targets.kill?.find((f) => f.id === poisoned.targetId) : undefined;
  const savedFace = saved?.targetId ? victims.find((v) => v.id === saved.targetId) : undefined;

  const lifeUsed = Boolean(st.lifeUsed) && !saved;
  const deathUsed = Boolean(st.deathUsed) && !poisoned;
  const canSave = !lifeUsed && victimsShown.some((v) => !v.final);
  const afterActions = Boolean(saved || poisoned);

  if (!salon.cue && !afterActions)
    return (
      <Cine variant="violet" back={<div className="bubbles">{[8, 22, 38, 55, 70, 86].map((l, i) => <span key={i} style={{ left: `${l}%`, animationDelay: `${i * 0.8}s` }} />)}</div>}>
        <Big cls="violet"><MagicWand /></Big>
        <div className="big-text">La Sorcière descend {at}…</div>
        <div className="sub-text">Un chaudron bouillonne quelque part…</div>
      </Cine>
    );
  if (beat === 0 && !afterActions)
    return (
      <Cine variant="violet" back={<div className="bubbles">{[8, 22, 38, 55, 70, 86].map((l, i) => <span key={i} style={{ left: `${l}%`, animationDelay: `${i * 0.5}s` }} />)}</div>}>
        <Big cls="violet beat"><MagicWand /></Big>
        <div className="big-text">La Sorcière est arrivée !</div>
      </Cine>
    );
  if (beat === 1 && !afterActions)
    return (
      <Cine variant="blood" back={<span className="vignette" />}>
        <Big cls="wolf"><Drop weight="fill" /></Big>
        <div className="big-text">Cette nuit, les loups-garous ont dévoré…</div>
        <div className="sub-text dots"><span>●</span><span>●</span><span>●</span></div>
      </Cine>
    );
  if (beat === 2 && !afterActions)
    return (
      <Cine variant="blood" back={<span className="vignette" />}>
        {victimsShown.length === 0 ? (
          <>
            <Big><MoonStars /></Big>
            <div className="big-text">…personne. Les loups n’ont attaqué personne.</div>
          </>
        ) : (
          <>
            <div className="roles-row">
              {victimsShown.map((v) => (
                <div key={v.id}>
                  <FaceImg f={v} cls="face-xl dying" />
                  <div className="display-name sm">{v.pseudo}</div>
                </div>
              ))}
            </div>
            <div className="sub-text">{victimsShown.some((v) => v.final) ? 'Une mort que même la potion de vie ne peut défaire…' : 'Il ou elle est mourant(e)…'}</div>
          </>
        )}
      </Cine>
    );

  const needsLife = victimsShown.length > 0 && !lifeUsed;
  return (
    <Cine variant="violet">
      {afterActions ? (
        <>
          {savedFace && <div className="big-text">{savedFace.pseudo} est sauvé(e) !</div>}
          {poisonedFace && <div className="big-text">{poisonedFace.pseudo} est empoisonné(e)…</div>}
        </>
      ) : (
        <div className="big-text">Voulez-vous utiliser une de vos précieuses potions ?</div>
      )}
      {!afterActions && victimsShown.length > 0 && (
        <div className="summary-row" style={{ marginTop: 0 }}>
          {victimsShown.map((v) => (
            <div className="sum" key={v.id}><FaceImg f={v} /> <div>{v.pseudo}</div></div>
          ))}
        </div>
      )}
      <div className="potions">
        <div className={`potion life ${lifeUsed || !canSave ? 'used' : ''} ${saved ? 'fired' : ''}`}>
          <span className="flask"><Flask weight="fill" /></span>
          <b>Potion de vie</b>
          <small>{saved ? 'utilisée !' : lifeUsed ? 'déjà utilisée' : needsLife && !canSave ? 'inutile ce soir' : victimsShown.length === 0 ? 'personne à sauver' : 'disponible 💚'}</small>
        </div>
        <div className={`potion death ${deathUsed ? 'used' : ''} ${poisoned ? 'fired' : ''}`}>
          <span className="flask"><Skull weight="fill" /></span>
          <b>Potion de mort</b>
          <small>{poisoned ? 'utilisée !' : deathUsed ? 'déjà utilisée' : 'disponible'}</small>
        </div>
      </div>
    </Cine>
  );
}
