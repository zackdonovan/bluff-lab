# Strategic adaptation results

The experiments ran 173,056 complete Coup and Dice matches and 1,351,680 held-out generated-game decisions, using CPU-only simulation on Node 24.22.3. Each track exposes a different failure mode. Match-outcome adaptation spends many of its scarce trials on weak policies, while generated-game inference improves with evidence but can suffer when a source prior or change model transfers poorly.

## Full matches

Percentages are macro win rates across four opponent cells per game. Regret is measured in wins foregone over 12 matches against an independently selected mode-specific portfolio arm. Some static policies score high on particular cells and low on others.

| Policy | Coup win | Coup regret | Dice win | Dice regret |
| --- | ---: | ---: | ---: | ---: |
| Archived anchor | 61.12% | 1.786 | **79.06%** | **0.048** |
| Second archived policy | 59.37% | 1.997 | 74.66% | 0.576 |
| Truthful Coup / skeptical Dice | **72.76%** | **0.389** | 25.93% | 6.423 |
| Pressure Coup / aggressive Dice | 41.48% | 4.144 | 77.45% | 0.242 |
| UCB | 65.96% | 1.206 | 70.38% | 1.090 |
| Thompson sampling | 64.37% | 1.397 | 71.15% | 0.997 |
| Conservative portfolio | 64.44% | 1.389 | 77.59% | 0.225 |

In Coup, UCB gained 4.83 percentage points over the archived action-conditioned anchor (paired 95% CI [4.07, 5.60]). Omitting reserve reversed the macro result to −1.95 points. It improved by 25.20 points against reserve (paired marginal 95% CI [22.72, 27.56]) and lost 4.67 points against the auditor ([-5.66, -3.67]). Its first match was 61.65% by design and its matches 9–12 reached 67.85%, versus 60.07% for the anchor in the same window. The truthful whole-game policy scored 68.65% in that window and won 92.64% against reserve. It finished 6.81 macro points ahead of UCB (paired 95% CI [6.04, 7.59]). The reserve opponent rarely applies pressure and the truthful policy flourished, while the same policy lost 11.11 points against the auditor relative to the anchor. The aggregate depends on which opponents are represented and how they are weighted.

The conservative Coup selector's worst loss versus the anchor was 0.95 points. The same selector lost 1.47 macro points in Dice (paired 95% CI [−1.67, −1.26]) and 3.08 points against overbid ([-3.71, -2.50]). All adaptive selectors lost to Dice v2 in each cell. The Dice reference selected v2 for overbid, escalating and the second switch segment, and aggressive for anchor and the first switch segment. Little headroom over v2 remained at this budget. The weak skeptical arm won 0.95% against overbid, so undirected exploration had a high cost. The two properties that differ across the games are the strength of the starting anchor and the value spread within the portfolio. The study does not isolate their causal effects.

**Decision.** Keep the Dice v2 and existing Coup deployment. Treat the truthful policy as a stronger comparator for a new Coup evaluation. A short-horizon algorithm that selects complete strategies needs a stronger arm menu or more informative within-match observations before further outcome-only scaling.

## Generated games

Reward is per round. Regret is cumulative across 48 rounds, against an exact observable-information oracle for the encountered opponent policy. The selected source-tuned method discounts prior observations by 0.9 with no uncertainty penalty. The independent follow-up hazard was 0.075.

| Method | Initial reward | Initial regret | Follow-up reward | Follow-up regret |
| --- | ---: | ---: | ---: | ---: |
| Always pass | 0.000 | 26.335 | 0.000 | 28.186 |
| Public rules only | 0.305 | 4.125 | 0.513 | 3.531 |
| Reveal-only contextual table | 0.205 | 10.707 | 0.375 | 10.184 |
| Frozen source mixture | 0.301 | 5.515 | 0.465 | 5.847 |
| Stationary Bayes, uniform prior | 0.343 | **2.965** | 0.535 | 2.382 |
| Stationary Bayes, source prior | 0.333 | 3.811 | 0.518 | 3.174 |
| Source-tuned discount | **0.349** | 3.218 | 0.519 | 3.083 |
| Hazard filter | | | 0.534 | 2.436 |
| Hazard, reveal-only history | | | **0.537** | **2.313** |

