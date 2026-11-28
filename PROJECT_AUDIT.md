# Bluff Lab project audit

Audit scope is the 87 tracked files and two commits through `b5edbac`. This checkout recovers a browser-first practice project, two simulator engines, frozen model weights, one complete training study and a small game-theoretic reference. The product supports solo practice and replay. The strongest research question exposed by the code is whether an observation-only Coup challenger can exploit bluff-heavy opponents without giving away wins against honest or adaptive opponents.

## Reproduction ledger

| Evidence | Result |
| --- | --- |
| Clean Node test suite | 98 passed, 2 skipped pending generated Coup records. After generation 100 passed, 0 skipped. The archived 112-test suite is unavailable. One retained test file differs from its archived hash. |
| Coup challenge data, fit and evaluation | All five regenerated JSON files matched the archived SHA-256 under Node 24.22.3, Python 3.12.14 and NumPy 2.3.5. The 800 collection games, 31,472 continuation branches and 6,400 evaluation matches completed. Recovered 1,477 training and 490 validation cases. Selected ridge alpha 0.01, validation MSE 0.17817 versus 0.25316 for predicting zero advantage. |
| Dice v2 checkpoint | Three balanced 2,000-match descendants of the same shipped original, seeds 100, 200 and 300. Their average matched all 12 shipped weights exactly. |
| Historical Dice results | Original Python training, unstable v1, nine-run style comparisons, 754-state style probe and final holdout lack source or records. The holdout seed is absent. The audit benchmark below is an independent check of the direction of the reported result. |
| Frozen neural and Coup belief artifacts | Inference and model metadata are present. Training code, component checkpoints, complete training seed manifests and historical tournament/calibration records are absent. Training lineage, comparative strength and behavior claims in the opponent catalogue remain unverified. |
| UI and practice | Replay, storage, analysis and practice module tests passed, including seeded replay reconstruction and hidden-view checks. The Chromium evidence cited by the replay and guided practice docs is absent, including the referenced `QA.md`. Browser flows and cross-browser QA were outside the executed test evidence. Human learning and skill are unmeasured. |

Run from the repo root with Node 24.22.3 and Python 3.12.14. The Coup runner uses a fresh output directory and leaves checkpoints in the checkout untouched.

```sh
python -m pip install -r training/challenge/requirements.txt
npm test
bash training/reproduce-challenge.sh /tmp/bluff-lab-coup-audit
node training/dice-baseline.mjs --retrain > /tmp/bluff-lab-dice-audit.json
```

## Baselines

### Heads-up Coup challenge replacement

Original and candidate share the base policy outside challenge windows. Each opponent has 100 deal seeds and four focal-seat/starter permutations per seed, for 400 matches per policy. Intervals are paired marginal 95% bootstrap intervals over deal seeds.

| Opponent | Original | Candidate | Change in points [95% interval] |
| --- | ---: | ---: | ---: |
| Balanced | 78.75% | 75.75% | −3.00 [−6.75, +0.50] |
| Aggressive | 71.50% | 75.75% | +4.25 [−0.75, +9.25] |
| Cautious | 88.00% | 83.50% | −4.50 [−7.75, −1.50] |
| Honest | 87.00% | 82.00% | −5.00 [−8.75, −1.75] |
| Bluffer | 58.25% | 72.25% | +14.00 [+8.25, +19.75] |
| Random | 58.00% | 66.00% | +8.00 [+3.75, +12.50] |
| Learned pressure | 12.75% | 51.50% | +38.75 [+33.25, +44.50] |
| Learned careful | 89.00% | 83.50% | −5.50 [−9.25, −2.00] |

The candidate won more against four of eight opponents and less against the other four. On the honest opponent it challenged in 9.16% of visited windows and caught zero bluffs. The pressure result compares against a baseline that made zero challenges in that matchup. The paper-quality question is how much gain remains after adding competent challenge baselines and how much can be retained under distribution shift.

### Full-match Dice linear policies

