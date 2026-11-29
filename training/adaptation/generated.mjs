import assert from 'node:assert/strict';
import {rng} from '../../dist/engine.js';
import {mean, mix} from './portfolio.mjs';
import {fitPrior, simulate, targetModes, tune, tuneHazard} from './signals.mjs';

const followup = process.argv[2] === 'followup';
assert.ok(process.argv.length === 2 || (followup && process.argv.length === 3));
const methods = ['always-pass', 'rules-only', 'tabular', 'frozen', 'bayes', 'meta', 'meta-tuned'];
if (followup) methods.push('hazard', 'hazard-reveal-only');
const horizon = 48;
const tasks = 256;
const bands = {prior: 410_000_000, tune: 420_000_000, hazardTune: 421_000_000,
  test: followup ? 440_000_000 : 430_000_000};
const prior = fitPrior(bands.prior);
const selection = tune(prior, bands.tune);
const hazardSelection = followup ? tuneHazard(bands.hazardTune) : [];
const config = {...selection[0].config, hazard: hazardSelection[0]?.hazard};
const windows = [[0, 1], [1, 8], [8, 24], [24, 32], [32, 48]];

function stats(rows) {
  const reward = rows.map(row => row.reward);
  return {reward: mean(reward), cumulativeRegret: rows.reduce((sum, row) => sum + row.regret, 0),
    call: mean(rows.map(row => row.call)), windows: windows.map(([a, b]) => mean(reward.slice(a, b)))};
}

function paired95(values, seed) {
  const random = rng(seed);
  const draws = Array.from({length: 2000}, () =>
    mean(values.map(() => values[Math.floor(random() * values.length)]))).sort((a, b) => a - b);
  return [draws[50], draws[1949]];
}

const targetFamilies = followup ? ['parity', 'sparse'] : ['restricted', 'asymmetric'];
const modes = followup ? ['strong-skew', 'contrarian', 'burst'] : targetModes;
const holdout = Object.fromEntries(targetFamilies.map((family, index) => [family, {
  modes: Object.fromEntries(modes.map((mode, j) => {
    const seedStart = bands.test + index * 100_000 + j * 10_000;
    const sessions = Array.from({length: tasks}, (_, i) => {
      const seed = seedStart + i;
      return methods.map(method => stats(simulate({family, seed, mode, method, horizon, prior: method.startsWith('hazard') ? undefined : prior, config})));
    });
    return [mode, {seedStart, sessions, summary: Object.fromEntries(methods.map((method, k) => {
      const rows = sessions.map(row => row[k]);
      const delta = sessions.map(row => row[k].reward - row[3].reward);
      return [method, {
        reward: mean(rows.map(row => row.reward)),
        pairedDeltaToFrozen95: paired95(delta, mix(seedStart, 4)),
        pairedDeltaToBayes95: paired95(sessions.map(row => row[k].reward - row[4].reward), mix(seedStart, 4)),
        cumulativeRegret: mean(rows.map(row => row.cumulativeRegret)),
        call: mean(rows.map(row => row.call)),
        windows: windows.map((_, i) => mean(rows.map(row => row.windows[i]))),
      }];
    }))}];
  })),
}]));
const cells = Object.values(holdout).flatMap(family => Object.values(family.modes));
assert.ok(cells.every(cell => cell.sessions.length === tasks
  && cell.sessions.flat().every(row => Number.isFinite(row.reward) && row.cumulativeRegret >= 0)));
const macro = Object.fromEntries(methods.map(method => {
  const rows = cells.map(cell => cell.summary[method]);
  return [method, {reward: mean(rows.map(row => row.reward)), worstReward: Math.min(...rows.map(row => row.reward)),
    cumulativeRegret: mean(rows.map(row => row.cumulativeRegret)),
    windows: windows.map((_, i) => mean(rows.map(row => row.windows[i])))}];
}));
console.log(JSON.stringify({protocol: 1, node: process.version, methods, horizon, tasks, bands, prior, selection, hazardSelection, windows, holdout, macro}));
