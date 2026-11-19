# selective challenge learning

This is a research candidate, not the deployed Coup opponent or a default replacement. It learns when to challenge while keeping the existing neural ensemble's other decisions unchanged. No inference-time aggression slider or hand-set challenge probability is used.

## what changed

The old ensemble almost never challenged. A new 153-coefficient ridge regression head predicts the difference in full-match win probability between challenging and passing. At a challenge window it takes the action with positive predicted advantage; elsewhere the original ensemble remains unchanged.

Inputs are the observer's private hand-derived card prior, public claim/action/phase, coins, influence, turn, public claim and challenge history, and quadratic interactions. The card-count prior is not a posterior conditioned on an opponent strategically choosing to claim. Opponent names, true hidden cards, simulator seed and opponent policy identity are not features.

This is supervised policy improvement from simulator rollout targets, not end-to-end reinforcement learning, a calibrated claim-truth estimator, or an equilibrium strategy. The base ensemble itself was trained previously. Neither trained behavior nor deployment claims extend beyond heads-up Coup.

## training and selection

The fixed plan is in plan.json. Six scripted opponent types generate 600 training games and 200 validation games. The focal player explores challenge/pass uniformly during data collection and uses the frozen original elsewhere. At most four challenge states are uniformly selected per game, including block and assassination windows.

Each selected simulator state is branched into challenge and pass. Eight paired continuations use the same initial state and corresponding random seeds, with the original ensemble continuing for the focal player and the source opponent continuing on the other side. The target is mean(win after challenge minus win after pass). Branch policies can consume randomness differently after divergence; common random numbers reduce some variance but do not force equivalent future events.

Training yielded 1,477 states; validation 490. All 800 source games and all 31,472 continuation branches completed within the 600-transition bound. Hidden simulator state supplies offline targets only, never inference input. Exported data contains features, synthetic truth labels and outcomes, not complete hidden simulator states or any human data.

Five predeclared regularizers were compared using validation MSE only. Alpha 0.01 won (MSE 0.17817 versus 0.25316 for zero predicted advantage). The coefficients use training-only feature scaling. There was one training/selection run, not replicated training seeds. Test outcomes did not choose the model or threshold.

## held-out matches

100 entirely fresh deal seeds per opponent, all four focal-seat/starting-player combinations, 400 matches for each of original and candidate. The two learned style opponents were unseen during head training. All 6,400 test matches finished. The same seeds/configurations pair the two policies, but their trajectories diverge.

| opponent | original win % | candidate win % | paired change, points (95% interval) | candidate challenge % | challenge precision % |
|---|---:|---:|---:|---:|---:|
| balanced | 78.75 | 75.75 | -3.0 (-6.75, 0.50) | 14.19 | 40.00 |
| aggressive | 71.50 | 75.75 | +4.25 (-0.75, 9.25) | 21.90 | 60.18 |
| cautious | 88.00 | 83.50 | -4.5 (-7.75, -1.50) | 13.02 | 27.50 |
| honest | 87.00 | 82.00 | -5.0 (-8.75, -1.75) | 9.16 | 0.00 |
| bluffer | 58.25 | 72.25 | +14.0 (8.25, 19.75) | 23.23 | 70.62 |
| random | 58.00 | 66.00 | +8.0 (3.75, 12.50) | 39.62 | 77.82 |
| learned pressure | 12.75 | 51.50 | +38.75 (33.25, 44.50) | 21.79 | 66.42 |
| learned careful | 89.00 | 83.50 | -5.5 (-9.25, -2.00) | 9.74 | 5.70 |

Challenge precision is the fraction of selected challenges catching a false claim, not win rate or calibrated confidence. Challenge rate denominators are opportunities on each policy's own trajectory. To avoid confusing different state visitation with different decisions, test.json also records both policies' choices on every identical original-trajectory observation; statistics.json includes those matched counts and seed-cluster intervals for rates and precision.

Win intervals resample 100 deal-seed clusters, retaining all four seat/starter configurations together (5,000 bootstrap samples). These are marginal descriptive intervals, not multiplicity-adjusted tests or bounds against humans. Existing scripted opponents include the shared progress guard; they should not be compared numerically to historical tournaments with different guard settings.

## conclusion

The model now challenges selectively, substantially improving against bluff-heavy and random agents, including a held-out learned bluffer. It also challenges honest opponents unnecessarily and loses strength against honest/cautious/careful agents. The direct rollout target does not solve opponent identification or generalization. This supports an optional experimental opponent, not replacing the default or advertising broadly stronger play.

In addition, the head is trained against frozen-original continuation but is used recursively at later challenge windows during deployment. This approximation and the changed visited-state distribution can affect strength. A future iteration should separately evaluate iterative policy improvement and held-out opponent adaptation, without tuning on these test seeds.

## reproduce

From the repository root, with Node and Python plus NumPy installed:

    node training/challenge/data.mjs
    OPENBLAS_NUM_THREADS=1 python training/challenge/fit.py
    node training/challenge/evaluate.mjs
    OPENBLAS_NUM_THREADS=1 python training/challenge/statistics.py
    node --test tests/challenge-advantage.test.js
    npm test

The source ensemble and learned opponents are read from dist/coup-neural-policy.json, dist/coup-trained-pressure.json and dist/coup-trained-careful.json. Source hashes are recorded in completion.json. No server, credentials, hidden service or network access is needed.

Five focused tests and all 112 available tests passed in the recovered working copy. The earlier 107 tests came from the archived v4 source; this is not a claim that later unrecovered tests were run. The candidate has no browser UI integration and has not been published.
