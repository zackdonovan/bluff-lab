# Strategic adaptation with frozen policies

[Results and conclusions](results/REPORT.md) · [Phase 1 audit and baseline](../phase1/results/REPORT.md) · [Project audit](../../PROJECT_AUDIT.md)

These experiments separate two questions. Can a single adaptation rule improve full games by choosing among existing strategies? Can an observation-level Bayesian policy infer both an opponent strategy and a hidden state under a change in the game rules? The first track uses the standard game engines. The second makes the information and oracle explicit so that errors in inference can be measured independently of planning. All test-time state consists of observed history or its sufficient statistics. The shipped policy weights and browser defaults stay frozen.

## Coup and Liar's Dice

The protocol uses heads-up Coup and the standard five-die elimination match. Each cell contains 96 independent deal-sequence clusters, with 12 matches in each sequence and all four focal-seat and starting-player combinations in separate sessions. Each policy gets only its own match outcome for the session update. The offline paired evaluator constructs the outcomes of all four arms because the opposing policy resets at each match and the seed and current mode suffice to reproduce counterfactual outcomes. Session state never crosses opponents, seat/starter sessions or games. The opponent has within-match memory where specified and its behavior can switch between matches. The online chooser receives neither opponent identity nor engine state.

The Coup policy arms are the audited Phase 1 action-conditioned rule, the archived quadratic challenge head, a truthful whole-game policy, and the historical learned pressure checkpoint. The first two use the same guarded neural base outside challenge windows. Dice uses the strongest audited linear checkpoint (v2), its warm start, a skeptical persona and an aggressive persona. The switch varies between two modes after match six. Reserve, auditor and feint use new combinations of Coup action and challenge behavior, with shared rule-engine and scripted primitives. Dice anchor, overbid and escalating vary the pressure, stochastic bidding and calling thresholds. These are deliberately held-out synthetic policies, not a sample from human opponents or independent self-play runs.

The three adaptive methods use UCB, Bernoulli Thompson sampling, or a conservative recency-weighted estimate with a .06 advantage threshold, 12 pseudo-observations, and 10% exploration. All start at arm zero, the archived chosen policy for that game. The conservative rule is a heuristic for empirical downside control. The other static arms run on exactly the same deals. The code reports first-match performance, later windows, paired 95% percentile intervals by family relative to arm zero, and worst-family results. Resampling uses whole twelve-match clusters and keeps the four seat/starter sessions together. First-match performance is equal by design across selectors. Later windows can move even for static arms because of shift and finite sampling. Learning effects require comparison in the same window.

Cumulative regret uses the best arm for each mode as selected on **160 separate reference deals** with all four configurations. It measures the sum of win differences on the paired evaluation deals. A finite reference sample can select a suboptimal arm and realized differences can be negative. The reference may know the mode and switch timing. It has no per-deal hindsight, private-state access or strategy outside the portfolio. Intervals condition on the fixed families and checkpoints.

## Generated signaling games

A task defines a public discrete prior on hidden states, a private noisy hint channel for the focal player, a public rule mapping state and claim to claim truth, and positive and negative challenge payoffs. The opponent observes the state and emits a claim. Passing returns zero and censors the truth. Calling gains a reward on a bluff or pays a cost and reveals the truth category. The opponent minimizes the focal payoff in the zero-sum interpretation, while the experiment draws from specified strategies. Each round draws a new state. The opponent's strategy carries across rounds and may change. Procedural seeds randomize the state prior and asymmetric stakes. Rule families vary the support, hint reliability, and predicate relating claims to hidden states.

The Bayesian agent uses seven frozen likelihood templates spanning bluff-heavy to truthful strategies. For each, it sums the joint probability of state, hint and claim over bluff and truth states. It uses the current claim to infer the opponent type and to update the state belief before choosing a response. After each round, it multiplies history likelihood by the observed evidence, marginalizing over the missing truth when passing. The expected value policy compares calling to passing. This is a one-step decision rule and has no explicit value-of-information planning. Baselines include always passing, an uninformative claim generator with the correct public rules, a reveal-only context table that explicitly explores, a frozen source-fitted opponent mixture, and a uniform-template Bayesian filter.

