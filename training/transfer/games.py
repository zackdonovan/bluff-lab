"""Batched generated games with exact observable-information benchmarks."""

import numpy as np
import torch

HORIZON = 48
SOURCE = ("binary", "cyclic", "overlap")
TARGET = ("blocks", "incidence", "nested")
OPPONENTS = ("selective", "decoy", "switch", "burst", "reactive")
GRID = np.array([-3, -1.5, -.5, 0, .5, 1.5, 3])
# PR #3 empirical Bayes fit, frozen on its original source panel.
ARCHIVED_PRIOR = np.array([.10685566244586886, .062167078186940235,
    .10844261059297884, .08225634491565686, .041570120040525946,
    .15157460292561076, .4471335808924187])


def predicate(family):
    size = dict(binary=2, cyclic=3, overlap=4, blocks=4, incidence=6, nested=5)[family]
    state, claim = np.arange(size)[:, None], np.arange(size)[None, :]
    if family == "binary":
        return state == claim
    if family == "cyclic":
        return state != (claim + 1) % size
    if family == "overlap":
        return (state - claim) % size < 2
    if family == "blocks":
        return state // 2 == claim // 2
    if family == "incidence":
        # Six possible private edges in a four-vertex graph, six public
        # claims about membership with two complemented predicates.
        edges = np.array([(0, 1), (0, 2), (0, 3), (1, 2), (1, 3), (2, 3)])
        contains = (edges[:, :, None] == np.arange(4)).any(axis=1)
        return np.column_stack([contains, ~contains[:, :2]])
    return (state <= claim) ^ ((state == 0) & (claim == size - 1))


def normalize(x):
    return x / x.sum(axis=-1, keepdims=True)


def softmax(x):
    return normalize(np.exp(x - x.max(axis=-1, keepdims=True)))


def likelihood(prior, hints, truth, claims):
    """Joint mass of (hint, claim, bluff/truth) for each opponent."""
    state_hint = prior[:, :, None] * hints
    return np.stack([
        np.einsum("bsh,bksc->bkhc", state_hint, claims * mask[:, None])
        for mask in (~truth, truth)
    ], axis=-1)


def sample(probs, uniform):
    return np.minimum((uniform[:, None] > probs.cumsum(axis=-1)).sum(axis=-1), probs.shape[-1] - 1)


class Batch:
    def __init__(self, family, seed, count, mode, horizon=HORIZON):
        rng = np.random.default_rng(seed)
        rule = predicate(family)
        size = len(rule)
        self.count, self.horizon, self.mode = count, horizon, mode
        self.ids = np.arange(count)
        # Independent relabelings prevent memorizing slot semantics.
        slots = np.argsort(rng.random((count, size)), axis=-1)
        labels = np.argsort(rng.random((count, size)), axis=-1)
        self.truth = rule[slots[:, :, None], labels[:, None, :]]
        prior = normalize(rng.uniform(.25, 1.25, (count, size)))
        accuracy = rng.uniform(.48, .76, (count, 1, 1))
        hints = np.where(np.eye(size), accuracy, (1 - accuracy) / (size - 1))
        self.stakes = rng.uniform([.8, .65], [1.2, 1.2], (count, 2))
        self.templates = likelihood(prior, hints, self.truth,
            softmax(self.truth[:, None] * GRID[None, :, None, None]))

        slope = rng.uniform(.45, 3, (count, 1, 1)) * rng.choice([-1, 1], (count, 1, 1))
        skew = rng.uniform(-.75, .75, (count, 1, 1))
        sinusoid = np.sin(2 * slots[:, :, None] + labels[:, None, :])
        if mode in ("source", "single-family"):
            first = slope * self.truth + skew * sinusoid
            second = -.85 * slope * self.truth - skew * sinusoid
            self.switch = np.where(rng.random(count) < .45, rng.integers(12, 36, count), horizon)
        else:
            # Selective truthfulness reverses across private states. Decoys
            # favor individual claim labels, independently of sinusoidal skew.
            group = np.where(slots[:, :, None] < size / 2, 1, -1)
            decoy = rng.integers(size, size=(count, 1, 1))
            first = (2.2 + 1.6 * group) * self.truth + 2.1 * (labels[:, None, :] == decoy)
            second = (-2.0 + 1.5 * group) * self.truth + 2.6 * (labels[:, None, :] == (decoy + 1) % size)
            self.switch = rng.integers(20, 29, count)
        self.tables = softmax(np.stack([first, second], axis=1))
        self.oracle = likelihood(prior, hints, self.truth, self.tables)
        uniforms = rng.random((3, horizon, count))
        self.state = np.array([sample(prior, row) for row in uniforms[0]])
        self.hint = np.array([sample(hints[self.ids, state], u)
            for state, u in zip(self.state, uniforms[1])])
        self.claim_draw = uniforms[2]

    def round(self, time, calls):
        if self.mode in ("source", "single-family", "switch"):
            kind = (time >= self.switch).astype(int)
        elif self.mode == "burst":
            kind = ((time + self.switch) % 15 >= 9).astype(int)
        elif self.mode == "reactive":
            kind = ((calls + 2) / (time + 4) < .4).astype(int)
        else:
            kind = np.full(self.count, int(self.mode == "decoy"))
        state, hint = self.state[time], self.hint[time]
        claim = sample(self.tables[self.ids, kind, state], self.claim_draw[time])
        models = self.templates[self.ids, :, hint, claim]
        oracle = self.oracle[self.ids, kind, hint, claim]
        return hint, claim, models, oracle, self.truth[self.ids, state, claim]


def features(models, stakes):
    # Evidence is computed only from public rules, the focal hint and the
    # public claim. Ratios preserve likelihood information across rounds.
    reference = models[:, 3].sum(axis=-1, keepdims=True)
    ratios = np.log(models.reshape(len(models), -1) / reference)
    return torch.as_tensor(np.column_stack([ratios, stakes - 1]), dtype=torch.float32)


class Bayes:
    def __init__(self, name, batch):
        self.name = name
        self.batch = batch
        self.prior = ARCHIVED_PRIOR if name in ("frozen-em", "source-bayes", "discount") else np.ones(7) / 7
        self.mass = np.tile(self.prior, (batch.count, 1))
        self.log_likelihood = np.zeros_like(self.mass)
        self.reveals = np.zeros((batch.count, 6, 6, 2))

    def probability(self, hint, claim, models):
        if self.name == "rules":
            return normalize(models[:, 3])[:, 0]
        if self.name == "table":
            return normalize(1 + self.reveals[self.batch.ids, hint, claim])[:, 0]
        return normalize(np.einsum("bk,bky->by", self.mass, models))[:, 0]

    def update(self, hint, claim, models, action, feedback):
        if self.name == "table":
            ids = self.batch.ids[action]
            self.reveals[ids, hint[action], claim[action], feedback[action]] += 1
        if self.name in ("bayes", "source-bayes", "hazard", "hazard-reveal-only", "discount"):
            observed = np.where(action[:, None],
                np.take_along_axis(models, feedback[:, None, None], axis=2)[:, :, 0],
                models.sum(axis=-1))
            if self.name == "hazard-reveal-only":
                observed[~action] = 1
            if self.name == "discount":
                self.log_likelihood = .9 * self.log_likelihood + np.log(observed)
                self.mass = softmax(np.log(self.prior) + self.log_likelihood)
            else:
                self.mass = normalize(self.mass * observed)
                if self.name in ("hazard", "hazard-reveal-only"):
                    self.mass = .925 * self.mass + .075 * self.prior
