import { it } from 'vitest';
import { SHARDS, TOTAL, runShard } from './run-shard.js';

it(`parties simulées, lot 2/${SHARDS} (${Math.ceil(TOTAL / SHARDS)} parties) : finies, vainqueur cohérent, aucune fuite`, () => runShard(2));