Stationary uniform Bayes gained 0.042 reward per round over the frozen source mixture in the initial panel [0.039, 0.046] and 0.070 in the follow-up [0.066, 0.074]. Neither gain changed sign when omitting any one cell. Initial-window reward was 0.199 in round one, 0.258 in rounds 2–8, and 0.428 in rounds 33–48. The frozen mixture moved from 0.194 to 0.234 and 0.366 over the same windows. The shift schedule changes intrinsic difficulty, so the widening paired gap is more informative than either curve alone.

The source-fitted prior concentrated about 45% mass on the most truthful template. It transferred worse than uniform Bayes in both panels. Discounting improved over uniform Bayes on initial switching and reactive cells, while losing reward on their stationary counterparts. The restricted switch cell gained 0.043 per round [0.034, 0.051] relative to stationary Bayes. Across the initial panel, uniform Bayes still had lower exact regret. The reactive policy changes its behavior with the focal call rate, so reward and regret there can give different rankings.

The explicit hazard improved parity burst by 0.026 [0.017, 0.034] per round versus stationary Bayes, while losing 0.026 [-0.033, -0.020] on stationary parity contrarian. Its macro difference against stationary Bayes was −0.0005 [−0.0027, 0.0017]. Excluding past passive claims improved macro reward by 0.0028 [0.0012, 0.0045] in the follow-up, especially parity burst, at the cost of lower worst-cell reward (0.016 versus 0.033). In a correctly specified model passive observations carry information. Here all follow-up strategies have a skew term absent from the template grid, so increasing evidence can also increase confidence in the wrong approximation. These results motivate testing richer likelihoods and calibration before increasing model size. They do not establish that censoring is generally beneficial.

## Evidence and limits

- The generated families share a signaling-game interface and supplied public rules. The held-out predicates test rule-family transfer under that interface. Across the full games, only the strategy selector transfers unchanged. Discovery of a complete strategy in a game with an unfamiliar action structure, neural meta-RL, and full-game Bayesian hidden-state tracking remain open.
- Finite synthetic opponent cells describe the policies tested. Intervals condition on the checkpoints and generators. The [macro contrasts](contrasts.json) bootstrap whole paired sessions within each fixed cell, then weight cells equally. They also report the range from omitting any single cell. A worst observed cell is empirical robustness, without an equilibrium or exploitability guarantee. The suite has no source for the missing historical Dice or neural training records identified in the audit.
- The Dice regression screen now allocates a new deal block when a warm start's preferred block overlaps inherited validation or any recorded training deals. Public evaluation still excludes recorded training and validation deals on either side, and now handles unsigned seed wrap for historical training records. Existing Phase 1 and audit records remain in place.
- The archive's deterministic repeated continuations are still repeated labels on the same deal. This study's portfolio evaluation uses separate deal-sequence clusters, and generated regret uses exact expectation instead of counting repeated continuations as independent trials.

## Verification

- All three new datasets regenerated byte-for-byte. The paired macro contrast file also regenerated byte-for-byte. Six adaptation tests passed.
- The Phase 1 archive passed all 45 checksum checks. Its verifier replayed 207,408 records including repeated validation rows, checked 5,320,788 transitions and ran 10,000 hidden-card swaps.
- The isolated challenge-study rebuild matched all three raw-file checksums, the quadratic checkpoint and the statistics artifact. All 103 repository tests passed with regenerated artifacts.
- The Dice audit retraining command rebuilt all twelve shipped v2 weights with zero maximum absolute difference across the original three seeds.
