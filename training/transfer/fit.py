"""Fit one reproducible checkpoint on CPU."""

import argparse
import json
from pathlib import Path

import numpy as np
import torch

from learn import KINDS, train
from games import SOURCE, TARGET

SEEDS = (73, 191, 307)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kind", choices=KINDS)
    parser.add_argument("seed", type=int, choices=SEEDS)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--family", choices=SOURCE + TARGET)
    parser.add_argument("--updates", type=int, default=450)
    parser.add_argument("--batch", type=int, default=96)
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    name = args.kind + (f"-{args.family}" if args.family else "")
    model, curve = train(args.kind, args.seed, args.updates, args.batch, args.family,
        progress=lambda step, reward: print(name, args.seed, step, round(reward, 4), flush=True))
    args.directory.mkdir(parents=True, exist_ok=True)
    path = args.directory / f"{name}-{args.seed}"
    np.savez_compressed(path.with_suffix(".npz"),
        **{name: tensor.numpy() for name, tensor in model.state_dict().items()})
    path.with_suffix(".json").write_text(json.dumps(dict(kind=args.kind, family=args.family,
        seed=args.seed, updates=args.updates, batch=args.batch,
        parameters=sum(p.numel() for p in model.parameters()), learning_curve=curve)) + "\n")


if __name__ == "__main__":
    main()
