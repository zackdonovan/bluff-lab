import {rng} from '../../dist/engine.js';
import {mean, mix, sample} from './portfolio.mjs';

export const families = {
  binary: {size: 2, hintAccuracy: .66, claim: (state, signal) => state === signal},
  cyclic: {size: 3, hintAccuracy: .58, claim: (state, signal) => state !== (signal + 1) % 3},
  restricted: {size: 4, hintAccuracy: .58, claim: (state, signal) => state === signal || state === (signal + 1) % 4},
  asymmetric: {size: 3, hintAccuracy: .70, claim: (state, signal) => signal === 0 ? state !== 2 : state === signal},
  parity: {size: 4, hintAccuracy: .52, claim: (state, signal) => (state + signal) % 2 === 0},
  sparse: {size: 5, hintAccuracy: .62, claim: (state, signal) => state === signal},
};

export function generate(family, seed) {
  const {size, hintAccuracy, claim} = families[family];
  const random = rng(seed);
  const raw = Array.from({length: size}, () => .25 + random());
  const states = raw.map(x => x / raw.reduce((a, b) => a + b));
  const rewards = [.8 + .4 * random(), .65 + .55 * random()];
  // Every signal has true and false states. False calls cost rewards[1].
  return {size, states, rewards, claim, hint: (state, hint) =>
    state === hint ? hintAccuracy : (1 - hintAccuracy) / (size - 1)};
}

const modelGrid = [-3, -1.5, -.5, 0, .5, 1.5, 3];
const uniform = modelGrid.map(() => 1 / modelGrid.length);

export function strategy(game, slope, skew = 0) {
  return Array.from({length: game.size}, (_, state) => {
    const raw = Array.from({length: game.size}, (_, signal) =>
      Math.exp(slope * +game.claim(state, signal) + skew * Math.sin(2 * state + signal)));
    const total = raw.reduce((sum, x) => sum + x);
    return raw.map(x => x / total);
  });
}

export function evidence(game, table, hint, signal) {
  let truth = 0, bluff = 0;
  for (let state = 0; state < game.size; state++) {
    const probability = game.states[state] * game.hint(state, hint) * table[state][signal];
    if (game.claim(state, signal)) truth += probability;
    else bluff += probability;
  }
  return [bluff, truth];
}

function compiled(game, table) {
  return Array.from({length: game.size}, (_, hint) => Array.from({length: game.size}, (_, signal) => {
    const [bluff, truth] = evidence(game, table, hint, signal);
    return {bluff, truth, value: (bluff * game.rewards[0] - truth * game.rewards[1]) / (bluff + truth)};
  }));
}

const sourceModes = ['truthful', 'truthful', 'truthful', 'bluff', 'mixed'];
export const targetModes = ['honest-shift', 'bluff-shift', 'switch', 'reactive'];
const parameters = {
  truthful: [2.5, .2], bluff: [-1.6, .3], mixed: [.25, .4],
  'honest-shift': [1.2, 1.1], 'bluff-shift': [-2.1, -.8],
  'strong-skew': [.85, -2.0], 'contrarian': [-1.35, 1.75],
};

function policyTables(game) {
  return Object.fromEntries(Object.entries(parameters).map(([key, pair]) => [key, strategy(game, ...pair)]));
}

function averagePosterior(logMass) {
  const max = Math.max(...logMass);
  const weights = logMass.map(x => Math.exp(x - max));
  const total = weights.reduce((sum, x) => sum + x);
  return weights.map(x => x / total);
}

function agent(method, game, prior, seed, config) {
  const random = rng(seed);
  const fitted = modelGrid.map(slope => compiled(game, strategy(game, slope)));
  const rulesOnly = fitted[3];
  const logMass = Array(uniform.length).fill(0);
  const reveals = new Map();
  const priorLog = prior.map(Math.log);
  const switching = ['hazard', 'hazard-reveal-only'].includes(method);
  let contextPrior = prior;
  return {
    decide(hint, signal) {
      if (method === 'always-pass') return false;
      if (method === 'rules-only') return rulesOnly[hint][signal].value > 0;
      if (method === 'tabular') {
        const [calls, bluffs] = reveals.get(hint * game.size + signal) ?? [0, 0];
        const p = (1 + bluffs) / (2 + calls);
        return random() < .12 || p * game.rewards[0] - (1 - p) * game.rewards[1] > 0;
      }
      const context = switching ? contextPrior : method === 'frozen' ? prior
        : averagePosterior(logMass.map((mass, i) => priorLog[i] + mass));
      const models = fitted.map(table => table[hint][signal]);
      // The current signal carries both state information and task evidence.
      const predictive = models.map(({bluff, truth}, i) => context[i] * (bluff + truth));
      const total = predictive.reduce((sum, x) => sum + x);
      const value = models.reduce((sum, model, i) => sum + predictive[i] * model.value, 0) / total;
      if (method !== 'meta-tuned') return value > 0;
      const variance = models.reduce((sum, model, i) => sum + predictive[i] * (model.value - value) ** 2, 0) / total;
      return value > config.penalty * Math.sqrt(variance);
    },
    see(hint, signal, truth) {
      if (method === 'tabular' && truth !== null) {
        const key = hint * game.size + signal;
        const [calls, bluffs] = reveals.get(key) ?? [0, 0];
        reveals.set(key, [calls + 1, bluffs + +!truth]);
      }
      if (!switching && !['bayes', 'meta', 'meta-tuned'].includes(method)) return;
      const likelihoods = fitted.map(table => {
        const {bluff, truth: honest} = table[hint][signal];
        return truth === null ? bluff + honest : truth ? honest : bluff;
      });
      if (switching) {
        // Transition to a fresh type with the fixed hazard after each round.
        // The ablation still sees the current claim at decision time.
        const posterior = method === 'hazard-reveal-only' && truth === null ? contextPrior
          : averagePosterior(likelihoods.map((value, i) => Math.log(value * contextPrior[i])));
        contextPrior = posterior.map((p, i) => (1 - config.hazard) * p + config.hazard * prior[i]);
        return;
      }
      for (const [i, likelihood] of likelihoods.entries()) {
        logMass[i] = (method === 'meta-tuned' ? config.discount : 1) * logMass[i] + Math.log(likelihood);
      }
    },
  };
}

