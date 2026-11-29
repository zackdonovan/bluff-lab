# Learned test-time adaptation in generated signaling games

[Results](results/REPORT.md) · [PR #3 benchmark](../adaptation/README.md)

We trained 24 small CPU policies to test whether experience acquired within a new game transfers across rules and opponent mechanisms. The learned policy parameters are frozen during evaluation. Only observable context changes between rounds. This extends PR #3's generated games. The experiments share the pass/call interface and therefore establish transfer within that interface.

## Protocol

Each 48-round task draws a public state prior, hint reliability, and asymmetric rewards. An opponent observes a new hidden state each round and issues a public claim. The focal player sees a private noisy hint. Calling pays the indicated gain on a bluff or cost on a true claim and discloses the claim's truth value. Passing pays zero and censors the truth. State and claim labels are independently permuted per task. No agent receives a task seed, game-family label, hidden state, opponent mode, switch time, or unrevealed truth.

| Split | Rule families | Opponent mechanisms |
| --- | --- | --- |
| Source training and fresh development tasks | Binary equality, cyclic exclusion, and overlapping cyclic pairs | Randomized truthfulness and sinusoidal skew. Stationary or one unannounced switch |
| Primary joint holdout | Disjoint blocks, graph-edge incidence, and an asymmetric nested rule | Selective truthfulness, targeted decoys, one randomized switch, and periodic bursts |
| Reactive holdout | Same held-out rule generators with distinct seeds | Opponent switches according to the focal policy's cumulative calling frequency |
| Crossed diagnostic | Source and target rule sets in separate conditions | Source and target mechanisms independently crossed on fresh tasks |

The four-state block structure reprises PR #3's parity topology after relabeling. Neither it nor the two new topologies occurs in broad training. Blocks differ from the same-sized source overlap family by having repeated columns. Incidence and nested have six and five hidden states respectively, across variable priors, hint channels and reward costs. The narrower binary GRU is trained on binary tasks alone. The incidence-only GRU deliberately sees target-family rules with source opponents. It is an in-family learning control and appears only in the incidence cells. The reveal-only table learns separately within each task from hint/claim pairs and forces calls with probability .12.

At each decision, the learned model receives the 14 log joint likelihood ratios for bluff/truth under the seven frozen PR #3 opponent templates, plus the two stakes. The denominator is the total joint likelihood of the current hint and claim under the rule-only uniform claim policy. This representation gives every learner the same public rule abstraction as the Bayesian baselines. The recurrent input after committing to an action contains these features, the action, and mutually exclusive bluff-revealed or truth-revealed flags.

| Policy | Context and action |
| --- | --- |
| Static | Current evidence only. One 32-unit layer and a learned residual to rule-only expected value |
| History | Same actor with fast and slow exponentially weighted averages of previous observation and feedback tokens |
| GRU | 32-unit recurrent state and residual policy |
| Belief GRU | GRU with an auxiliary bluff-probability head trained by cross-entropy on revealed outcomes |
| Attention | One two-head Transformer attention block with a current-observation query and the last 12 history tokens as keys and values |
| Belief policy | GRU whose bluff probability feeds directly into the known expected-payoff formula. The belief receives both policy-gradient and revealed-label gradients |

All learned variants use on-policy actor–critic training with sampled rewards, generalized advantage estimation, an entropy bonus, and backpropagation through the 48-round task. Cross-round credit assignment can favor information gathering through rewards on later rounds. This design provides no guarantee that any learned policy actively plans for information value. The belief policy was added after observing higher Brier excess for the auxiliary head on development tasks. The direct architecture also changes how the action score is initialized and scaled. It is an alternative design, with no isolated attribution to its bottleneck.

Each architecture and the two single-family controls use seeds 73, 191 and 307. Each run sees 450 updates of 96 tasks, or 2,073,600 sampled decisions. Runs with the same seed share task randomness across architectures and vary policy actions. Broad runs cycle through all three source families. No weight selection, early stopping or target returns enter training. Evaluation uses greedy calls at a positive action score. Memory is reset between independent tasks. The reset and claims-only interventions also alter the policy's evaluation context while keeping its checkpoint fixed. The latter preserves the private hint and public claim in each previous observation, while withholding its action and feedback. Both interventions can create history inputs outside the training distribution.

Baselines include the rule-only expected-payoff policy, frozen and stationary empirical-Bayes variants using PR #3's archived source prior, stationary uniform Bayes, the original .9 discount, and the original .075 hazard with and without passive evidence. The filter updates include the current claim likelihood while deciding. The observation from a pass is marginalized over true and false claims.

## Measurement

Each main cell uses 384 paired sessions. In exogenous cells, all methods face the same state, hint and claim sequence. The paired 95% percentile intervals resample whole sessions within each fixed cell, average training replicas within each paired session, and weight cells equally. The intervals describe evaluation-task variation conditional on these families and fits. They are marginal across comparisons. Training replica means and worst observed cells are reported separately.

The oracle calculates the probability of a bluff at the **same information set**, given the true opponent table and public rules. Regret in that round is the gap between the expected payoff of the oracle's greedy action and that of the actual action. Summing those gaps avoids labeling an unlucky call as a mistake and avoids treating deterministic repeated rollouts as independent examples. Windows use the same rounds for all methods. Switch recovery is also evaluated on the first eight rounds following each task's actual switch. Reactive results are separate because the compared policies induce different claims and change the oracle's inputs. The reactive oracle only prices the current action.

For methods with a probability prediction, Brier excess is the mean squared difference from the exact observable-information bluff probability. It is the expected excess Brier loss relative to the oracle and uses every round, including passes. The history intervention applies fixed alternating call/pass actions to 12 rounds of matched histories from two stationary opponents, then presents the same current hint and claim in both cases. It tests whether memory changes the same-information-set action in the direction prescribed by the two oracle probabilities. This probes use of evidence about deception through action changes.

## Reproduce on CPU

The reported environment was Python 3.12, NumPy 2.3.5, PyTorch 2.15.0+cpu, and Node 24.22.3 for the JavaScript regression checks. From the repository root:

```sh
python -m venv /tmp/bluff-transfer-env
. /tmp/bluff-transfer-env/bin/activate
python -m pip install numpy==2.3.5
python -m pip install 'torch==2.15.0+cpu' --index-url https://download.pytorch.org/whl/cpu
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
python training/transfer/test_transfer.py
npm test
node --test training/adaptation/check.test.mjs

scratch=/tmp/bluff-transfer
for seed in 73 191 307; do
  for kind in static history gru belief-gru attention belief-policy; do
    python training/transfer/fit.py "$kind" "$seed" "$scratch/checkpoints"
  done
  for family in binary incidence; do
    python training/transfer/fit.py gru "$seed" "$scratch/checkpoints" --family "$family"
  done
done
python training/transfer/evaluate.py "$scratch/checkpoints" "$scratch/results" --panel development
python training/transfer/evaluate.py "$scratch/checkpoints" "$scratch/results" --controls
python training/transfer/probe.py "$scratch/checkpoints" "$scratch/results/probe.json"
python training/transfer/factorial.py "$scratch/checkpoints" "$scratch/results/factorial.json"
(cd training/transfer/results && sha256sum -c checksums.sha256)
```

The evaluation commands also accept `training/transfer/results/checkpoints` as the checkpoint directory. Archives are compressed NumPy files without pickled objects. Evaluation outputs comprise protocol metadata, checkpoint learning curves and digests, per-cell summaries, paired intervals, session records, and round curves. A session archive key is `family/opponent:method`. Axes are training replica, session, metric, and window. Its windows are all rounds, the five fixed windows in the JSON, and the aligned post-switch window. Round curves have axes training replica, round, and metric. The fixed baselines have a single replica. Missing probability metrics and inapplicable switch windows use NaN in NumPy and null in JSON summaries. Checkpoint metadata records the training source and budget. Floating-point variation across platforms can affect near-threshold decisions.

The Dice regression test covers a prior validation seed hit from the 24th training match of a warm-start sequence. The original evaluation checked how the new validation screen overlapped training, but allowed training to use a previous validation deal. The training entry point now checks the actual unsigned seed sequence against inherited validation blocks before fitting. The historical Coup archive retains repeated deterministic branches and missing checkpoint lineage described in the [project audit](../../PROJECT_AUDIT.md).
