# local training and stronger frozen policy

## what runs

The browser training room genuinely simulates complete matches and fits new weights in a Web Worker. There is no API key, uploaded gameplay, fake progress or paid compute. `dist/trainer.mjs` is shared by the browser and Node tests/studies. A player can train, cancel, evaluate, inspect outcomes and export/import a model. Training is local and temporary unless the UI saves the completed model. The original built-in artifact is never overwritten by local training.

Training uses the existing 12 observation-only features. It collects exploratory matches against five opponent types, fits action-value estimates to final outcomes, and makes damped updates. A ridge penalty anchors parameters to the starting policy, rather than shrinking all weights toward zero. This is approximate Monte Carlo policy iteration with linear function approximation, not a neural network or solved strategy.

A small automatic validation screen compares the candidate against its starting policy on 80 matches/opponent against three fixed personas. This is a regression warning, not statistically significant evidence of improvement. Validation is separate from the explicit evaluation; known training and validation seeds are rejected by evaluation. Keep evaluation separate from model selection. Repeatedly choosing settings based on one test suite turns that suite into development data.

## failed approach retained

The first browser trainer used zero-centered ridge regression and larger action rewards. Several style objectives collapsed into implausible losing bids. These results are retained in `platform-study-unstable-v1.json`, with the original implementation snapshot in `trainer-unstable-v1.mjs.txt`. It was not shipped as a strong agent. We then anchored to the pretrained weights and reduced shaping strength. The seed-1700000000 suite was used during that correction, so it is **development evidence**, not final untouched test evidence.

## stronger frozen agent

`dist/policy-v2.json` averages the weights of all three balanced-objective models trained with seeds 100, 200 and 300, 2,000 additional matches each. Each starts from the same original 6,000-match checkpoint. There is no best-seed selection. This totals 6,000 additional simulated matches, not three independently pretrained agents.

After freezing that ensemble, a fresh final evaluation used 200 distinct deal seeds, each with all four focal-seat/starting-seat combinations, against each exact browser opponent. Results:

| opponent | original trained policy | frozen v2 |
|---|---:|---:|
| analyst | 94.75% | 95.875% |
| aggressive pressure player | 50.75% | 58.5% |
| skeptic | 98.875% | 99.25% |
| stochastic support bluffer, not a training opponent | 88.75% | 90.5% |

The paired gain against the aggressive persona is +7.75 percentage points, with a seed-cluster bootstrap 95% interval of +5.5 to +10.125 points. Other gains are smaller and their intervals touch zero. Matches sharing a deal seed are treated as a correlated cluster, not independent samples. Full records and paired intervals are in `platform-final-holdout.json`.

These are synthetic fixed-policy results, not measured human strength, equilibrium exploitability or proof of helping people improve. Both generations can be exploited. The added support bluffer is only one held-out algorithm family.

## styles

Hand-coded browser personas are distinct from learned training objectives. The pressure objective mildly rewards larger low-prior raises; the skeptical objective mildly rewards challenges. Three training seeds per objective were evaluated. Style effects are modest: on the same 754 public decision states, pressure models made low-prior bids more frequently than their balanced counterparts in all three seeds; skeptical models challenged more often in two of three. This does not justify claiming completely reliable learned personalities. The common-observation probe avoids confusing different visited game states with style differences; it does not measure skill.

## reproduce

From the project root, with Node and Python/NumPy:

```sh
node --test tests/trainer.test.js
node training/platform-study.mjs
node training/style-probe.mjs
node training/final-holdout.mjs
OPENBLAS_NUM_THREADS=1 python training/paired_intervals.py
```

The study includes all nine runs, not just successful seeds. Output files are overwritten. Training/evaluation parameters, seeds and model weights are recorded. JS seeded RNG deliberately differs from the original Python experiment, so do not equate their deal sequences.

## safety and practical limits

Policies receive their own hand and public counts/history, never opponent hands. Validation checks the import format, rules, 12 finite bounded weights and bounded metadata. Training yields inside a worker and supports cancellation; cancelled runs do not return a savable model. Long training runs consume the player's CPU/battery. There is no distributed service, online multiplayer, monetary play, server-side identity or claim of anti-cheat security. Stronger recurrent belief policies and game-theoretic evaluation remain future work.

The interactive evaluation does not print a zero-width interval when all observed seed clusters have the same outcome. For zero between-seed variance or fewer than ten seed clusters, it reports that an interval is unavailable rather than implying certainty. Interior intervals remain a normal approximation over seed-cluster means; the frozen policy comparison additionally uses paired seed-cluster bootstrap intervals.
