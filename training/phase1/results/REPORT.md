# Observed results

Percentages are actual full-match outcomes. Differences and advantage over pass are in percentage points. Phase and action breakdowns, support counts and paired intervals are in the accompanying JSON.

## Full matches

Validation selected **quadratic** before final execution. The rate control targeted 12.82% overall calls by quadratic, chose Bernoulli probability 10.00% on possible claims, and achieved 10.63% overall on validation. The matched rate is an on-policy validation quantity, so it can drift across final families.

Policy | Validation win % | Final wins / matches | Final win % [95% CI] | Final Δ vs locked baseline [95% CI] | Final challenge %
--- | ---: | ---: | ---: | ---: | ---:
original | 65.04 | 9,343 / 12,000 | 77.86 [76.76, 78.88] | +4.69 [+3.64, +5.82] | 0.03
impossibility | 65.04 | 9,343 / 12,000 | 77.86 [76.76, 78.88] | +4.69 [+3.64, +5.82] | 0.03
prior-ev | 63.54 | 7,182 / 12,000 | 59.85 [58.46, 61.23] | -13.32 [-14.94, -11.67] | 68.26
bayes-ev | 70.42 | 9,233 / 12,000 | 76.94 [75.78, 78.08] | +3.77 [+2.75, +4.83] | 15.98
logistic | 61.38 | 9,386 / 12,000 | 78.22 [77.19, 79.19] | +5.05 [+3.91, +6.20] | 5.45
action | 70.75 | 9,541 / 12,000 | 79.51 [78.50, 80.46] | +6.34 [+5.20, +7.52] | 4.22
rate | 60.54 | 8,737 / 12,000 | 72.81 [71.78, 73.82] | -0.36 [-1.53, +0.83] | 10.00
quadratic | 72.33 | 8,780 / 12,000 | 73.17 [71.93, 74.38] | +0.00 [+0.00, +0.00] | 15.19

### Final win rates by family

Family | original | impossibility | prior-ev | bayes-ev | logistic | action | rate | quadratic
--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---:
honest-bank | 80.80 | 80.80 | 66.85 | 77.30 | 80.25 | 82.55 | 74.90 | 76.20
raider | 81.05 | 81.05 | 62.65 | 84.45 | 81.20 | 81.10 | 74.20 | 82.20
contract | 91.40 | 91.40 | 77.70 | 92.20 | 95.05 | 96.25 | 91.50 | 81.75
skeptic | 41.85 | 41.85 | 30.90 | 38.55 | 41.85 | 41.85 | 39.30 | 38.20
switch | 93.60 | 93.60 | 72.00 | 90.60 | 95.50 | 96.75 | 90.45 | 85.75
imitation | 78.45 | 78.45 | 49.00 | 78.55 | 75.45 | 78.55 | 66.50 | 74.90

### Final challenge rates by family

Family | original | impossibility | prior-ev | bayes-ev | logistic | action | rate | quadratic
--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---:
honest-bank | 0.00 | 0.00 | 100.00 | 11.84 | 3.43 | 6.08 | 9.70 | 11.78
raider | 0.05 | 0.05 | 34.79 | 9.86 | 2.34 | 4.57 | 9.86 | 8.36
contract | 0.04 | 0.04 | 100.00 | 20.00 | 6.51 | 3.61 | 9.95 | 13.67
skeptic | 0.00 | 0.00 | 35.99 | 11.42 | 2.50 | 0.00 | 11.60 | 15.39
switch | 0.01 | 0.01 | 100.00 | 26.99 | 9.38 | 5.07 | 10.06 | 26.72
imitation | 0.04 | 0.04 | 61.76 | 10.81 | 5.54 | 3.77 | 10.10 | 17.89

### Validation by family

Family | original | impossibility | prior-ev | bayes-ev | logistic | action | rate | quadratic
--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---:
pressure | 29.12 | 29.12 | 74.75 | 50.00 | 30.75 | 47.00 | 34.00 | 48.38
careful | 81.75 | 81.75 | 29.38 | 75.00 | 66.25 | 81.38 | 62.62 | 80.88
retaliator | 84.25 | 84.25 | 86.50 | 86.25 | 87.12 | 83.88 | 85.00 | 87.75

