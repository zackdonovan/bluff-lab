"""Run frozen-policy transfer, paired controls, and session-cluster inference."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
import platform

import numpy as np
import torch

from fit import SEEDS
from games import Batch, Bayes, HORIZON, OPPONENTS, SOURCE, TARGET, features, normalize
from learn import KINDS, Policy

BASELINES = ("rules", "frozen-em", "bayes", "source-bayes", "hazard",
    "hazard-reveal-only", "discount", "table")
STATS = ("reward", "regret", "call", "brier_excess", "expected", "belief")
WINDOWS = ((0, 1), (1, 8), (8, 20), (20, 32), (32, 48))
ABLATIONS = ("reset", "claims-only")


def run(batch, method, model=None, context="full", seed=0):
    count = batch.count
    memory = None if model is None else model.initial(count)
    baseline = Bayes(method, batch) if model is None else None
    exploration = np.random.default_rng(seed).random((HORIZON, count))
    calls, rows = np.zeros(count), []
    with torch.inference_mode():
        for time in range(HORIZON):
            hint, claim, models, oracle, truth = batch.round(time, calls)
            p_oracle = normalize(oracle)[:, 0]
            gain, cost = batch.stakes.T
            value = p_oracle * gain - (1 - p_oracle) * cost
            if model is None:
                belief = baseline.probability(hint, claim, models)
                action = belief * gain - (1 - belief) * cost > 0
                if method == "table":
                    action |= exploration[time] < .12
            else:
                obs = features(models, batch.stakes)
                logit, _, estimate = model.read(obs, memory)
                action = logit.numpy() > 0
                belief = np.full(count, np.nan) if estimate is None else estimate.sigmoid().numpy()

            # Feedback is generated only after the policy commits its action.
            feedback = np.where(action, truth.astype(int), 0)
            if model is None:
                baseline.update(hint, claim, models, action, feedback)
            elif context != "reset":
                memory = model.update(obs, torch.from_numpy(action), torch.from_numpy(feedback),
                    memory, context)
            calls += action
            rows.append(np.stack([action * np.where(truth, -cost, gain),
                np.maximum(0, value) - action * value, action,
                (belief - p_oracle) ** 2, action * value, belief], axis=-1))
    return np.stack(rows, axis=1)


def load_checkpoint(directory, method, seed):
    path = directory / f"{method}-{seed}"
    metadata = json.loads(path.with_suffix(".json").read_text())
    assert metadata["seed"] == seed
    model = Policy(metadata["kind"])
    with np.load(path.with_suffix(".npz")) as data:
        model.load_state_dict({k: torch.from_numpy(data[k]) for k in data.files})
    metadata["sha256"] = sha256(path.with_suffix(".npz").read_bytes()).hexdigest()
    return model.eval().requires_grad_(False), metadata


def paired_contrast(cells, method, baseline, rng_seed=263214, draws=2000):
    # Average the three training replicas within each matched task, without
    # counting them as new independent draws of the evaluation task.
    rng = np.random.default_rng(rng_seed)
    differences = np.array([
        cell[method][:, :, 0, :-1].mean(axis=0) - cell[baseline][:, :, 0, :-1].mean(axis=0)
        for cell in cells])
    boot = np.zeros((draws, differences.shape[-1]))
    for cell in differences:
        idx = rng.integers(len(cell), size=(draws, len(cell)))
        boot += cell[idx].mean(axis=1) / len(differences)
    return dict(delta=differences.mean(axis=(0, 1)).tolist(),
        ci=np.quantile(boot, [.025, .975], axis=0).T.tolist())


def summarize(cells, methods):
    summary = {}
    for method in methods:
        if not all(method in cell for cell in cells):
            continue
        # axis=(independent cell, training replicate, session, metric, window)
        values = np.stack([cell[method] for cell in cells])
        mean = values.mean(axis=(0, 1, 2))
        summary[method] = {
            "reward": float(mean[0, 0]),
            "worst_cell_reward": float(values[:, :, :, 0, 0].mean(axis=(1, 2)).min()),
            "regret": float(mean[1, 0] * HORIZON),
            "call": float(mean[2, 0]),
            "brier_excess": None if np.isnan(mean[3, 0]) else float(mean[3, 0]),
            "expected_reward": float(mean[4, 0]),
            "reward_by_seed": values[:, :, :, 0, 0].mean(axis=(0, 2)).tolist(),
            "window_reward": mean[0, 1:1 + len(WINDOWS)].tolist(),
            "window_regret": mean[1, 1:1 + len(WINDOWS)].tolist(),
            "post_switch_regret": None if np.isnan(mean[1, -1]) else float(mean[1, -1]),
        }
    return summary


def aggregate(rows, batch):
    windows = [rows.mean(axis=1)]
    windows += [rows[:, start:end, :].mean(axis=1) for start, end in WINDOWS]
    if batch.mode == "switch":
        index = batch.switch[:, None] + np.arange(8)
        windows.append(rows[batch.ids[:, None], index, :].mean(axis=1))
    else:
        windows.append(np.full_like(windows[0], np.nan))
    return np.stack(windows, axis=-1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkpoints", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--tasks", type=int, default=384)
    parser.add_argument("--panel", choices=("development", "holdout"), default="holdout")
    parser.add_argument("--controls", action="store_true", help="also evaluate game-specific fits")
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    args.output.mkdir(parents=True, exist_ok=True)
    primary = KINDS + BASELINES
    methods = primary + tuple(f"{kind}/{mode}" for kind in KINDS[1:] for mode in ABLATIONS)
    kinds = KINDS + (("gru-binary", "gru-incidence") if args.controls else ())
    loaded = {kind: [load_checkpoint(args.checkpoints, kind, seed) for seed in SEEDS] for kind in kinds}
    manifest = {kind: [m for _, m in pairs] for kind, pairs in loaded.items()}
    results, curves, cell_seeds = {}, {}, {}
    opponents = ("source",) if args.panel == "development" else OPPONENTS
    families = SOURCE if args.panel == "development" else TARGET
    for f, family in enumerate(families):
        for o, opponent in enumerate(opponents):
            cell = f"{family}/{opponent}"
            batch_seed = (501_000_000 if args.panel == "development" else 531_000_000) + 1009*f + 71*o
            batch = Batch(family, batch_seed, args.tasks, opponent)
            cell_seeds[cell] = batch_seed
            results[cell], curves[cell] = {}, {}
            print(cell, flush=True)
            cell_methods = list(methods)
            if args.controls:
                cell_methods.append("gru-binary")
                if family == "incidence":
                    cell_methods.append("gru-incidence")
            for method in cell_methods:
                kind, _, context = method.partition("/")
                models = [model for model, _ in loaded[kind]] if kind in loaded else [None]
                trials = [run(batch, kind, model, context or "full", batch_seed + 1)
                    for model in models]
                results[cell][method] = np.stack([aggregate(rows, batch) for rows in trials])
                curves[cell][method] = np.stack([rows.mean(axis=0) for rows in trials])

    exogenous = [cell for key, cell in results.items() if not key.endswith("/reactive")]
    switches = [cell for key, cell in results.items() if key.endswith("/switch")]
    reactive = [cell for key, cell in results.items() if key.endswith("/reactive")]
    families_summary = {f: summarize([cell for key, cell in results.items()
        if key.startswith(f + "/") and not key.endswith("/reactive")], kinds + methods) for f in families}
    report = dict(panel=args.panel, tasks=args.tasks, horizon=HORIZON, cells=cell_seeds,
        seeds=SEEDS, windows=WINDOWS, metrics=STATS, checkpoints=manifest,
        environment=dict(python=platform.python_version(), numpy=np.__version__, torch=torch.__version__),
        exogenous=summarize(exogenous, kinds + methods),
        reactive=summarize(reactive, kinds + methods) if reactive else {},
        switches=summarize(switches, kinds + methods) if switches else {},
        by_family=families_summary,
        by_cell={key: summarize([cell], cell) for key, cell in results.items()},
        paired_against_bayes={method: paired_contrast(exogenous, method, "bayes") for method in primary},
        paired_against_reset={kind: paired_contrast(exogenous, kind, f"{kind}/reset") for kind in KINDS[1:]})
    (args.output / f"{args.panel}.json").write_text(json.dumps(report, indent=2, allow_nan=False) + "\n")
    # Saving per-session statistics preserves pairing for secondary analyses.
    # Each key is family/opponent:method. Arrays retain the documented order.
    arrays = {f"{cell}:{method}": np.round(values, 7).astype(np.float32) for cell, methods in results.items()
        for method, values in methods.items()}
    np.savez_compressed(args.output / f"{args.panel}-sessions.npz", **arrays)
    arrays = {f"{cell}:{method}": values.astype(np.float32) for cell, methods in curves.items()
        for method, values in methods.items()}
    np.savez_compressed(args.output / f"{args.panel}-curves.npz", **arrays)


if __name__ == "__main__":
    main()