The source-fitted agent learns its prior with 30 EM iterations over 120 separate source tasks ending in 24 rounds. It freezes that prior for evaluation. The outer-loop meta-RL variant tunes discount and uncertainty penalty jointly by mean return over 120 different source tasks per configuration. It uses a discrete search over nine configurations, with no gradient update at evaluation. The selected penalty is zero, so the selected method only discounts old observations. This is an empirical-Bayes and small meta-RL experiment. It tests adaptation through context using frozen statistical models. Neural sequence-model in-context adaptation remains untested.

Binary and cyclic predicates are source families. The first evaluation uses restricted and asymmetric predicates, held-out skewed honest and bluff types, a switch and a feedback-responsive type. An independent follow-up holds out parity and sparse predicates, additional opponent parameters and an alternating burst process. The follow-up uses an explicit hidden Markov filter with a constant hazard of switching to a fresh type from the uniform prior. It selects the hazard on source families alone and compares against a reveal-only ablation that suppresses observations from passed rounds after the decision. Both variants still see the current claim before acting. The response rates of the reactive opponent depend on the focal policy. Results there include those induced changes and cannot isolate adaptation from influencing the opponent.

Report average reward, worst-cell reward, first-round and later windows, and per-cell paired differences against the frozen mixture and stationary Bayes. Bootstrap whole task seeds with 2,000 percentile draws. Intervals are marginal. For regret, an evaluator with the true strategy distribution for that round computes the posterior using the **same** private hint and public claim. The comparator chooses the better expected payoff of call and pass before seeing hidden truth. Cumulative regret is the sum of expected gaps at encountered information sets. It is an information-set, myopic oracle. In the reactive case it cannot account for counterfactual changes in future opponent behavior. Candidate states, posteriors and chosen actions receive no oracle information.

## Reproduction

Run from the repository root with Node 24.22.3. The simulation has no added dependencies. Committed gzip files contain full paired arm outcomes and selector choices in the commercial-game environments, plus per-session generated-game returns, exact regret, calls and adaptation windows. Array order, seed bands and policy labels are recorded. All records, including the generated observations underlying the session summaries, can be regenerated from source.

```sh
npm test
node --test training/adaptation/check.test.mjs

mkdir -p /tmp/bluff-adaptation
node training/adaptation/field.mjs > /tmp/bluff-adaptation/field.json
node training/adaptation/generated.mjs > /tmp/bluff-adaptation/generated.json
node training/adaptation/generated.mjs followup > /tmp/bluff-adaptation/followup.json

for name in field generated followup; do
  gzip -dc "training/adaptation/results/$name.json.gz" | cmp "/tmp/bluff-adaptation/$name.json" -
done

node training/adaptation/contrasts.mjs | cmp training/adaptation/results/contrasts.json -
(cd training/adaptation/results && sha256sum -c checksums.sha256)
```

## Related work

- RL² learns a fast RL algorithm in the activations of a recurrent network. The current protocol adopts its distinction between pretraining and online experience, with explicit posterior state in place of a learned recurrent update. [Duan et al., 2016](https://arxiv.org/abs/1611.02779)
- VariBAD learns and conditions a policy on an approximate posterior over tasks. The generated track uses an enumerable posterior over a finite strategy grid and directly tests misspecification and distribution shift. [Zintgraf et al., 2021](https://jmlr.csail.mit.edu/papers/v22/21-0657.html)
- DPT studies supervised pretraining for in-context RL in bandits and MDPs. The observation and regret interface here specifies a future sequence-model comparison with an explicit Bayes baseline and censored feedback. [Lee et al., 2023](https://proceedings.neurips.cc/paper_files/paper/2023/hash/8644b61a9bc87bf7844750a015feb600-Abstract.html)
- Data Biased Robust Counter Strategies treats model error and exploitation together through equilibrium computation. Here the robustness comparisons are empirical and use finite suites and fixed fallback rules. [Johanson and Bowling, 2009](https://proceedings.mlr.press/v5/johanson09a.html)
- ReBeL uses public beliefs and learned search for extensive-form imperfect-information games, including Liar's Dice. Full-game observation-level adaptation would need belief tracking and planning over future actions. [Brown et al., 2020](https://arxiv.org/abs/2007.13544)
