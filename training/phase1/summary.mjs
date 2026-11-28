import {rng} from '../../dist/engine.js';

const key = ({seed, focal, starter, family}) => JSON.stringify([seed, focal, starter, family]);
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const logLoss = (p, y) => -Math.log(Math.max(1e-12, y ? p : 1 - p));
const increment = (obj, key, value = 1) => { obj[key] = (obj[key] ?? 0) + value; };

function interval(values, {seed, draws}, alpha = .025) {
  const random = rng(seed);
  const n = values.length;
  const samples = Array.from({length: draws}, () => {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += values[Math.floor(random() * n)];
    return sum / n;
  }).sort((a, b) => a - b);
  return [samples[Math.floor(draws * alpha)], samples[Math.ceil(draws * (1 - alpha)) - 1]];
}
function addEvent(metrics, e) {
  increment(metrics, 'windows');
  increment(metrics, 'true', +e.truth);
  increment(metrics, 'calls', +e.call);
  increment(metrics, 'caught', +(e.call && !e.truth));
  increment(metrics, 'impossible', +(e.prior === 0));
}
function eventMetrics(rows) {
  const overall = {}, phases = {}, actions = {};
  let steps = 0, aboveSensitivityCap = 0, maxSteps = 0;
  for (const row of rows) {
    steps += row.actions.length;
    maxSteps = Math.max(maxSteps, row.actions.length);
    for (const e of row.events) {
      addEvent(overall, e);
      addEvent(phases[e.cell[0].split('/')[0]] ??= {}, e);
      addEvent(actions[e.cell[0]] ??= {}, e);
    }
  }
  return {overall, phases, actions, steps, maxSteps, aboveSensitivityCap};
}

export function summarize(rows, entries, variants, config, reference = 'original') {
  const expected = new Set(entries.map(key));
  const indexed = Object.fromEntries(variants.map(v => [v, new Map()]));
  for (const row of rows) {
    const k = key(row), index = indexed[row.variant];
    if (!index || !expected.has(k) || index.has(k) || ![0, 1].includes(row.winner)
        || !Array.isArray(row.actions) || !row.actions.length || row.actions.length > config.cap
        || !Array.isArray(row.events)) throw Error('invalid or duplicate completed match ' + k);
    index.set(k, row);
  }
  if (variants.some(v => indexed[v].size !== expected.size)) throw Error('incomplete match grid');
  const groups = Object.groupBy(entries, entry => entry.family);
  const family = {}, macroClusters = {};
  for (const [name, group] of Object.entries(groups)) {
    family[name] = {};
    for (const v of variants) {
      const records = group.map(entry => indexed[v].get(key(entry)));
      const clusters = new Map(), diffs = new Map();
      let wins = 0;
      for (const row of records) {
        const win = +(row.winner === row.focal);
        const baseline = +(indexed[reference].get(key(row)).winner === row.focal);
        wins += win;
        clusters.set(row.seed, (clusters.get(row.seed) ?? 0) + win / 4);
        diffs.set(row.seed, (diffs.get(row.seed) ?? 0) + (win - baseline) / 4);
      }
      const macro = macroClusters[v] ??= new Map();
      for (const [seed, win] of clusters) {
        const x = macro.get(seed) ?? {win: 0, delta: 0};
        x.win += win / Object.keys(groups).length;
        x.delta += diffs.get(seed) / Object.keys(groups).length;
        macro.set(seed, x);
      }
      const metrics = eventMetrics(records);
      metrics.aboveSensitivityCap = records.filter(r => r.actions.length > config.sensitivityCap).length;
      family[name][v] = {games: records.length, wins, win: wins / records.length,
        win95: interval([...clusters.values()], config.bootstrap),
        delta: mean([...diffs.values()]), delta95: interval([...diffs.values()], config.bootstrap),
        simultaneousLower95: interval([...diffs.values()], config.bootstrap, .05 / Object.keys(groups).length)[0], ...metrics};
    }
  }
  const macro = Object.fromEntries(variants.map(v => {
    const values = [...macroClusters[v].values()];
    const wins = values.map(x => x.win), deltas = values.map(x => x.delta);
    const windows = Object.values(family).map(f => f[v].overall);
    return [v, {win: mean(wins), win95: interval(wins, config.bootstrap),
      delta: mean(deltas), delta95: interval(deltas, config.bootstrap),
      calls: windows.reduce((a, x) => a + x.calls, 0),
      windows: windows.reduce((a, x) => a + x.windows, 0)}];
  }));
  return {reference, macro, family};
}

