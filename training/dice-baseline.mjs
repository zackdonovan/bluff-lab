// Retained checkpoints and a fixed audit cohort. Run from any directory.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {simulateMatch, trainLocal} from '../dist/trainer.mjs';
import {rng} from '../dist/engine.js';
import {MiniDice} from './dice-cfr.mjs';

function load(name) {
  const bytes = readFileSync(new URL(`../dist/${name}.json`, import.meta.url));
  return {model: JSON.parse(bytes), sha256: createHash('sha256').update(bytes).digest('hex')};
}

const original = load('policy');
const frozen = load('policy-v2');
const seedStart = 73000000;
const dealSeeds = 200;
const models = [original, frozen];
const rows = [];
for (const opponent of ['balanced', 'aggressive', 'skeptical', 'support-bluffer']) {
  const records = [];
  for (let seed = seedStart; seed < seedStart + dealSeeds; seed++) {
    for (const focal of [0, 1]) {
      for (const starter of [0, 1]) {
        const wins = models.map(({model}) => +simulateMatch({seed, focal, starter, model, opponent}).win);
        records.push({seed, focal, starter, wins});
      }
    }
  }
  const clusterDeltas = Array.from({length: dealSeeds}, (_, index) =>
    records.slice(4 * index, 4 * index + 4).reduce((sum, {wins}) => sum + wins[1] - wins[0], 0) / 4);
  const random = rng(71391);
  const bootstrap = Array.from({length: 5000}, () => {
    let sum = 0;
    for (let i = 0; i < dealSeeds; i++) sum += clusterDeltas[Math.floor(random() * dealSeeds)];
    return sum / dealSeeds;
  }).sort((a, b) => a - b);
  const wins = models.map((_, i) => records.reduce((sum, record) => sum + record.wins[i], 0));
  rows.push({
    opponent, wins, gamesPerPolicy: records.length,
    pairedDifference: (wins[1] - wins[0]) / records.length,
    pairedBootstrap95: [bootstrap[124], bootstrap[4874]],
    records,
  });
}

const cfr = [11, 22, 33].map(seed => ({
  seed, checkpoints: [100, 1000, 10000].map(iterations => new MiniDice(3).train(iterations, seed).evaluate()),
}));

let checkpointRebuild;
if (process.argv.includes('--retrain')) {
  const seeds = [100, 200, 300];
  const descendants = await Promise.all(seeds.map(seed =>
    trainLocal({episodes: 2000, seed, style: 'balanced', initialPolicy: original.model})));
  const weights = original.model.weights.map((_, i) =>
    descendants.reduce((sum, run) => sum + run.model.weights[i], 0) / descendants.length);
  checkpointRebuild = {
    seeds, episodesPerSeed: 2000,
    maxAbsoluteWeightDifference: Math.max(...weights.map((w, i) => Math.abs(w - frozen.model.weights[i]))),
  };
}
console.log(JSON.stringify({
  node: process.version, sourceHashes: models.map(m => m.sha256), seedStart, dealSeeds,
  modelOrder: ['policy.json', 'policy-v2.json'],
  cfrGame: 'one die per player, three faces, one round; checkpoints replay the same seeded prefix',
  cfr, checkpointRebuild, rows,
}, null, 2));
