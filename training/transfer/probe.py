"""Fixed-action history intervention with a matched current information set."""

import argparse
import json
from pathlib import Path

import numpy as np
import torch

from evaluate import load_checkpoint
from fit import SEEDS
from games import Batch, Bayes, TARGET, features, normalize
from learn import KINDS


@torch.inference_mode()
def probe(family, seed, tasks, model=None, baseline=None):
    worlds = [Batch(family, seed, tasks, mode) for mode in ("selective", "decoy")]
    predictions = []
    for world in worlds:
        memory = model.initial(tasks) if model is not None else None
        agent = Bayes(baseline, world) if model is None else None
        for time in range(12):
            hint, claim, models, _, truth = world.round(time, np.zeros(tasks))
            # Force matched actions across the histories to avoid contact
            # with the evaluated policy's own choice and reveal propensities.
            action = np.full(tasks, time % 2 == 0)
            feedback = np.where(action, truth.astype(int), 0)
            if model is None:
                agent.update(hint, claim, models, action, feedback)
            else:
                memory = model.update(features(models, world.stakes), torch.from_numpy(action),
                    torch.from_numpy(feedback), memory)
        hint, claim, models, _, _ = worlds[0].round(12, np.zeros(tasks))
        if model is None:
            p = agent.probability(hint, claim, models)
            predictions.append(p * world.stakes.sum(axis=-1) - world.stakes[:, 1])
        else:
            predictions.append(model.read(features(models, world.stakes), memory)[0].numpy())

    hint, claim, _, _, _ = worlds[0].round(12, np.zeros(tasks))
    exact = normalize(worlds[0].oracle[worlds[0].ids, :, hint, claim])[:, :, 0]
    threshold = worlds[0].stakes[:, 1] / worlds[0].stakes.sum(axis=-1)
    gap = predictions[1] - predictions[0]
    informative = (exact[:, 0] < threshold) & (exact[:, 1] > threshold)
    return {
        "oracle_flip_tasks": int(informative.sum()),
        "ordered_on_oracle_flip": float(np.mean((np.sign(gap[informative]) + 1) / 2)),
        "correct_flip_rate": float(np.mean(
            (predictions[0][informative] <= 0) & (predictions[1][informative] > 0))),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkpoints", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    torch.set_num_threads(1)
    results = {}
    for index, family in enumerate(TARGET):
        task_seed = 548_000_000 + index * 101
        results[family] = {baseline: [probe(family, task_seed, 1024, baseline=baseline)]
            for baseline in ("rules", "bayes", "hazard")}
        for kind in KINDS:
            results[family][kind] = [probe(family, task_seed, 1024,
                load_checkpoint(args.checkpoints, kind, fit_seed)[0]) for fit_seed in SEEDS]
        assert len({row["oracle_flip_tasks"] for method in results[family].values() for row in method}) == 1
    args.output.write_text(json.dumps(results, indent=2) + "\n")


if __name__ == "__main__":
    main()