### Fit replicate sensitivity on validation

Fit deal start | Sampled claims | Original win % | Bayes EV win % | Action win %
--- | ---: | ---: | ---: | ---:
90000000 | 694 | 65.04 | 75.17 | 69.71
90010000 | 693 | 65.04 | 73.33 | 70.75
90020000 | 705 | 65.04 | 63.54 | 70.75
90030000 | 684 | 65.04 | 66.21 | 70.75
90040000 | 704 | 65.04 | 67.08 | 70.75

## Matched decision diagnostics

Truth forecast Brier / log loss on the same sampled windows. The JSON includes reliability bins with counts, summed forecasts and summed true labels. Divide each sum by its bin count to obtain the plotted coordinates.

Family | Cases | Prior | Bayes | Logistic | Constant-outcome branch pairs (states)
--- | ---: | ---: | ---: | ---: | ---:
honest-bank | 168 | 0.442 / 1.120 | 0.151 / 0.476 | 0.103 / 0.361 | 168
raider | 288 | 0.244 / 0.678 | 0.312 / 0.856 | 0.428 / 1.370 | 240
contract | 288 | 0.216 / 0.625 | 0.292 / 0.781 | 0.299 / 0.792 | 288
skeptic | 168 | 0.437 / 1.106 | 0.104 / 0.352 | 0.043 / 0.176 | 168
switch | 288 | 0.230 / 0.649 | 0.270 / 0.734 | 0.256 / 0.699 | 288
imitation | 288 | 0.337 / 0.888 | 0.203 / 0.594 | 0.209 / 0.627 | 94

Mean forced call/pass match values and decision advantage over always passing on these sampled windows. The JSON contains both branch means by phase/action and truth, plus cluster intervals and regret for each decision rule.

Family | Forced call % | Forced pass % | original | action | quadratic
--- | ---: | ---: | ---: | ---: | ---:
honest-bank | 47.02 | 54.17 | +0.00 [+0.00, +0.00] | +8.93 [+3.61, +15.24] | -5.36 [-10.59, -1.14]
raider | 54.51 | 82.29 | +0.00 [+0.00, +0.00] | -0.89 [-2.30, +0.26] | -0.30 [-2.97, +2.41]
contract | 83.68 | 90.62 | +0.00 [+0.00, +0.00] | +0.69 [+0.00, +1.74] | -4.17 [-6.94, -1.39]
skeptic | 7.74 | 38.69 | +0.00 [+0.00, +0.00] | +0.00 [+0.00, +0.00] | -5.36 [-9.63, -1.38]
switch | 81.60 | 92.36 | +0.00 [+0.00, +0.00] | +1.39 [+0.00, +3.12] | -4.86 [-7.99, -2.08]
imitation | 43.34 | 72.87 | +0.00 [+0.00, +0.00] | -0.50 [-1.24, -0.02] | -1.67 [-4.23, +0.65]

## Computational cost

Stage | Wall seconds | User + system CPU seconds | Focal calls timed | p95 focal decision ms
--- | ---: | ---: | ---: | ---:
develop | 212.5 | 215.1 | 1,004,514 | 0.1049
confirm | 236.1 | 239.0 | 1,376,171 | 0.0895

Reference runtime was v24.22.3 on linux/x64, AMD EPYC 9V74 80-Core Processor. Decision latency includes the observation-only value forecast and policy action selection, excludes observation construction, offline label computation and simulation steps, and pools policies. This is a Node measurement of the shared inference path.

Longest validation/final matches were 90/155 transitions. At cap 120, 0 validation and 303 final matches would be unresolved. All primary games resolved at cap 600.

Final matched diagnostics ran 47,616 continuation branches with 1,070,190 transitions. 194 of those branches exceeded 120 transitions.

## Failure mechanisms