export function simulate({family, seed, mode, method, horizon, prior = uniform, config}) {
  const game = generate(family, mix(seed, 1));
  const tables = policyTables(game);
  const evaluations = Object.fromEntries(Object.entries(tables).map(([key, table]) => [key, compiled(game, table)]));
  const focal = agent(method, game, method === 'bayes' ? uniform : prior, mix(seed, 2), config);
  const random = rng(mix(seed, 3));
  const rows = [];
  let calls = 0;
  for (let t = 0; t < horizon; t++) {
    let opponent = mode;
    if (mode === 'source-switch') opponent = t < horizon / 2 ? 'truthful' : 'bluff';
    if (mode === 'burst') opponent = t % 16 < 9 ? 'strong-skew' : 'contrarian';
    if (mode === 'switch') opponent = t < horizon / 2 ? 'honest-shift' : 'bluff-shift';
    if (mode === 'reactive') opponent = (calls + 2) / (t + 4) > .35 ? 'honest-shift' : 'bluff-shift';
    const state = sample(game.states, random);
    const hint = sample(Array.from({length: game.size}, (_, value) => game.hint(state, value)), random);
    const signal = sample(tables[opponent][state], random);
    const call = focal.decide(hint, signal);
    const truth = game.claim(state, signal);
    const expected = evaluations[opponent][hint][signal].value;
    const regret = Math.max(0, expected) - (call ? expected : 0);
    focal.see(hint, signal, call ? truth : null);
    calls += +call;
    rows.push({call: +call, reward: call ? truth ? -game.rewards[1] : game.rewards[0] : 0,
      regret, hint, signal, revealed: call ? truth : null, mode: opponent});
  }
  return rows;
}

// Fit a categorical prior over latent strategies by maximizing episode
// marginal likelihood with a weak uniform pseudocount. Only source tasks
// supply observations, collected using the same rule-only behavior policy.
export function fitPrior(start, tasks = 120) {
  const likelihoods = Array.from({length: tasks}, (_, i) => {
    const family = i % 2 ? 'binary' : 'cyclic';
    const seed = start + i;
    const game = generate(family, mix(seed, 1));
    const rows = simulate({family, seed, mode: sourceModes[i % sourceModes.length], method: 'rules-only', horizon: 24});
    return modelGrid.map(slope => {
      const table = compiled(game, strategy(game, slope));
      return rows.reduce((logMass, {hint, signal, revealed}) => {
        const {bluff, truth} = table[hint][signal];
        return logMass + Math.log(revealed === null ? bluff + truth : revealed ? truth : bluff);
      }, 0);
    });
  });
  let prior = uniform;
  for (let iteration = 0; iteration < 30; iteration++) {
    const responsibilities = likelihoods.map(row => averagePosterior(row.map((mass, i) => mass + Math.log(prior[i]))));
    prior = prior.map((_, i) => (1 + responsibilities.reduce((sum, row) => sum + row[i], 0)) / (tasks + prior.length));
  }
  return prior;
}

// Optimize undiscounted return across source tasks for the frozen inference
// configuration. This is a small discrete outer-loop meta-RL baseline.
export function tune(prior, start) {
  const candidates = [.7, .9, 1].flatMap(discount => [0, .5, 1].map(penalty => ({discount, penalty})));
  return candidates.map(config => {
    const rewards = Array.from({length: 120}, (_, i) => mean(simulate({
      family: i % 2 ? 'binary' : 'cyclic', seed: start + i, mode: Math.floor(i / 2) % 4 ? sourceModes[i % 5] : 'source-switch',
      method: 'meta-tuned', horizon: 32, prior, config,
    }).map(row => row.reward)));
    return {config, reward: mean(rewards)};
  }).sort((a, b) => b.reward - a.reward);
}

export function tuneHazard(start) {
  return [0, .025, .075, .16, .32].map(hazard => {
    const rewards = Array.from({length: 160}, (_, i) => mean(simulate({
      family: i % 2 ? 'binary' : 'cyclic', seed: start + i,
      mode: Math.floor(i / 2) % 2 ? 'source-switch' : sourceModes[i % sourceModes.length],
      method: 'hazard', horizon: 32, config: {hazard},
    }).map(row => row.reward)));
    return {hazard, reward: mean(rewards)};
  }).sort((a, b) => b.reward - a.reward);
}