export function summarizeProbes(rows, rate, config) {
  return Object.fromEntries(Object.entries(Object.groupBy(rows, x => x.record.family)).map(([family, matches]) => {
    const models = {}, actions = {}, decisions = {};
    let cases = 0, rolloutSteps = 0, rolloutBranches = 0, repeatedPairs = 0, capSensitivityBranches = 0;
    for (const {record, probe: e} of matches) {
      if (!e) continue;
      cases++;
      rolloutBranches += 2 * e.pairs.length;
      rolloutSteps += e.pairs.flat().reduce((a, b) => a + b.steps, 0);
      capSensitivityBranches += e.pairs.flat().filter(x => x.steps > config.sensitivityCap).length;
      repeatedPairs += +(new Set(e.pairs.map(p => p.map(x => x.win).join('/'))).size === 1);
      for (const [name, p] of Object.entries({prior: e.prior, bayes: e.forecast.truth, logistic: e.logistic})) {
        const model = models[name] ??= {n: 0, brier: 0, log: 0, bins: Array.from({length: 5}, () => ({n: 0, predicted: 0, truth: 0}))};
        model.n++;
        model.brier += (p - +e.truth) ** 2;
        model.log += logLoss(p, e.truth);
        const bin = model.bins[Math.min(4, Math.floor(p * 5))];
        bin.n++;
        bin.predicted += p;
        bin.truth += +e.truth;
      }
      const [call, pass] = [0, 1].map(i => mean(e.pairs.map(pair => pair[i].win)));
      for (const name of ['all', e.cell[0], e.cell[0] + '/' + e.truth]) {
        const a = actions[name] ??= {n: 0, call: 0, pass: 0};
        a.n++;
        a.call += call;
        a.pass += pass;
      }
      for (const [name, p] of Object.entries({...e.calls, rate: e.prior === 0 ? 1 : rate})) {
        const d = decisions[name] ??= new Map();
        const x = d.get(record.seed) ?? {value: 0, regret: 0, n: 0};
        const value = p * call + (1 - p) * pass;
        x.value += value - pass;
        x.regret += Math.max(call, pass) - value;
        x.n++;
        d.set(record.seed, x);
      }
    }
    const support = matches.length / 4;
    const decisionSummary = Object.fromEntries(Object.entries(decisions).map(([name, clusters]) => {
      // Ratio bootstrap by deal, preserving missing windows and within-deal nesting.
      const seeds = [...new Set(matches.map(x => x.record.seed))];
      const source = seeds.map(seed => clusters.get(seed) ?? {value: 0, regret: 0, n: 0});
      const random = rng(config.bootstrap.seed);
      const bootstrap = Array.from({length: config.bootstrap.draws}, () => {
        let v = 0, n = 0;
        for (let i = 0; i < support; i++) {
          const x = source[Math.floor(random() * support)];
          v += x.value;
          n += x.n;
        }
        return n ? v / n : null;
      }).filter(x => x !== null).sort((a, b) => a - b);
      return [name, {advantageOverPass: source.reduce((a, x) => a + x.value, 0) / cases,
        advantage95: [bootstrap[Math.floor(bootstrap.length * .025)], bootstrap[Math.ceil(bootstrap.length * .975) - 1]],
        regret: source.reduce((a, x) => a + x.regret, 0) / cases}];
    }));
    for (const model of Object.values(models)) {
      model.brier /= model.n;
      model.log /= model.n;
    }
    return [family, {matches: matches.length, cases, rolloutSteps, rolloutBranches, repeatedPairs,
      capSensitivityBranches, models, actions, decisions: decisionSummary}];
  }));
}
