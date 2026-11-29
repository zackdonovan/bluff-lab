"""Diagnose rule shift and opponent-mechanism shift separately."""

import argparse
import json
from pathlib import Path

import numpy as np
import torch

from evaluate import aggregate, load_checkpoint, paired_contrast, run, summarize
from fit import SEEDS
from games import Batch, OPPONENTS, SOURCE, TARGET

METHODS = ("rules", "bayes", "hazard", "static", "history", "gru",
    "belief-gru", "attention", "belief-policy")
CELLS = {
    "source-rules/source-opponents": (SOURCE, ("source",)),
    "target-rules/source-opponents": (TARGET, ("source",)),
    "source-rules/target-opponents": (SOURCE, OPPONENTS[:-1]),
    "target-rules/target-opponents": (TARGET, OPPONENTS[:-1]),
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkpoints", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    models = {kind: [load_checkpoint(args.checkpoints, kind, seed)[0] for seed in SEEDS]
        for kind in METHODS[3:]}
    results = {}
    for index, (name, (families, opponents)) in enumerate(CELLS.items()):
        cells = {}
        for f, family in enumerate(families):
            for o, opponent in enumerate(opponents):
                seed = 560_000_000 + 10_000 * index + 1009 * f + 71 * o
                batch = Batch(family, seed, 256, opponent)
                print(name, family, opponent, flush=True)
                cells[(family, opponent, seed)] = {
                    method: np.stack([aggregate(run(batch, method, model, seed=seed + 1), batch)
                        for model in models.get(method, [None])]) for method in METHODS
                }
        results[name] = dict(tasks=256,
            cells=[dict(family=f, opponent=o, seed=s) for f, o, s in cells],
            summary=summarize(list(cells.values()), METHODS),
            paired_against_static={method: paired_contrast(list(cells.values()), method, "static")
                for method in METHODS if method != "static"})
    args.output.write_text(json.dumps(results, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
