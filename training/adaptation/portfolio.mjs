import {rng} from '../../dist/engine.js';

export const mean = xs => xs.reduce((sum, value) => sum + value, 0) / xs.length;

export function mix(seed, stream) {
  let value = Math.imul(seed ^ stream, 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
  return (value ^ (value >>> 16)) >>> 0;
}

export function sample(weights, random) {
  let remaining = random() * weights.reduce((total, weight) => total + weight, 0);
  return weights.findIndex(weight => (remaining -= weight) < 0);
}

// Context consists of past arm/outcome pairs only. Frozen parameters determine
// the prior, recency and fallback. One observation is added per played match.
export function portfolio(kind, arms, seed) {
  const history = [];
  const random = rng(seed);
  return {
    select() {
      if (!history.length) return 0;
      const mass = kind === 'robust' ? 12 : 2;
      const wins = Array(arms).fill(0);
      const counts = Array(arms).fill(0);
      for (const [index, [arm, win]] of history.entries()) {
        const weight = kind === 'robust' ? .92 ** (history.length - index - 1) : 1;
        wins[arm] += weight * win;
        counts[arm] += weight;
      }
      if (kind === 'ucb') {
        const scores = wins.map((win, arm) => (win + .5 * mass) / (counts[arm] + mass)
          + .5 * Math.sqrt(Math.log(2 + history.length) / (1 + counts[arm])));
        return scores.indexOf(Math.max(...scores));
      }
      // Bernoulli Thompson sampling with integer Beta parameters in the
      // undiscounted control. The robust variant uses posterior expected
      // advantage with an exploration budget, rather than discounted draws.
      if (kind === 'bayes') {
        const draws = wins.map((win, arm) => {
          const uniforms = Array.from({length: counts[arm] + 1}, random).sort((a, b) => a - b);
          return uniforms[win];
        });
        return draws.indexOf(Math.max(...draws));
      }
      if (random() < .10) return Math.floor(random() * arms);
      const scores = wins.map((win, arm) => (win + .5 * mass) / (counts[arm] + mass));
      const best = scores.indexOf(Math.max(...scores));
      return scores[best] - scores[0] >= .06 ? best : 0;
    },
    update(arm, win) {
      history.push([arm, win]);
    },
  };
}
