import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import test from 'node:test';
import {families, generate, strategy, evidence, simulate} from './signals.mjs';
import {games} from './matches.mjs';
import {portfolio} from './portfolio.mjs';

test('generated joint likelihood conserves probability and matches manual binary Bayes', () => {
  for (const family of Object.keys(families)) {
    const game = generate(family, 123);
    const table = strategy(game, 1.4, .8);
    let total = 0;
    for (let h = 0; h < game.size; h++) {
      for (let s = 0; s < game.size; s++) {
        const [bluff, truth] = evidence(game, table, h, s);
        assert.ok(bluff > 0 && truth > 0);
        total += bluff + truth;
      }
    }
    assert.ok(Math.abs(total - 1) < 1e-12);
  }
  const game = generate('binary', 123);
  const table = strategy(game, 1.4, .8);
  const [bluff, truth] = evidence(game, table, 0, 0);
  const odds = game.states[0] / game.states[1] * (.66 / .34) * table[0][0] / table[1][0];
  assert.ok(Math.abs(truth / bluff - odds) < 1e-12);
});

test('zero-hazard uniform filter agrees exactly with the stationary Bayesian filter', () => {
  const options = {family: 'parity', seed: 451, mode: 'burst', horizon: 48};
  assert.deepEqual(simulate({...options, method: 'bayes'}),
    simulate({...options, method: 'hazard', config: {hazard: 0}}));
});

test('generated feedback censors truth when passing and regret is nonnegative', () => {
  const rows = simulate({family: 'sparse', seed: 12, mode: 'contrarian', horizon: 48, method: 'always-pass'});
  assert.ok(rows.every(r => r.revealed === null && r.reward === 0 && r.regret >= 0));
  assert.ok(rows.some(r => r.regret > 0));
});

test('Phase 1 comparator derives from archived fit-only records', () => {
  const archive = JSON.parse(gunzipSync(readFileSync('training/phase1/results/fit.json.gz')));
  const expected = {};
  for (const {probe} of archive) {
    if (!probe) continue;
    const delta = probe.pairs.reduce((sum, [call, pass]) => sum + call.win - pass.win, 0) / probe.pairs.length;
    for (const key of ['all', probe.cell[0]]) {
      const cell = expected[key] ??= {n: 0, delta: 0};
      cell.n++;
      cell.delta += delta;
    }
  }
  assert.deepEqual(JSON.parse(readFileSync('training/adaptation/phase1-action.json')), expected);
});

test('portfolio arms resolve deterministic games on the standard engine entry points', () => {
  for (const game of Object.values(games)) {
    for (const family of game.families.filter(name => name !== 'switch')) {
      for (const [arm] of game.arms.entries()) {
        const play = () => game.play(320200000, 0, 0, family, arm);
        const result = play();
        assert.ok(result === 0 || result === 1);
        assert.equal(play(), result);
      }
    }
  }
});

test('portfolio sessions start at the same frozen anchor and reset all context', () => {
  for (const method of ['ucb', 'bayes', 'robust']) {
    const exercise = () => {
      const policy = portfolio(method, 4, 64);
      return Array.from({length: 12}, (_, i) => {
        const arm = policy.select();
        policy.update(arm, i % 2);
        return arm;
      });
    };
    const first = exercise();
    assert.equal(first[0], 0);
    assert.deepEqual(first, exercise());
  }
});
