# coup engine

`dist/coup.js` implements base Coup for 2–6 players. The website controller owns full state; UI rendering and baseline decisions use per-player observations. This is a local practice game, not a secure multiplayer server: a person using browser developer tools can inspect the controller's state.

## rules

Three copies of each of duke, assassin, captain, ambassador and contessa. Each player has two influence and two coins; in heads-up play the starting player has one coin. Ten or more coins forces a coup. Character claims can be bluffs. Challenges resolve before blocks; blocks can themselves be challenged. Anyone can challenge a claim or block, but only the target can block a steal or assassination. Any rival can block foreign aid.

A proved claim returns its card to the deck, shuffles, and draws a replacement before the challenger chooses an influence to lose. A caught bluff cancels its effect. An unsuccessful block challenge stops the original action; a successful block challenge lets it resolve. Assassination costs are paid upfront, even if blocked or challenged. An unsuccessful assassination challenge or caught contessa bluff can cost two influence. Exchanges preserve revealed cards and return all unselected cards to the shuffled deck.

The interface serializes reaction opportunities clockwise. This deterministic timing convention replaces simultaneous table talk; once an action challenge resolves, the engine moves to the block window rather than allowing repeated challenges to that same proved claim. No Reformation expansion, optional heads-up drafting variant, negotiation or card lending.

Rules checked against [Dized's Coup rules and FAQ](https://rules.dized.com/game/xzsTtI3VTV-2wvos3otxIg/faq), including its [regular setup](https://rules.dized.com/game/xzsTtI3VTV-2wvos3otxIg/AM39r8IyTcmrHEMIQLGypQ/regular-setup).

## api

- `createGame({players: ['you', 'agent'], seed: 42, startingPlayer: 0})` creates serializable private state.
- `observation(state, player)` exposes that player's hand, public losses, coins, history, pending claim, current phase, active player, winner and legal actions. The exchange pool is visible only to its owner. Deck order and RNG state are never exposed.
- `legalActions(state, player)` returns valid actions; returns an empty list for everyone except the current decision-maker.
- `step(state, player, action)` validates an action and returns a new state without mutating its input.
- `chooseAction(observation, persona, rng)` chooses a legal action using only the provided observation. `balanced`, `aggressive`, and `cautious` are explicitly hand-coded baselines, not trained models or equilibrium strategies.

The `turn` field identifies whose action is resolving; `activePlayer` identifies who must respond now. `players[].cards` has two slots, with null for hidden opponent cards. `cardRevealed` identifies lost slots, including one's own. `revealed` contains public role names. `winner` is null until termination, then a player index.

Phases: `action`, `challenge`, `block`, `block-challenge`, `lose-influence`, `exchange`, `finished`.

Actions: `{type:'income'|'foreign-aid'|'tax'|'exchange'}`, `{type:'steal'|'assassinate'|'coup', target}`, `{type:'pass'|'challenge'}`, `{type:'block', role}`, `{type:'lose', index}`, `{type:'keep', indices}`. Exchange indices refer to `exchangeCards`; keep exactly the remaining influence count.

## verification

`node --test tests/coup.test.js` covers deterministic deals, hidden information, rejection of illegal and out-of-turn actions, mandatory coups, coin accounting, challenges, block restrictions, proof replacement, double-loss assassination cases, exchanges, elimination and turn skipping. A seeded 300-game simulation spans 2–6 players with three baseline personas, checking conservation of all 15 role cards, nonnegative integer coins, legal decision availability, and exactly one survivor at termination.

This checks mechanics, not competitive playing strength. The Coup baselines have not been benchmarked against humans or optimized by self-play. Training work elsewhere in the project is for Liar's Dice, not Coup.
