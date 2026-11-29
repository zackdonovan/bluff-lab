import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {rng} from '../../dist/engine.js';
import {games} from './matches.mjs';
import {mean, mix, portfolio} from './portfolio.mjs';

const horizon = 12;
const sessions = 96;
const referenceDeals = 160;
const testStart = 310_000_000;
const referenceStart = 320_000_000;
const methods = ['static-0', 'static-1', 'static-2', 'static-3', 'ucb', 'bayes', 'robust'];
const windows = [[0, 1], [1, 4], [4, 8], [8, 12]];

function interval(values, seed) {
  const random = rng(seed);
  const draws = Array.from({length: 2000}, () =>
    mean(values.map(() => values[Math.floor(random() * values.length)]))).sort((a, b) => a - b);
  return [draws[50], draws[1949]];
}

function runFamily(game, family, familyIndex) {
  const modes = family === 'switch' ? game.switchModes : [family];
  const offset = familyIndex * 100_000;
  const references = Object.fromEntries(modes.map((mode, index) => {
    const samples = Array.from({length: referenceDeals}, (_, deal) => {
      const seed = referenceStart + offset + index * 10_000 + deal;
      return game.arms.map((_, arm) => mean([0, 1, 2, 3].map(cell =>
        game.play(seed, cell % 2, Math.floor(cell / 2), mode, arm))));
    });
    const scores = game.arms.map((_, arm) => mean(samples.map(row => row[arm])));
    return [mode, {scores, best: scores.indexOf(Math.max(...scores))}];
  }));
  const modeAt = t => modes[Math.floor(t / (horizon / 2)) % modes.length];
  const rows = Array.from({length: sessions}, (_, session) =>
    Array.from({length: 4}, (_, cell) => {
      const focal = cell % 2, starter = Math.floor(cell / 2);
      const policies = methods.slice(4).map((method, i) =>
        portfolio(method, game.arms.length, mix(testStart + offset + session, cell * 8 + i)));
      return Array.from({length: horizon}, (_, t) => {
        const seed = testStart + offset + session * horizon + t;
        const mode = modeAt(t);
        const wins = game.arms.map((_, arm) => game.play(seed, focal, starter, mode, arm));
        const selected = policies.map(policy => policy.select());
        policies.forEach((policy, index) => policy.update(selected[index], wins[selected[index]]));
        return {seed, mode, wins, selected};
      });
    }));

  const methodsBySession = rows.map((cells, session) => methods.map((_, method) => {
    const outcomes = Array.from({length: horizon}, (_, t) => mean(cells.map((matches, cell) => {
      const row = matches[t];
      assert.equal(row.seed, testStart + offset + session * horizon + t);
      assert.equal(row.mode, modeAt(t));
      assert.ok(row.wins.every(win => win === 0 || win === 1));
      assert.equal(row.wins.length, game.arms.length);
      assert.ok(row.selected.every(arm => Number.isInteger(arm) && arm >= 0 && arm < game.arms.length));
      assert.equal(row.selected.length, methods.length - 4);
      if (t === 0 && method >= 4) assert.equal(row.selected[method - 4], 0);
      return row.wins[method < 4 ? method : row.selected[method - 4]];
    })));
    return {outcomes, win: mean(outcomes)};
  }));
  const summary = Object.fromEntries(methods.map((method, i) => {
    const values = methodsBySession.map(row => row[i]);
    const deltas = values.map(({win}, session) => win - methodsBySession[session][0].win);
    return [method, {
      win: mean(values.map(v => v.win)),
      delta: mean(deltas),
      paired95: interval(deltas, mix(offset, 6683)),
      windows: windows.map(([start, end]) => mean(values.flatMap(v => v.outcomes.slice(start, end)))),
      regret: Array.from({length: horizon}, (_, t) =>
        mean(rows.flatMap(cells => cells.map(matches => {
          const {mode, wins} = matches[t];
          return wins[references[mode].best];
        }))) - mean(values.map(v => v.outcomes[t]))),
    }];
  }));
  for (const values of Object.values(summary)) {
    for (let t = 1; t < horizon; t++) values.regret[t] += values.regret[t - 1];
  }
  return {references, summary, rows};
}

const selected = process.argv.slice(2);
const started = performance.now();
const output = {};
for (const [name, game] of Object.entries(games)) {
  if (selected.length && !selected.includes(name)) continue;
  const families = Object.fromEntries(game.families.map((family, index) => {
    const result = runFamily(game, family, index);
    console.error(name, family, Math.round((performance.now() - started) / 1000), 's');
    return [family, result];
  }));
  output[name] = {
    arms: game.arms,
    families,
    macro: Object.fromEntries(methods.map(method => {
      const values = Object.values(families).map(family => family.summary[method]);
      return [method, {
        win: mean(values.map(v => v.win)),
        worstWin: Math.min(...values.map(v => v.win)),
        worstDelta: Math.min(...values.map(v => v.delta)),
        cumulativeRegret: mean(values.map(v => v.regret.at(-1))),
        windows: windows.map((_, index) => mean(values.map(v => v.windows[index]))),
      }];
    })),
  };
}
assert.ok(Object.keys(output).length && selected.every(name => name in output));
console.log(JSON.stringify({protocol: 1, node: process.version, horizon, sessions, referenceDeals, testStart,
  referenceStart, windows, games: output}));
