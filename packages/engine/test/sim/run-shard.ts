import fc from 'fast-check';
import { expect } from 'vitest';
import { simulate } from '../bot.js';

/** Nombre total de parties : SIM_RUNS (10 000 pour `pnpm sim`, 1 000 par défaut). */
export const TOTAL = Number(process.env.SIM_RUNS ?? 1_000);
export const SHARDS = 4;

export function runShard(shard: number) {
  const runs = Math.ceil(TOTAL / SHARDS);
  fc.assert(
    fc.property(fc.integer(), fc.integer({ min: 5, max: 20 }), (seed, n) => {
      const res = simulate(seed, n);
      expect(res.problems, `graine ${seed}, ${n} joueurs`).toEqual([]);
    }),
    { numRuns: runs, seed: 1000 + shard },
  );
}
