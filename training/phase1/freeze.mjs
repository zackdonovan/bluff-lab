import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {families} from './opponents.mjs';

export const read = path => JSON.parse(readFileSync(path));
export const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex');
export const modelPaths = [
  'dist/coup-neural-policy.json', 'dist/coup-trained-pressure.json', 'dist/coup-trained-careful.json',
  'dist/coup-belief.json', 'training/challenge/model.json',
];
const files = [...modelPaths, 'dist/coup.js', 'dist/engine.js', 'dist/coup-policy.mjs',
  'dist/coup-belief.mjs', 'dist/coup-robust.mjs', 'training/challenge/common.mjs',
  'training/challenge/policy.mjs', 'training/coup-opponents.mjs',
  ...['freeze', 'opponents', 'run', 'summary'].map(x => 'training/phase1/' + x + '.mjs')];

export function manifest() {
  const [base, pressure, careful, belief, head] = modelPaths.map(read);
  const plan = head.training.plan;
  const seedRange = (artifact, use, start, count) => ({artifact, use, start, count});
  const historical = [
    ...base.training.plan.trainingSeeds.map(seed => seedRange(modelPaths[0], 'fit', seed * 100000, base.training.plan.episodesPerSeed)),
    ...[pressure, careful].map((m, i) => seedRange(modelPaths[i + 1], 'inferred fit', m.training.seed * 100000, m.training.episodes)),
    seedRange(modelPaths[0], 'historical evaluation (conservative)', base.training.plan.evaluationSeedStart, base.training.plan.evaluationGamesPerOpponent),
    seedRange(modelPaths[3], 'fit', belief.training.seed_start, belief.training.games),
    ...['train', 'validation', 'test'].map(split => seedRange(modelPaths[4], split,
      plan[split + 'SeedStart'], split === 'test' ? plan.testSeedsPerOpponent : plan[split + 'Games'])),
  ];
  return {
    protocol: 'bluff-lab-coup-phase1-v1', auditedRevision: '19feafc0aad95e39f284c96210fdd7faf9b31dc0',
    node: 'v24.22.3', cap: 600, sensitivityCap: 120, bootstrap: {seed: 41603, draws: 4000},
    rolloutPairs: {fit: 8, validation: 16, final: 16},
    imitationSeed: 188513, rateGridDivisor: 20,
    lineage: {
      base: {parents: ['unavailable component actors 81–83'], status: 'reported training ranges; missing component weights and source'},
      historicalStyles: {parent: 'unavailable component 81 of base', family: 'historical residual', status: 'inferred child fit ranges; historical style evaluation/validation incomplete'},
      belief: {parents: [], status: 'reported collection range; incomplete generator and selection lineage'},
      quadratic: {parents: [modelPaths[0]], status: 'audited reproducible fit/validation; inherits base lineage gaps'},
      imitation: {parents: [], status: 'independent synthetic labels from checked-in generator'},
      historical,
    },
    panels: {
      fit: {families: families.fit, bands: Array.from({length: 5}, (_, i) => [90_000_000 + i * 10_000, 30])},
      validation: {families: families.validation, bands: [[91_000_000, 200]]},
      final: {families: families.final, bands: [[92_000_000, 500]]},
    },
    sha256: Object.fromEntries(files.map(path => [path, hash(path)])),
  };
}

export function checkManifest(frozen, current = manifest()) {
  if (process.version !== frozen.node || JSON.stringify(frozen) !== JSON.stringify(current)) {
    throw Error('manifest, source hashes or runtime differ from the frozen protocol');
  }
  const used = new Set();
  const opponents = new Set();
  for (const {families, bands} of Object.values(frozen.panels)) {
    for (const family of families) {
      if (opponents.has(family)) throw Error('opponent overlap');
      opponents.add(family);
    }
    for (const [start, count] of bands) {
      for (let seed = start; seed < start + count; seed++) {
        if (used.has(seed) || frozen.lineage.historical.some(r => seed >= r.start && seed < r.start + r.count)) {
          throw Error('deal seed overlaps another split or recorded lineage');
        }
        used.add(seed);
      }
    }
  }
}

if (process.argv[1]?.endsWith('/freeze.mjs')) console.log(JSON.stringify(manifest(), null, 2));
