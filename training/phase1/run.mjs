import {mkdirSync, readFileSync, writeFileSync, renameSync} from 'node:fs';
import {gzipSync, gunzipSync} from 'node:zlib';
import {performance} from 'node:perf_hooks';
import {cpus} from 'node:os';
import {createGame, observation, step} from '../../dist/coup.js';
import {rng} from '../../dist/engine.js';
import {neuralCoupAction} from '../../dist/coup-policy.mjs';
import {cardPrior, claimInfo, claimProbability} from '../../dist/coup-belief.mjs';
import {advantage, challengeWindow} from '../challenge/policy.mjs';
import {base} from '../challenge/common.mjs';
import {fitImitator, playOpponent} from './opponents.mjs';
import {read, hash, modelPaths, checkManifest} from './freeze.mjs';
import {summarize, summarizeProbes} from './summary.mjs';

const path = 'training/phase1/manifest.json';
const frozen = read(path);
checkManifest(frozen);
const [, , , logistic, quadratic] = modelPaths.map(read);
const imitation = fitImitator(frozen.imitationSeed);
const variants = ['original', 'impossibility', 'prior-ev', 'bayes-ev', 'logistic', 'action', 'rate', 'quadratic'];
const [stage, output, expectedSelection] = process.argv.slice(2);
if (!['develop', 'confirm'].includes(stage) || !output) throw Error('usage: run.mjs develop OUTPUT_DIRECTORY | confirm OUTPUT_DIRECTORY SELECTION_SHA256');
mkdirSync(output, {recursive: true});
const startTime = performance.now();
const cpuStart = process.cpuUsage();
const timing = [];

function save(name, data) {
  const file = output + '/' + name;
  const bytes = name.endsWith('.gz') ? gzipSync(JSON.stringify(data)) : JSON.stringify(data, null, 2) + '\n';
  writeFileSync(file + '.tmp', bytes, {flag: 'wx'});
  renameSync(file + '.tmp', file);
}