- **Pressure exploits passivity.** On validation, original passed all 5,055 challenge opportunities against pressure. Every original loss in this matchup ended with a coup. Quadratic caught 301 bluffs in 435 calls, including 158 of 206 steal-block claims and 87 of 151 challenged tax claims. On matched validation windows, forced challenge won 47.50% versus 32.50% for forced pass. The prior-only EV rule won 74.75% against pressure, then fell to 29.38% against careful. The unconditioned card prior substantially overestimated how often it was safe to challenge the claims that careful chose to make.
- **Careful punishes false positives.** About 99.7% of careful's original-trajectory claims were true, and it proved all 176 quadratic calls. Quadratic's matched decision advantage over pass was −2.03 points [−4.73, 0.00]. The archived honest matchup showed the same mechanism, with all 143 quadratic challenges failing. The original's restraint is valuable under this shift.
- **Retaliator also attacks focal claims.** Every one of original's 126 validation losses to retaliator ended in a caught bluff. Retaliator caught 298 focal bluffs across the 800 matches, 252 of them Duke claims. Quadratic caught 582 opponent bluffs in 610 calls, yet converted that selective calling into only 28 extra wins. The response changed trajectories, but the frozen focal action and block policies exposed bluffing opportunities to the opponent. This diagnoses a limit of changing the challenge decision alone.

These are on-policy counts unless marked as matched. A policy changes the distribution and number of windows it visits. Compare policies' decision quality on the matched sample and use the full-match panel for strategic performance.

- **Action value can favor contesting a truthful block.** Every action-conditioned call in the final panel was against an assassination block. Against honest-bank, all 330 such calls in policy play were proved. Across the 36 corresponding matched probe states, all blocks were true, and forced call won 30 of 36 versus 15 of 36 for pass. A proved challenge costs influence and forces a Contessa replacement, which can open another assassination path. These results measure the total effect of the challenge under the fixed continuation. They do not isolate the contribution of replacement from other downstream changes.
- **Skeptic exploits focal bluffs.** Every one of original's 1,163 losses to skeptic ended in a caught bluff. Skeptic caught 2,739 focal bluffs, 2,144 of them Duke claims. Every opponent claim faced by original in this matchup was true, and quadratic lost all 234 of its calls. The action-conditioned rule and original had identical wins and both made zero calls. A stronger challenger alone cannot address repeated focal bluff exposure.
- **Choice of action matters beyond call volume.** Bayes EV and quadratic called at similar aggregate rates on final, 15.98% and 15.19%, yet Bayes EV won 3.77 points more. The rate control's 10.63% validation rate missed the 12.82% target by 2.20 points because of the preregistered grid. Its final 10.00% call rate and 72.81% wins offer only an approximate rate control. Original and impossibility made identical choices in all challenge windows they visited. That is an empirical equivalence on these panels.

## Comparator decision

**Action-conditioned is the strongest observed static baseline on the final panel.** It won 79.51%, a paired gain of 6.34 points [5.20, 7.52] versus the pre-confirmation quadratic reference and 1.65 [1.08, 2.22] versus original in a secondary paired analysis. Its family point result exceeded quadratic in five of six families. Raider was the exception at −1.10 points [−3.10, +0.85], with a simultaneous one-sided lower bound of −3.55. All five independent action-only fits reached at least 69.71% on validation, while full-match validation favored quadratic and Bayes EV varied from 63.54% to 75.17%.

Quadratic remains the comparison reference locked for this study in commit `eb15ce3`. Action-conditioned is the candidate static comparator for the next study. Using the same families or deals to confirm a comparison after using these results to choose the comparator would introduce selection leakage. This panel establishes performance for the specified synthetic generators. Honest-bank, contract and switch share modes, the learned opponent uses a synthetic imitation teacher, and the intervals treat the fixed consecutive deal seeds as exchangeable clusters. The marginal intervals in the leaderboard do not account for retrospective winner selection.

## Reproduction checks

The audited Coup reproduction runner matched the three archived raw-file SHA-256 values and structurally matched both the quadratic checkpoint and the statistics artifact. The generated-artifact suite passed 102 tests. The clean checkout suite passed 100 tests with its two artifact-dependent skips. The five development fit bands generated 3,600 games, 3,480 sampled windows and 55,680 continuation branches with 838,004 transitions.

The verifier replayed 109,680 development records, including repeated validation rows, and 97,728 final records, including the matched source games. It checked 5,320,788 legal transitions, ran 10,000 hidden-card observation swaps in each scope, and reproduced the validation and final summaries from the raw files.