New audit cohort, seeds 73,000,000–73,000,199, four configurations per seed, 800 matches per policy/opponent. Same simulator, pinned weights, 5,000 paired seed-cluster resamples. Opponents reuse the trainer's exact behavior. Opponent policy family uncertainty is outside these intervals.

| Opponent | Original wins | v2 wins | Change in points [95% interval] |
| --- | ---: | ---: | ---: |
| Analyst | 704/800 | 738/800 | +4.25 [+2.50, +6.25] |
| Pressure persona | 363/800 | 449/800 | +10.75 [+8.125, +13.625] |
| Skeptic | 784/800 | 796/800 | +1.50 [+0.50, +2.75] |
| Support bluffer | 669/800 | 700/800 | +3.875 [+1.75, +6.125] |

The strongest observed Dice result is improvement of v2 over its own warm start against scripted policies. Large win rates against threshold agents can arise from exploiting their fixed behavior. The support bluffer samples from up to four high-prior legal bids and still uses a fixed challenge threshold. This benchmark does not rank the nonlinear checkpoint, validate style claims or estimate exploitability.

### Exact small-game reference

In `training/dice-cfr.mjs`, one fair die per player, three faces, one round and payoff ±1, the average strategy's exact exploitability was 0.137–0.195 at 100 iterations, 0.017–0.079 at 1,000 and 0.0043–0.0212 at 10,000 across seeds 11, 22 and 33. These are empirical ranges. Tests compare the information-set best response against exhaustive pure-policy search at two faces.

## Architecture and mathematics

- `dist/engine.js` and `dist/coup.js` are deterministic rules engines with observation projections. The controllers own full state. `dist/replay.js` reconstructs matches from seed and actions, then masks frames; the sequence and seed together reconstruct private data. The tests cover terminal transitions, card conservation, information masking, replay and multi-seat play. Coup serializes reaction priority clockwise. A solver must use that timing, the heads-up coin handicap and the same deck replacement rules. Older replays depend on current rule/RNG semantics, with no explicit engine version in the trace.
- The Dice probability reference is the binomial upper tail conditional on known support and the number of independently fair unseen dice. It is appropriate for practice scenarios whose bids are generated independently of the unseen roll. During strategic play, the observed bid conveys information about the bidder's hand. The decision worker samples hidden dice from the unconditioned prior, then rolls out threshold policies to the end of the round. Wilson and paired Hoeffding intervals quantify simulation error under that scenario model. Accurate simulation of that model leaves the strategic posterior and match-level objective unresolved.
- The Dice workshop fits a 12-feature linear action value to exploratory terminal match outcomes in 100-match batches. Its ridge penalty pulls toward initial weights and it averages fitted and current weights. It assigns one return to every focal decision, with trajectory-length weighting and no off-policy correction. It has repeatability and legal-action tests. It has no consistency or equilibrium guarantee. Seed checks guard only recorded lineage and validation ranges. The shipped v2 lineage blocks its three descendants’ training ranges, but the ensemble drops their validation metadata. Direct evaluation accepted the three descendant validation starts 1,600,000,100, 1,600,000,200 and 1,600,000,300. The archived holdout seed is missing, so its overlap cannot be independently checked. The audit cohort starts at 73,000,000 and its published comparison is fixed.
- The residual agents use compact tanh scores over action features and a linear or heuristic prior, followed by greedy action selection in browser play. The Coup guard replaces candidate actions based on the public log and can collapse the action set to one move. Wins reflect the composite policy. A guarded anchor and the same head without the residual are necessary to isolate what learning contributes. Weight metadata alone cannot verify historical independent runs, selection-free aggregation or strength claims.
- Coup's card prior is the probability of at least one matching role in an exchangeable hidden hand sampled without replacement from the unseen multiset. Public claims, challenges, private exchange information from previous decisions and strategic card selection can change the posterior. The shipped logistic truth model is separate from the challenge head and is available as a comparator. A 0.5 truth threshold assumes symmetric challenge costs, which fails when influence, action impact or an assassination block changes the stakes.
- The Coup candidate estimates a one-step improvement under frozen continuation, averaging eight paired binary-win differences for each simulator state. Ridge uses training-only RMS scaling and validation MSE, followed by a zero decision threshold. Products of the 16 non-bias inputs yield 153 total coefficients, with redundant binary squares. Labels use true hidden information offline. The inference path starts from an observation and no feature directly reads opponent cards, policy identity or simulator seed. The recorded truth and per-branch outcomes in generated records are labels, and should stay outside any future feature pipeline.
- The mini Dice CFR stores regret and average strategy mass indexed by private die and full increasing bid history. The best response integrates opponent hand reach at an information set before selecting a common action. NashConv is the sum of both players' deviations, equal here to the sum of best-response payoffs because self-play utilities sum to zero. Half of NashConv is reported as exploitability. Enumeration scales exponentially with the number of possible bids. A uniform-hand determinization that maximizes separately per hidden deal would give an invalid best response.

