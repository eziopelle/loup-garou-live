import type { GameEvent, GameState } from '@lg/engine';
import { PHASE_LABELS, actionLabel, roleName } from './labels';
import { winnerText } from './components';

export interface JournalLine {
  seq: number;
  at: number;
  text: string;
  /** Les lignes « détail » (connexions, votes un par un, déplacements…) sont masquées par défaut. */
  detail: boolean;
  /** Qui a reçu l'information : public, MJ seulement, spectateurs, certains joueurs. */
  audience: 'public' | 'mj' | 'spectators' | 'players';
}

const CAUSES: Record<string, string> = {
  wolves: 'les loups',
  witch: 'la potion de mort',
  vote: 'le vote du village',
  hunter: 'le tir du Chasseur',
  colossus: 'le Costaud',
  scapegoat: 'le Bouc émissaire',
  love: 'chagrin d’amour',
  mj: 'le MJ',
};

const CONTROLS: Record<string, string> = {
  pause: 'met la partie en pause',
  resume: 'reprend la partie',
  skipStep: 'passe l’étape',
};

/** Transforme le journal brut en phrases lisibles pour le MJ. */
export function journalLines(events: GameEvent[], s: GameState): JournalLine[] {
  const name = (id: unknown) => {
    if (id === 'mj') return 'le MJ';
    if (typeof id !== 'string') return '?';
    return s.playersById[id]?.pseudo ?? s.config.rooms.find((r) => r.id === id)?.name ?? id;
  };
  const room = (id: unknown) => s.config.rooms.find((r) => r.id === id)?.name ?? '?';
  const names = (ids: unknown) => (Array.isArray(ids) ? ids.map(name).join(', ') : '');
  const stepLabels = new Map<string, { label: string; defId: string }>();
  const lines: JournalLine[] = [];

  for (const e of events) {
    const p = e.payload as Record<string, any>;
    let text: string | null = null;
    let detail = false;
    switch (e.type) {
      case 'player.joined':
        text = `${p.pseudo} rejoint la partie`;
        break;
      case 'player.left':
        text = `${name(p.playerId)} quitte la partie`;
        break;
      case 'player.connection':
        text = `${name(p.playerId)} ${p.connected ? 'est de retour en ligne' : 'est hors ligne'}`;
        detail = true;
        break;
      case 'game.started':
        text = 'La partie commence';
        break;
      case 'role.assigned': {
        const ids = e.visibility.to === 'players' ? e.visibility.ids : [];
        text = `${names(ids)} : ${roleName(p.roleId)}, ${room(p.roomId)}`;
        detail = true;
        break;
      }
      case 'phase':
        text = `── ${PHASE_LABELS[p.phase] ?? p.phase} ${p.night ?? ''} ──`;
        break;
      case 'dawn':
        text = `── Aube du jour ${p.day} : ${p.deaths?.length ? `morts : ${names(p.deaths)}` : 'personne n’est mort'} ──`;
        break;
      case 'step.detail':
        stepLabels.set(p.key, { label: p.label, defId: String(p.key).split(':').slice(1).join(':') });
        text = `${p.label}${p.actors?.length ? ` (${names(p.actors)})` : ''}`;
        break;
      case 'step.validated':
        text = `${stepLabels.get(p.key)?.label ?? 'Étape'} : choix validé par ${name(p.by)}`;
        detail = true;
        break;
      case 'action': {
        const defId = stepLabels.get(p.stepKey)?.defId;
        const target = p.targetId ? name(p.targetId) : p.targetIds ? names(p.targetIds) : '';
        if (p.type === 'done') text = `${name(p.actorId)} termine sans choisir`;
        else text = `${name(p.actorId)} : ${actionLabel(defId, p.type)}${target ? ` → ${target}` : ''}`;
        break;
      }
      case 'night.marked':
        text = `${name(p.playerId)} est désigné(e) par ${CAUSES[p.cause] ?? p.cause}${p.final ? ' (mort définitive)' : ''}`;
        break;
      case 'night.saved':
        text = `${name(p.playerId)} est sauvé(e)`;
        break;
      case 'elder.shield':
        text = `${name(p.playerId)} (Vieille branche) survit à l’attaque : bouclier utilisé`;
        break;
      case 'guard.protect':
        text = `${name(p.guardId)} (Salvateur) protège ${room(p.roomId)} (${name(p.playerId)})`;
        break;
      case 'guard.saved':
        text = `${name(p.playerId)} est protégé(e) par le Salvateur : les loups repartent bredouilles`;
        break;
      case 'fox.sniff':
        text = `${name(p.foxId)} (Renard) flaire ${Array.isArray(p.rooms) ? p.rooms.map(room).join(', ') : '?'} : ${p.found ? 'au moins un loup' : 'aucun loup'}`;
        break;
      case 'fox.lost':
        text = `${name(p.foxId)} (Renard) perd son flair`;
        break;
      case 'map.move':
        text = `${name(p.playerId)} va dans ${room(p.roomId)}`;
        break;
      case 'lovers':
        text = `Amoureux : ${name(p.a)} et ${name(p.b)}`;
        break;
      case 'role.changed':
        text = `${name(p.playerId)} devient ${roleName(p.roleId)}`;
        break;
      case 'death':
        text = `☠ ${name(p.playerId)} meurt (${p.role ? roleName(p.role) : 'rôle caché'})`;
        break;
      case 'death.cause':
        text = `   cause : ${CAUSES[p.cause] ?? p.cause}`;
        break;
      case 'revive':
        text = `✚ ${name(p.playerId)} est ressuscité(e)`;
        break;
      case 'mj.override':
        text = `Le MJ ${p.op === 'kill' ? 'tue' : 'ressuscite'} ${name(p.playerId)}`;
        break;
      case 'mj.control':
        text = p.op === 'addTime' ? `Le MJ ajoute ${p.seconds} s` : `Le MJ ${CONTROLS[p.op] ?? p.op}`;
        break;
      case 'vote.cast':
        text = `${name(p.voterId)} vote contre ${p.targetId ? name(p.targetId) : 'personne'}`;
        detail = true;
        break;
      case 'vote.tally': {
        const counts = Object.entries((p.counts ?? {}) as Record<string, number>).sort((a, b) => b[1] - a[1]);
        text = `Décompte${p.round === 2 ? ' du second tour' : ''} : ${counts.map(([id, c]) => `${name(id)} ${c}`).join(', ') || 'aucune voix'}`;
        break;
      }
      case 'vote.tie':
        text = `Égalité entre ${names(p.tied)}${p.handledBy ? ` : ${roleName(p.handledBy)} s’en charge` : ''}`;
        break;
      case 'vote.result':
        text = p.eliminated
          ? `Le village élimine ${name(p.eliminated)}`
          : p.spared
            ? `${name(p.spared)} est épargné(e)`
            : 'Personne n’est éliminé';
        break;
      case 'vote.allIn':
        text = 'Tout le monde a voté : plus que 15 s pour changer d’avis';
        break;
      case 'vote.restricted':
        text = `Votants autorisés demain : ${names(p.voters)}`;
        break;
      case 'idiot.pardoned':
        text = `${name(p.playerId)} est l’Idiot du village : il survit mais ne vote plus`;
        break;
      case 'maid.took':
        text = `${name(p.playerId)} (Servante) prend le rôle de ${name(p.eliminatedId)}`;
        break;
      case 'cue':
        text = p.kind === 'dawn.reveal' ? '🎬 Le MJ lance la révélation de la nuit' : '🎬 Le MJ lance l’animation d’arrivée';
        break;
      case 'bear.growl':
        text = '🐻 Le MJ grogne';
        break;
      case 'village.powersLost':
        text = 'Les villageois perdent leurs pouvoirs';
        break;
      case 'dead.chat':
        text = `💬 ${name(p.playerId)} : ${p.text}`;
        detail = true;
        break;
      case 'game.over':
        text = `🏁 ${winnerText(p.winner)}`;
        break;
      default:
        // timer, wake, step.start, step.end, config : sans intérêt pour la lecture
        text = null;
    }
    if (text === null) continue;
    const audience = e.visibility.to === 'all' ? 'public' : e.visibility.to;
    lines.push({ seq: e.seq, at: e.at, text, detail, audience });
  }
  return lines;
}

export const clock = (at: number) =>
  new Date(at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Le journal en texte brut, pour le télécharger à la fin de la partie. */
export const journalText = (lines: JournalLine[]) =>
  lines.map((l) => `${clock(l.at)}  ${l.text}${l.audience === 'public' ? '' : `  [${l.audience}]`}`).join('\n');
