import {readFileSync} from 'node:fs';
import * as dice from '../../dist/engine.js';
import * as coup from '../../dist/coup.js';
import {trainedAction} from '../../dist/inference.mjs';
import {neuralCoupAction} from '../../dist/coup-policy.mjs';
import {cardPrior} from '../../dist/coup-belief.mjs';
import {cycleSafeAction} from '../../dist/coup-robust.mjs';
import {advantage, challengeWindow} from '../challenge/policy.mjs';
import {base, opposing} from '../challenge/common.mjs';
import {mix} from './portfolio.mjs';

const load = path => JSON.parse(readFileSync(path));
const quadratic = load('training/challenge/model.json');
const originalDice = load('dist/policy.json');
const trainedDice = load('dist/policy-v2.json');
const coupRoles = {tax: 'duke', steal: 'captain', exchange: 'ambassador', assassinate: 'assassin'};

function coupTruthful(o, random, threshold = .38) {
  if (challengeWindow(o)) {
    return o.legalActions.find(a => a.type === (cardPrior(o) <= threshold ? 'challenge' : 'pass'));
  }
  const me = o.players[o.player];
  const hand = me.cards.filter((_, i) => !me.cardRevealed[i]);
  const legalActions = o.legalActions.filter(a => !(a.role ?? coupRoles[a.type])
    || hand.includes(a.role ?? coupRoles[a.type]));
  if (o.phase === 'block') return legalActions.find(a => a.type === 'block') ?? legalActions[0];
  return cycleSafeAction(o, coup.chooseAction({...o, legalActions}, 'balanced', random));
}

function coupPolicy(o, arm, random) {
  if (arm === 2) return coupTruthful(o, random);
  if (arm === 3) return opposing(o, 'pressure', random);
  if (!challengeWindow(o)) return neuralCoupAction(o, base);
  // Audited Phase 1 pooled action comparator: only assassination blocks
  // triggered calls on that panel. See the archived action-only fit below.
  const call = arm === 0
    ? actionScore(o.phase + '/' + o.pending.type) > 0
    : advantage(o, quadratic) > 0;
  return o.legalActions.find(a => a.type === (call ? 'challenge' : 'pass'));
}

const actionTable = load('training/adaptation/phase1-action.json');
function actionScore(key) {
  const all = actionTable.all;
  const action = actionTable[key];
  return ((action?.delta ?? 0) + 16 * all.delta / (all.n + 8)) / ((action?.n ?? 0) + 16);
}

function coupOpponent(o, mode, random) {
  if (mode === 'reserve') {
    if (o.phase === 'action') {
      return o.legalActions.find(a => a.type === 'coup') ?? o.legalActions.find(a => a.type === 'income');
    }
    return coupTruthful(o, random, .48);
  }
  if (mode === 'auditor') {
    if (challengeWindow(o)) {
      const bluff = o.log.some(e => e.type === 'challenge' && e.claimant !== o.player && !e.truth);
      return coupTruthful(o, random, bluff ? .75 : .42);
    }
    return coupTruthful(o, random);
  }
  if (challengeWindow(o)) {
    const chance = o.players[o.player].influence === 1 ? .08 : .32;
    const call = cardPrior(o) === 0 || random() < chance;
    return o.legalActions.find(a => a.type === (call ? 'challenge' : 'pass'));
  }
  if (o.phase === 'action') {
    const order = random() < .7 ? ['assassinate', 'tax', 'steal'] : ['steal', 'exchange', 'tax'];
    const selected = o.legalActions.find(a => a.type === 'coup')
      ?? order.map(type => o.legalActions.find(a => a.type === type)).find(Boolean);
    if (selected) return cycleSafeAction(o, selected);
  }
  return opposing(o, 'bluffer', random);
}

function dicePolicy(o, arm, random) {
  if (arm > 1) return dice.chooseAction(o, arm === 2 ? 'skeptical' : 'aggressive', random);
  const bid = trainedAction(o, arm === 0 ? trainedDice : originalDice);
  return bid ? {type: 'bid', ...bid} : {type: 'challenge'};
}

function diceOpponent(o, mode, random) {
  const moves = dice.legalActions(o);
  const threshold = mode === 'anchor' ? .77 : mode === 'overbid' ? .18 : .34 + .1 * o.counts[0];
  if (o.bid && (moves.length === 1 || dice.probability(o, o.bid) < threshold)) return {type: 'challenge'};
  const bids = moves.filter(a => a.type === 'bid');
  const scores = bids.map(a => dice.probability(o, a)
    + (mode === 'overbid' ? .72 : mode === 'escalating' ? .24 : -.1) * a.quantity / (o.counts[0] + o.counts[1])
    + .10 * random());
  return bids[scores.indexOf(Math.max(...scores))];
}

export const games = {
  coup: {
    arms: ['phase1-action', 'quadratic', 'truthful', 'learned-pressure'],
    families: ['reserve', 'auditor', 'feint', 'switch'],
    switchModes: ['feint', 'auditor'],
    play(seed, focal, starter, mode, arm) {
      const random = [dice.rng(mix(seed, 1)), dice.rng(mix(seed, 2))];
      let state = coup.createGame({seed, startingPlayer: starter});
      for (let steps = 0; state.phase !== 'finished'; steps++) {
        if (steps === 600) throw Error(JSON.stringify({game: 'coup', seed, focal, starter, mode, arm}));
        const p = state.activePlayer;
        const o = coup.observation(state, p);
        const action = p === focal ? coupPolicy(o, arm, random[p]) : coupOpponent(o, mode, random[p]);
        if (!action) throw Error(JSON.stringify({seed, focal, starter, mode, arm, p, phase: o.phase, legal: o.legalActions}));
        state = coup.step(state, p, action);
      }
      return +(state.winner === focal);
    },
  },
  dice: {
    arms: ['linear-v2', 'linear-original', 'skeptical', 'aggressive'],
    families: ['anchor', 'overbid', 'escalating', 'switch'],
    switchModes: ['anchor', 'overbid'],
    play(seed, focal, starter, mode, arm) {
      const random = [dice.rng(mix(seed, 1)), dice.rng(mix(seed, 2))];
      const rolls = dice.rng(seed);
      let state = dice.createGame(rolls, 5, starter);
      for (let steps = 0; state.phase !== 'finished'; steps++) {
        if (steps === 1200) throw Error(JSON.stringify({game: 'dice', seed, focal, starter, mode, arm}));
        if (state.phase === 'reveal') {
          state = dice.nextRound(state, rolls);
          continue;
        }
        const p = state.turn;
        const o = dice.observe(state, p);
        state = dice.applyAction(state, p, p === focal ? dicePolicy(o, arm, random[p]) : diceOpponent(o, mode, random[p]));
      }
      return +(state.winner === focal);
    },
  },
};