function seedMix(seed, salt) {
  let x = Math.imul(seed ^ salt, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

function stratum(o, claimant) {
  return [o.phase + '/' + o.pending.type, o.players[o.player].influence + '/' + o.players[claimant].influence];
}

function forecast(table, event) {
  const {cell: [action, stakes], prior} = event;
  const bluff = conditional(table, action, stakes, false);
  const honest = conditional(table, action, stakes, true);
  const priorValue = (1 - prior) * bluff + prior * honest;
  const constant = pooled(table, action);
  if (prior === 0) return {truth: 0, value: bluff, priorValue, constant};
  // Calibrate claim likelihood ratios using evidence only from fit trajectories.
  const bin = Math.min(3, Math.floor(prior * 8));
  const {n = 0, t = 0, expected = 0} = table[action + '/prior/' + bin] ?? {};
  const oddsRatio = ((t + 4) / (n - t + 4)) / ((expected + 4) / (n - expected + 4));
  const truth = prior * oddsRatio / (1 - prior + prior * oddsRatio);
  return {truth, value: (1 - truth) * bluff + truth * honest, priorValue, constant};
}

function shrink(entry, parent, strength) {
  return ((entry?.delta ?? 0) + strength * parent) / ((entry?.n ?? 0) + strength);
}
function conditional(table, action, stakes, truth) {
  return shrink(table[action + '/' + stakes + '/' + truth],
    shrink(table[action + '/' + truth], shrink(table[String(truth)], 0, 8), 16), 12);
}
function pooled(table, action) {
  return shrink(table[action], shrink(table.all, 0, 8), 16);
}

function diagnostics(o, state) {
  const {claimant, role} = claimInfo(o);
  return {
    cell: stratum(o, claimant), role,
    prior: cardPrior(o), logistic: claimProbability(o, logistic),
    quadratic: advantage(o, quadratic),
    truth: state.players[claimant].cards.some(c => !c.revealed && c.role === role),
  };
}

function decision(o, variant, f, rate, random) {
  if (variant === 'original') return neuralCoupAction(o, base);
  if (!challengeWindow(o)) return neuralCoupAction(o, base);
  const prior = cardPrior(o);
  const call = {
    impossibility: () => prior === 0,
    'prior-ev': () => f.priorValue > 0,
    'bayes-ev': () => f.value > 0,
    logistic: () => claimProbability(o, logistic) < .5,
    action: () => f.constant > 0,
    rate: () => prior === 0 || random() < rate,
    quadratic: () => advantage(o, quadratic) > 0,
    explore: () => random() < .5,
  }[variant]();
  return o.legalActions.find(a => a.type === (call ? 'challenge' : 'pass'));
}

function match({seed, focal, starter, family, variant, table, rate, collect = false, probe = false}) {
  let state = createGame({seed, startingPlayer: starter});
  const opponentRandom = rng(seedMix(seed, 137292 + 73 * (1 - focal)));
  const focalRandom = rng(seedMix(seed, 292137 + 73 * focal));
  const probeRandom = rng(seedMix(seed, 18123 + 2 * focal + starter));
  const actions = [], events = [];
  let selected, windows = 0;
  while (state.phase !== 'finished' && actions.length < frozen.cap) {
    const player = state.activePlayer;
    const o = observation(state, player);
    const focalWindow = player === focal && challengeWindow(o);
    const event = focalWindow && (collect || probe) ? diagnostics(o, state) : null;
    const t = collect ? performance.now() : 0;
    // Policy inputs are computed from observation, independently of offline truth.
    const f = focalWindow && table ? forecast(table, {prior: cardPrior(o), cell: stratum(o, claimInfo(o).claimant)}) : null;
    const action = player === focal ? decision(o, variant, f, rate, focalRandom)
      : playOpponent(o, family, opponentRandom, imitation);
    if (collect && player === focal) timing.push(performance.now() - t);
    if (event) {
      const record = {...event, index: actions.length, call: action.type === 'challenge', ...(f ? {forecast: f} : {})};
      if (collect) events.push(record);
      if (probe && probeRandom() < 1 / ++windows) selected = {state, ...record};
    }
    actions.push(action);
    state = step(state, player, action);
  }
  if (state.phase !== 'finished') throw Error('unresolved match ' + JSON.stringify({seed, focal, starter, family, variant}));
  return {record: {seed, focal, starter, family, variant, winner: state.winner, actions, events}, selected};
}

function continuation(state, focal, family, type, pairSeed) {
  let s = step(state, focal, {type});
  const random = rng(pairSeed);
  let steps = 1;
  while (s.phase !== 'finished' && steps < frozen.cap) {
    const o = observation(s, s.activePlayer);
    s = step(s, o.player, o.player === focal ? neuralCoupAction(o, base) : playOpponent(o, family, random, imitation));
    steps++;
  }
  if (s.phase !== 'finished') throw Error('unresolved rollout');
  return {win: +(s.winner === focal), steps};
}

function grid(panel, families = panel.families) {
  const keys = [];
  for (const [start, count] of panel.bands) {
    for (let seed = start; seed < start + count; seed++) {
      for (const family of families) {
        for (const focal of [0, 1]) {
          for (const starter of [0, 1]) keys.push({seed, family, focal, starter});
        }
      }
    }
  }
  return keys;
}

function probes(entries, split, table) {
  return entries.map(key => {
    const {record, selected} = match({...key, variant: 'explore', probe: true, table});
    if (!selected) return {record, probe: null};
    const {state, ...event} = selected;
    const {seed, focal, starter, family} = key;
    const pairs = Array.from({length: frozen.rolloutPairs[split]}, (_, i) => {
      const pairSeed = seedMix(seed, 1819 + Math.imul(i + 1, 9817) + 11 * focal + starter + 13 * event.index);
      return ['challenge', 'pass'].map(type => continuation(state, focal, family, type, pairSeed));
    });
    const o = observation(state, focal), f = event.forecast;
    const calls = f && Object.fromEntries(variants.filter(v => v !== 'rate').map(v => [v, decision(o, v, f).type === 'challenge']));
    return {record, probe: {...event, pairs, calls}};
  });
}

function fit(rows) {
  const table = {};
  for (const {probe: event} of rows) {
    if (!event) continue;
    const {cell: [action, stakes], truth, prior} = event;
    const delta = event.pairs.reduce((sum, [call, pass]) => sum + call.win - pass.win, 0) / event.pairs.length;
    for (const key of ['all', action, String(truth), action + '/' + truth, action + '/' + stakes + '/' + truth]) {
      const cell = table[key] ??= {n: 0, delta: 0};
      cell.n++;
      cell.delta += delta;
    }
    if (prior > 0) {
      const cell = table[action + '/prior/' + Math.min(3, Math.floor(prior * 8))] ??= {n: 0, t: 0, expected: 0};
      cell.n++;
      cell.t += +truth;
      cell.expected += prior;
    }
  }
  return table;
}

function play(entries, policies, table, rate) {
  return policies.flatMap(variant => entries.map(key =>
    match({...key, variant, table, rate, collect: true}).record));
}

if (stage === 'develop') {
  const fitRows = probes(grid(frozen.panels.fit), 'fit');
  save('fit.json.gz', fitRows);
  const table = fit(fitRows);
  const entries = grid(frozen.panels.validation);
  const validation = play(entries, variants.filter(v => v !== 'rate'), table);
  const challengeRate = rows => {
    let calls = 0, windows = 0;
    for (const {events} of rows) {
      windows += events.length;
      calls += events.filter(e => e.call).length;
    }
    return calls / windows;
  };
  const target = challengeRate(validation.filter(r => r.variant === 'quadratic'));
  const rates = [];
  for (let i = 0; i <= frozen.rateGridDivisor; i++) {
    const rate = i / frozen.rateGridDivisor;
    const rows = play(entries, ['rate'], table, rate);
    rates.push({rate, achieved: challengeRate(rows)});
    save('rate-validation-' + i + '.json.gz', rows);
  }
  const selected = rates.reduce((best, r) => Math.abs(r.achieved - target) < Math.abs(best.achieved - target) ? r : best);
  validation.push(...JSON.parse(gunzipSync(readFileSync(output + '/rate-validation-' + Math.round(selected.rate * frozen.rateGridDivisor) + '.json.gz'))));
  save('validation.json.gz', validation);
  const summary = summarize(validation, entries, variants, frozen);
  const ranking = [...variants].sort((a, b) => summary.macro[b].win - summary.macro[a].win);
  const replicateValidation = frozen.panels.fit.bands.map(([start, count]) => {
    const trained = fitRows.filter(x => x.record.seed >= start && x.record.seed < start + count);
    const names = ['original', 'bayes-ev', 'action'];
    const rows = play(entries, names, fit(trained), null);
    save('replicate-' + start + '.json.gz', rows);
    return {start, count, cases: trained.filter(x => x.probe).length, summary: summarize(rows, entries, names, frozen).macro};
  });
  const validationProbes = probes(entries.filter(k => (k.seed - frozen.panels.validation.bands[0][0]) % 5 === 0), 'validation', table);
  save('validation-probes.json.gz', validationProbes);
  save('selection.json', {manifest: hash(path), table, imitation, target, rates, selectedRate: selected.rate,
    ranking, selectedPolicy: ranking[0], replicateValidation});
  save('validation-summary.json', {matches: summary, probes: summarizeProbes(validationProbes, selected.rate, frozen)});
} else {
  const lockPath = output + '/selection.json';
  if (hash(lockPath) !== expectedSelection) throw Error('selection does not match the pre-confirmation SHA-256');
  const lock = read(lockPath);
  if (lock.manifest !== hash(path)) throw Error('selection is from a different protocol');
  // Confirmatory execution consumes the committed selection byte for byte.
  const panel = frozen.panels.final;
  const rows = [], matched = [];
  for (const family of panel.families) {
    const entries = grid(panel, [family]);
    const records = play(entries, variants, lock.table, lock.selectedRate);
    save('final-' + family + '.json.gz', records);
    rows.push(...records);
    const probe = probes(entries.filter(k => (k.seed - panel.bands[0][0]) % 7 === 0), 'final', lock.table);
    save('probes-' + family + '.json.gz', probe);
    matched.push(...probe);
    console.log('finished', family, records.length);
  }
  save('final-summary.json', {selection: hash(output + '/selection.json'),
    matches: summarize(rows, grid(panel), variants, frozen, lock.selectedPolicy),
    probes: summarizeProbes(matched, lock.selectedRate, frozen)});
}
timing.sort((a, b) => a - b);
save(stage + '-compute.json', {
  node: process.version, arch: process.arch, platform: process.platform, cpu: cpus()[0]?.model,
  wallSeconds: (performance.now() - startTime) / 1000, cpuMicroseconds: process.cpuUsage(cpuStart),
  measuredPolicyCalls: timing.length, policyP95Milliseconds: timing[Math.floor(timing.length * .95)],
});
