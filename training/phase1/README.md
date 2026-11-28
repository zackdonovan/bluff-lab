# Phase 1 · Static Coup challengers

This head-to-head simulator study changes focal actions only in claim and block-claim challenge windows. The focal policy otherwise calls the shipped greedy residual inference with the same progression guard and checkpoint. The study is stacked on draft PR #1 at `19feafc0aad95e39f284c96210fdd7faf9b31dc0` and depends on its challenge head, audited seed plan and reproduction ledger. The archived Coup study remains a historical development result. All matches use the audited Coup rules.

[Observed results](results/REPORT.md) · [Frozen manifest](manifest.json) · [Raw files and machine-readable summaries](results/)

## Protocol

`manifest.json` freezes seed bands, caps, bootstrap settings, runtime, code and checkpoint hashes. Each deal is played in all four starter/seat configurations. Fit uses five disjoint 30-deal bands across the six archived scripts. Validation uses 200 deals with pressure, careful and retaliator. Pressure and careful share a warm start and remain in the same split. They are two equally weighted validation opponents within one historical residual lineage. Retaliator changes its challenge threshold once it catches a bluff. The validation ranking uses the unweighted mean of these three opponent win rates, with ties resolved by declared policy order. Use of this finite, deliberately heterogeneous mixture is a design choice.

The final panel has 500 deals per generator. Honest-bank saves for coups using truthful claims. Raider prioritizes stealing and often bluffs blocks. Contract spends on assassination and can bluff blocks with its last influence. Skeptic combines truthful play with an aggressive own-hand prior threshold. Switch alternates honest-bank and contract every four turns. Imitation samples from a stochastic logit model trained on independently generated binary labels for held/unheld roles and move type. Its synthetic teacher, fixed fit seed, smoothing and inference are specified in source. It shares no checkpoint or Coup training deals with the focal model. This is a small fitted opponent with a handcrafted teacher, so its results do not establish generalization to independently trained self-play agents. Some generators share primitives, including the progression guard. The switching generator intentionally reuses two final modes.

The archived models have incomplete lineage. The manifest records reported seed ranges, conservative exclusions for historical evaluation, inferred child ranges and missing provenance. Newly generated panels exclude those known or inferred seeds and all other Phase 1 splits. Unknown archived seeds cannot be checked. The study also repairs local Dice validation exclusions. The evaluator applies the exclusion to both learned participants, recovers the three shipped v2 descendant ranges from recorded training seeds, and retains explicit validation lineage when training new warm-start descendants. Internal training screens and evaluation use separate entry points. Repeating a training screen does not make it a fresh test.

## Challenge rules

- **Original** runs the shipped guarded neural model at all decisions.
- **Impossibility** calls only if all copies are visible.
- **Prior EV** uses an exchangeable unseen-card prior and fit-only conditional rollout values.
- **Bayes EV** adds the fit-only claim likelihood correction below.
- **Logistic** uses the shipped truth probability and challenges below 0.5.
- **Action** calls when the shrunken mean advantage of its phase and action stratum is positive.
- **Rate** always calls impossible claims, otherwise calls with a constant Bernoulli probability. Validation selects the probability on a 0.05 grid whose realized on-policy challenge rate comes closest to quadratic's. Ties take the smaller probability.
- **Quadratic** calls when the archived quadratic head predicts positive challenge advantage.

For `N` unseen cards, `R` unseen copies of the role and `h` live claimant cards, the exchangeable prior is `p = 1 − C(N−R,h)/C(N,h)`. To estimate a fixed mixture likelihood correction, group nonzero priors by phase, action and `min(3,floor(8p))`. With `n` claims, `t` true labels and `s = Σp`, multiply prior odds by `[(t+4)/(n−t+4)] / [(s+4)/(n−s+4)]`. This is an empirical odds correction via pooled counts under the development mixture. Impossible claims keep probability zero. Inference observes public state and the focal private hand. Simulator truth is recorded in a separate diagnostics path.

In each fit match the focal agent calls with probability 0.5 at challenge windows. Sample one visited window uniformly from each match with a window. For each, force both decisions and compare terminal wins under the original greedy focal continuation and the actual generator. The two branches share opponent random seeds and the exact engine state, including the deck and its future RNG. For truth value `y`, fit mean `D_y = P(win | call,y) − P(win | pass,y)` in phase/action and both live-influence counts. Use shrinkage `(sum + k*parent)/(n+k)` from fine to action to truth-only strata, with strengths 12, 16 and 8. The action-only model shrinks toward a pooled advantage with strengths 16 and 8. The EV rules challenge when `(1−p)D_false + p D_true > 0`. This targets paired full-match win differences under a fixed continuation. It can assign costly errors to the two truth outcomes differently, including assassination and block resolution.

Development uses eight branch pairs per sampled state. Matched diagnostics use 16 and one sampled window per source game, every fifth validation seed and every seventh final seed. Diagnose truth using Brier score, log loss (floor 1e-12) and five equal-width reliability bins with support counts. Estimate decision value above passing for each challenger on the same sampled states, with regret relative to the per-state empirical best branch. This regret uses simulator truth and finite-rollout outcomes and is optimistic as a benchmark. Repeated outcomes on the same hidden deal do not constitute independent replication. Branch RNG is reset for the opponent and can diverge after different decisions. Full-match policy comparisons are the primary evidence for recursive deployment.

## Reproduction and raw data

Run from the repository root on Node 24.22.3.

```sh
node training/phase1/run.mjs develop /tmp/bluff-phase1
sha256sum /tmp/bluff-phase1/selection.json
node training/phase1/run.mjs confirm /tmp/bluff-phase1 "$(cut -d' ' -f1 training/phase1/results/selection.sha256)"
node training/phase1/verify.mjs /tmp/bluff-phase1
npm test
```

Each compressed JSON file is an array. Match identity is family, variant, deal seed, focal seat and starter. Ordered engine actions including reveals and exchanges, seed and starter reconstruct the full private state and terminal outcome. Events record phase/action and influence strata, the role, truth, calls and inference diagnostics. Probe files include the exploratory match, sampled action index and both outcomes and step counts for every pair. Validation logs include all rate grid settings and independent fit replicates; the chosen rate is also included in the validation comparison file. Confirmatory and validation summary tables are independently recomputed from the raw files by the verifier. The verifier also replays every action and checks focal non-challenge parity and hidden-card observation invariance.

Win rates and differences use 4,000 percentile bootstrap draws over full deal clusters and preserve the shared deal across families for macro estimates. Family values are equally weighted. Reported per-policy intervals are marginal unless explicitly marked as Bonferroni one-sided family lower bounds. Uncertainty is conditional on these opponents, fixed checkpoints and the pooled fit. Replicate validation outputs show fit sensitivity from five independent deal bands. Historical comparator uncertainty is conditional on the archived weights. Two cap thresholds are assessed from observed termination lengths. The primary panel fails closed on unresolved matches.
