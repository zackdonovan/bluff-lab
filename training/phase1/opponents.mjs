import {chooseAction} from '../../dist/coup.js';
import {cardPrior} from '../../dist/coup-belief.mjs';
import {initialLogit} from '../../dist/coup-policy.mjs';
import {cycleSafeAction} from '../../dist/coup-robust.mjs';
import {rng} from '../../dist/engine.js';
import {opposing} from '../challenge/common.mjs';

const roles = {tax: 'duke', steal: 'captain', exchange: 'ambassador', assassinate: 'assassin'};
export const families = {
  fit: ['balanced', 'aggressive', 'cautious', 'honest', 'bluffer', 'random'],
  validation: ['pressure', 'careful', 'retaliator'],
  final: ['honest-bank', 'raider', 'contract', 'skeptic', 'switch', 'imitation'],
};

// Independently fitted stochastic opponent. Synthetic teacher labels are draws
// from role/action-specific Bernoulli distributions on a balanced context grid.
export function fitImitator(seed) {
  const random = rng(seed);
  return Array.from({length: 2}, (_, held) => Object.fromEntries(
    [...Object.keys(roles), 'block'].map((move, index) => {
      const teacher = (held ? [.84, .91, .65, .97, .9] : [.47, .55, .29, .63, .36])[index];
      let accepts = 1;
      for (let i = 0; i < 256; i++) accepts += +(random() < teacher);
      return [move, Math.log(accepts / (258 - accepts))];
    }),
  ));
}

export function playOpponent(o, kind, random, imitation) {
  if (families.fit.includes(kind) || ['pressure', 'careful'].includes(kind)) return opposing(o, kind, random);
  const moves = o.legalActions;
  const me = o.players[o.player];
  const hand = me.cards.filter((_, i) => !me.cardRevealed[i]);
  const truth = a => hand.includes(a.role ?? roles[a.type]);
  const pick = type => moves.find(a => a.type === type);
  const recentCaught = o.log.some(e => e.type === 'challenge' && e.claimant !== o.player && !e.truth);
  // The switch uses a fixed turn-indexed schedule, independent of seat or identity.
  const mode = kind === 'switch' ? (Math.floor((o.turnNumber - 1) / 4) % 2 ? 'contract' : 'honest-bank') : kind;
  if (o.phase === 'challenge' || o.phase === 'block-challenge') {
    const p = cardPrior(o);
    const threshold = {
      'honest-bank': 0, raider: .26, contract: .12, skeptic: .43,
      retaliator: recentCaught ? .55 : .16, imitation: .23,
    }[mode];
    return pick(p === 0 || (p < threshold && (mode !== 'imitation' || random() < .65)) ? 'challenge' : 'pass');
  }
  if (o.phase === 'block') {
    if (mode === 'imitation') {
      const weighted = moves.map(a => a.type === 'pass' ? 1 : Math.exp(imitation[+truth(a)].block));
      return sample(moves, weighted, random);
    }
    return moves.find(a => a.type === 'block' && truth(a))
      ?? ((mode === 'contract' && me.influence === 1) || (mode === 'raider' && random() < .65)
        ? pick('block') : pick('pass'));
  }
  if (o.phase !== 'action') return chooseAction(o, 'balanced', random);
  const order = {
    'honest-bank': ['coup', 'assassinate', 'tax', 'foreign-aid', 'income'],
    raider: ['coup', 'steal', 'assassinate', 'tax', 'income'],
    contract: ['assassinate', 'coup', 'tax', 'foreign-aid', 'income'],
    skeptic: ['coup', 'assassinate', 'steal', 'exchange', 'foreign-aid', 'income'],
    retaliator: ['coup', recentCaught ? 'assassinate' : 'exchange', 'steal', 'income'],
  }[mode];
  const action = mode === 'imitation'
    ? sample(moves, moves.map(a => Math.exp((roles[a.type] ? imitation[+truth(a)][a.type] : 0)
      + .35 * initialLogit(o, a))), random)
    : order.map(pick).find(a => a && (!['honest-bank', 'skeptic'].includes(mode) || !roles[a.type] || truth(a)));
  return cycleSafeAction(o, action);
}

function sample(actions, weights, random) {
  let mass = random() * weights.reduce((a, b) => a + b, 0);
  return actions.find((_, i) => (mass -= weights[i]) < 0) ?? actions.at(-1);
}
