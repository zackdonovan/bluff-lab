import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createGame, observation, step} from '../../dist/coup.js';
import {cardPrior, claimInfo} from '../../dist/coup-belief.mjs';
import {neuralCoupAction} from '../../dist/coup-policy.mjs';
import {base} from '../challenge/common.mjs';
import {challengeWindow} from '../challenge/policy.mjs';
import {checkManifest, hash, read} from './freeze.mjs';
import {summarize, summarizeProbes} from './summary.mjs';

const [directory, scope = 'all'] = process.argv.slice(2);
if (!directory || !['all', 'development', 'final'].includes(scope)) {
  throw Error('usage: verify.mjs RESULTS_DIRECTORY [all|development|final]');
}
const path = 'training/phase1/manifest.json';
const config = read(path);
checkManifest(config);
const load = name => JSON.parse(gunzipSync(readFileSync(directory + '/' + name)));
const lockPath = directory + '/selection.json';
const selection = read(lockPath);
assert.equal(selection.manifest, hash(path));
const development = scope !== 'final';
const confirm = scope !== 'development';
const validation = read(directory + '/validation-summary.json');
const final = confirm ? read(directory + '/final-summary.json') : null;
if (confirm) assert.equal(final.selection, hash(lockPath));
let matches = 0, transitions = 0, hiddenSwaps = 0;

function replay(record, probe) {
  let state = createGame({seed: record.seed, startingPlayer: record.starter});
  const events = new Map(record.events.map(e => [e.index, e]));
  assert.equal(events.size, record.events.length);
  if (probe) events.set(probe.index, probe);
  let windows = 0;
  for (const [i, action] of record.actions.entries()) {
    const player = state.activePlayer;
    const event = events.get(i);
    const o = player === record.focal ? observation(state, player) : null;
    if (o && challengeWindow(o)) {
      windows++;
      if (record.variant !== 'explore') assert.ok(event);
    } else if (o) {
      // Every stored focal move outside the intervention uses the exact greedy
      // browser inference entry point with its standard action guard.
      assert.deepEqual(action, neuralCoupAction(o, base));
    }
    if (event) {
      assert.ok(o && challengeWindow(o));
      const {role, claimant} = claimInfo(o);
      assert.equal(event.role, role);
      assert.equal(event.truth, state.players[claimant].cards.some(c => !c.revealed && c.role === role));
      assert.equal(event.call, action.type === 'challenge');
      assert.equal(event.prior, cardPrior(o));
      assert.ok(!event.truth || event.prior > 0);
      if (hiddenSwaps < 10_000) {
        const copy = structuredClone(state);
        const card = copy.players[claimant].cards.find(c => !c.revealed);
        [card.role, copy.deck[0]] = [copy.deck[0], card.role];
        assert.deepEqual(observation(copy, player), o);
        hiddenSwaps++;
      }
    }
    state = step(state, player, action);
  }
  if (record.variant === 'explore') assert.equal(Boolean(probe), windows > 0);
  else assert.equal(windows, events.size);
  assert.equal(state.phase, 'finished');
  assert.equal(state.winner, record.winner);
  matches++;
  transitions += record.actions.length;
}

const variants = Object.keys(validation.matches.macro);
const entries = panel => {
  const result = [];
  for (const [start, count] of panel.bands) {
    for (let seed = start; seed < start + count; seed++) {
      for (const family of panel.families) {
        for (const focal of [0, 1]) {
          for (const starter of [0, 1]) result.push({seed, family, focal, starter});
        }
      }
    }
  }
  return result;
};
function checkGrid(rows, grid, policies, pairs) {
  const key = ({family, seed, focal, starter, variant}) => JSON.stringify([family, seed, focal, starter, variant]);
  const keys = new Set(grid.flatMap(entry => policies.map(variant => key({...entry, variant}))));
  for (const row of rows) {
    assert.ok(keys.delete(key(row.record ?? row)), 'unexpected or duplicate match');
    if (row.probe) {
      assert.equal(row.probe.pairs.length, pairs);
      for (const pair of row.probe.pairs) {
        assert.equal(pair.length, 2);
        for (const {win, steps} of pair) {
          assert.ok(win === 0 || win === 1);
          assert.ok(Number.isInteger(steps) && steps > 0 && steps <= config.cap);
        }
      }
    }
  }
  assert.equal(keys.size, 0, 'incomplete match file');
}
function rate(rows) {
  let calls = 0, windows = 0;
  for (const {events} of rows) {
    windows += events.length;
    calls += events.filter(x => x.call).length;
  }
  return calls / windows;
}

const finalRecords = [], probeRecords = [], observedRates = [];
const validationEntries = entries(config.panels.validation);
const finalEntries = entries(config.panels.final);
for (const name of readdirSync(directory).filter(x => x.endsWith('.json.gz')).sort()) {
  const finalFile = name.startsWith('final-') || name.startsWith('probes-');
  if (finalFile ? !confirm : !development) continue;
  const rows = load(name);
  for (const row of rows) replay(row.record ?? row, row.probe);
  if (name === 'fit.json.gz') checkGrid(rows, entries(config.panels.fit), ['explore'], config.rolloutPairs.fit);
  if (name.startsWith('rate-validation-')) {
    checkGrid(rows, validationEntries, ['rate']);
    observedRates[Number(name.match(/-(\d+)\.json/)[1])] = rate(rows);
  }
  if (name.startsWith('replicate-')) checkGrid(rows, validationEntries, ['original', 'bayes-ev', 'action']);
  if (name === 'validation-probes.json.gz') checkGrid(rows, validationEntries.filter(k =>
    (k.seed - config.panels.validation.bands[0][0]) % 5 === 0), ['explore'], config.rolloutPairs.validation);
  if (name.startsWith('final-')) finalRecords.push(...rows);
  if (name.startsWith('probes-')) probeRecords.push(...rows);
}
if (development) {
  assert.deepEqual(observedRates, selection.rates.map(x => x.achieved));
  assert.equal(selection.selectedRate, selection.rates.reduce((best, x) =>
    Math.abs(x.achieved - selection.target) < Math.abs(best.achieved - selection.target) ? x : best).rate);
  const validationRecords = load('validation.json.gz');
  assert.equal(rate(validationRecords.filter(x => x.variant === 'quadratic')), selection.target);
  assert.deepEqual(summarize(validationRecords, validationEntries, variants, config), validation.matches);
  assert.deepEqual([...variants].sort((a, b) => validation.matches.macro[b].win - validation.matches.macro[a].win), selection.ranking);
  assert.equal(selection.selectedPolicy, selection.ranking[0]);
  assert.deepEqual(summarizeProbes(load('validation-probes.json.gz'), selection.selectedRate, config), validation.probes);
}
if (confirm) {
  checkGrid(probeRecords, finalEntries.filter(k => (k.seed - config.panels.final.bands[0][0]) % 7 === 0),
    ['explore'], config.rolloutPairs.final);
  assert.deepEqual(summarize(finalRecords, finalEntries, variants, config, selection.selectedPolicy), final.matches);
  // Bootstrap order follows manifest family order and ascending deal seed within each family.
  const orderedProbes = config.panels.final.families.flatMap(f => probeRecords.filter(x => x.record.family === f));
  assert.deepEqual(summarizeProbes(orderedProbes, selection.selectedRate, config), final.probes);
}
console.log(JSON.stringify({scope, matchesIncludingRepeatedValidationRows: matches, transitions, hiddenSwaps}));
