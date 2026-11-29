# Learned adaptation under joint rule and opponent shift

Across 24 CPU fits and 49.77 million sampled training decisions, learned policies acquired useful test-time adaptation on fresh source games. The same policies transferred some of that ability across either shift in isolation. On the joint holdout, every broad adaptive neural policy scored below the static learned policy and uniform Bayes. The PR #3 hazard filter achieved the highest mean held-out reward and lowest regret. These results concern generated signaling games with supplied public rules and a shared action interface.

## Returns across held-out families

Reward is per decision. Regret is cumulative over 48 rounds. Worst cell is the minimum mean reward among the 12 stationary, switch, and burst cells formed from three held-out rule families. The reactive cells are reported separately. The main development and holdout panels ran 19.69 million evaluation decisions, including context controls and seed replicas. An independent crossed diagnostic added 7.74 million decisions.

| Policy | Source reward | Joint holdout reward | Joint holdout regret | Worst cell |
| --- | ---: | ---: | ---: | ---: |
| Public rules only | .2093 | .2400 | 2.651 | −.0173 |
| Static learned | .2094 | .2398 | 2.657 | −.0176 |
| Frozen empirical-Bayes mixture | .1812 | .2315 | 3.043 | .0091 |
| Stationary Bayes | .2539 | .2420 | 2.568 | .0171 |
| Stationary Bayes, learned prior | .2367 | .2290 | 3.181 | .0185 |
| Source-tuned discount | .2534 | .2375 | 2.779 | .0185 |
| Hazard filter | **.2710** | **.2491** | **2.190** | .0099 |
| Hazard, reveal-only | .2627 | .2436 | 2.474 | −.0132 |
| Game-specific reveal table | .1399 | .0879 | 9.994 | −.1673 |
| History MLP | .2560 | .2222 | 3.522 | −.0224 |
| GRU | .2524 | .2075 | 4.218 | −.0380 |
| Auxiliary belief GRU | .2333 | .2260 | 3.314 | −.0039 |
| Attention | .2535 | .2220 | 3.521 | −.0120 |
| Belief policy | .2402 | .2377 | 2.773 | −.0060 |
| Binary-only GRU | | .2299 | 3.138 | .0072 |

The history MLP, GRU, and attention reached source performance within .003 of stationary Bayes. At the same source evaluation budget, their context-reset controls scored .176, .163, and .202. The hazard filter beat stationary Bayes on the joint holdout by .0071 per round (paired 95% interval [.0058, .0084]). The belief policy was the strongest broad adaptive neural fit on the joint holdout. Its deficit to stationary Bayes was .0043 per round (paired 95% interval [.0027, .0060]). It improved held-out reward over the auxiliary belief GRU by .0117, with nearly equal Brier excess (.0427 versus .0426). The change to the action rule helped decision quality despite similar aggregate probability error. Both estimates had more error than stationary Bayes (.0368) and hazard (.0303).

The binary-only GRU beat the broad GRU by .0224 per round on the joint holdout. The incidence-only GRU, trained on the incidence rule topology with source opponent mechanisms, achieved .2528 in that family's exogenous cells. The broad GRU reached .2306, the static learned policy reached .2529, and hazard reached .2620. The single-family controls received the same task budget as each broad run. They concentrate that budget on one topology, which limits attribution of any differences to task diversity alone.

## Where transfer broke

The crossed diagnostic used fresh seeds and the same checkpoints. Numbers are reward differences to the static learned policy with paired intervals in the [factorial records](factorial.json).

| Shift | History MLP | GRU | Belief policy |
| --- | ---: | ---: | ---: |
| Fresh source tasks | +.0489 | +.0439 | +.0300 |
| Rule shift only | +.0129 | +.0033 | +.0210 |
| Opponent shift only | +.0065 | −.0061 | +.0025 |
| Joint shift | −.0159 | −.0307 | −.0011 |

The history MLP retained a gain under either isolated shift. The joint loss coincided with a sharp drop on nested rules. Removing action and feedback from the held-out context increased history MLP reward from .2222 to .2367 and attention from .2220 to .2372. Keeping full context still improved over memory reset for the history MLP, both GRUs, and the belief policy. Attention lost .0113 to its reset control (paired 95% interval [−.0133, −.0093]). The claims-only effect points to poor transfer in how those two models interpret revealed feedback, with input and behavior shifts from the intervention itself. Identifying the contribution of individual observations would require a finer intervention.

## Speed, opponent changes, and deception

For the belief policy, joint holdout regret per decision was .066 in round one, .074 in rounds two through eight, and .052 in rounds 33 through 48. The static policy's corresponding gaps were .054, .057, and .054. The belief policy caught up only late. Large raw reward increases over time occurred even for the static policy, because the opponent schedules changed the attainable reward. Same-window comparisons and exact regret account for that difference.

In the eight rounds after the actual unannounced switch, stationary Bayes incurred .194 regret per round, full hazard .077, reveal-only hazard .043, and the belief policy .061. Over the entire switch cell, full hazard earned .268 reward per round, ahead of reveal-only hazard (.266), static learned (.259), and the belief policy (.253). The stationary filter adapted slowly after a regime change, while the hazard mechanism traded some pre-switch performance for faster recovery. Against reactive opponents the frozen source mixture earned .199, compared with .166 for hazard and .135 for the belief policy. Action-dependent opponent responses contribute to those differences, so they do not estimate performance on the same encountered sequence.

The matched-history intervention tested whether agents would favor a call after decoy history when presented with the same probe as after selective history. The comparison conditions on cases in which the oracle passes for selective and calls for decoy. Each model sees exactly the same probe tasks and observation/action histories as its comparators. Across 1,531 unique oracle-flip probes, the GRU moved its action score in the oracle direction 97.2% of the time and made both correct decisions in 55.4% of probes, versus 97.4% and 50.8% for stationary Bayes. The belief policy ordered its action scores correctly 97.0% of the time and flipped across the actual decision threshold in 29.1% of cases. The fixed actions test interpretation of strategic evidence. Deliberate information gathering and planning require separate experiments.

## Reproducibility and scope

The checkpoint archive contains all 24 final fits and learning curves. Main panels include per-session statistics and per-round averages. The [methods and commands](../README.md) specify exact inputs, replay the evaluation from saved weights, and fit all checkpoints from scratch. The Dice regression fix rejects inherited validation overlaps anywhere in the warm-start training sequence.

The holdout varies rules and opponent mechanisms within a fixed interface. It supplies a structured observation encoding from seven known likelihood templates. Learning a strategy from a raw game description, transferring to unseen action sets, and improving full Coup or Liar's Dice are open questions. The exact oracle is a one-step benchmark with opponent knowledge. The fixed synthetic cells and conditionally paired intervals support comparisons on this suite, with three independent fits per learned condition. The experiments provide no evidence that increasing parameter count would close the joint-shift gap.
