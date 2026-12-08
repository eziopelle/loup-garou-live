import type { DurationKey, Durations } from '@lg/engine';

/**
 * Durées « par défaut » du MJ : dès qu'il retouche un timer (au lobby ou en jouant), la nouvelle valeur est
 * gardée sur son navigateur et réappliquée à toutes ses prochaines parties.
 */
const KEY = 'lg.durations';

export function savedDurations(): Partial<Durations> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Durations>;
  } catch {
    return {};
  }
}

export function saveDuration(key: DurationKey, seconds: number) {
  localStorage.setItem(KEY, JSON.stringify({ ...savedDurations(), [key]: Math.max(0, Math.round(seconds)) }));
}

/** Réglages enregistrés qui diffèrent de ceux de la partie. */
export function pendingDefaults(current: Durations): Partial<Durations> {
  const out: Partial<Durations> = {};
  for (const [k, val] of Object.entries(savedDurations()) as [DurationKey, number][])
    if (typeof val === 'number' && current[k] !== val) out[k] = val;
  return out;
}