## Threats to validity and engineering debt

| Priority | Finding | Effect |
| --- | --- | --- |
| High | Weak Coup challenge comparators. The original almost never calls and zero advantage is the only reported MSE comparator. | Add a prior-only expected-value rule, the existing logistic model, a regularized constant/action-stratum model and a validation-tuned rate-matched rule while freezing non-challenge play. Precision alone can be misleading with asymmetric stakes. |
| High | Coup fits a mixture of six fixed policies with a uniform exploration policy at challenge windows. Validation varies deals only. Both held-out learned styles share a documented warm start. | Current results demonstrate a narrow shift across fixed opponents. Train and test with disjoint opponent families, replicated training seeds and intentionally adaptive challengers. |
| High | Eight paired branches reuse one dealt world and its current engine RNG state. For identical deterministic continuations, extra calls replicate the same branch outcome. The learned head later intervenes recursively. | Variance across hidden worlds and the value of recursively changing actions are missed by the single-state target. Compare one intervention, recursive deployment and independent on-policy refits. Log branch diversity and quantify label variance. |
| High | Outcome intervals share deal seeds and describe fixed opponents. Same-seed trajectories can diverge and consume RNG differently. All historical results come from one fitting and selection run per reported Coup candidate. | Use deal clusters and training replicates, plus an explicit matched opponent-family objective. Never count repeated seats, branches or windows as independent evidence. Treat the archived test cohort as development data from here onward. |
| High | The code drops invalid continuation targets from fitting and the evaluation script temporarily writes incomplete tables. The statistics stage assumes 400 ordered records per row and trusts reported wins. | Observe unresolved games by policy and fail on partial grids or matching errors. Current reproduction verified zero unresolved and exact archived counts. Future studies should recompute summaries from unique record keys and pin seed manifests. |
| Medium | Full-state cloning and complete history copies occur at each Coup transition or observation, with repeated policy feature scans. Runtime modules, UI assets and model weights share `dist/`; no CI or independent browser test harness is retained. | Profile before changing hot paths. Preserve transition/observation behavior using trace-based differential tests. Document model provenance and check runtime entry points in CI. |
| Medium | The old training report points to missing files, the archived test count exceeds the checkout, and `COUP.md` ends by claiming Coup training is absent. | Scope current evidence to the ledger. Recover artifacts from the original study if available or rerun predeclared replacements. |
| Medium | Both practice screens offer descriptive feedback, with hand-written Coup scenarios and synthetic Dice calibration. The replay decision analysis is limited to live Dice decisions and uses a fixed model and sample seed. | Treat these as practice tools. A human learning claim needs an independent transfer task, random assignment and delayed retention. Keep solver research separate from UI polish. |

No direct hidden-state leakage was found on the audited inference paths. Split checks in the recovered Coup tests establish disjoint numeric ranges, not independent algorithm families or untuned historical model selection. Forecasts conditioned on game seeds, true deals, or retrospectively revealed outcomes would invalidate the research evaluation. See [ROADMAP.md](ROADMAP.md) for the proposed acceptance gates.
