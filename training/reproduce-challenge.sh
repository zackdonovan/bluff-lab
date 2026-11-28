#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ $# -ne 1 ]]; then
  echo "Usage: bash training/reproduce-challenge.sh NEW_OUTPUT_DIRECTORY" >&2
  exit 2
fi

# Require a new directory so a partial run cannot reuse an earlier result.
mkdir -- "$1"
cd -- "$1"
mkdir training
cp -R "$root/dist" "$root/tests" .
cp "$root"/training/{coup-opponents,dice-cfr}.mjs training/
mkdir training/challenge
cp "$root"/training/challenge/{*.mjs,*.py,plan.json,completion.json} training/challenge/
export OPENBLAS_NUM_THREADS=1
{
  node --version
  python -c 'import sys, numpy; print(sys.version); print("NumPy", numpy.__version__)'
} | tee environment.txt
node training/challenge/data.mjs | tee data.log
python training/challenge/fit.py | tee fit.log
node training/challenge/evaluate.mjs | tee evaluate.log
python training/challenge/statistics.py | tee statistics.log
node --test tests/*.test.js | tee full-tests.log

# Check deterministic records against the archived manifest. Compare floating-point
# outputs structurally so harmless BLAS/serialization differences do not fail.
python - "$root" <<'PY'
import hashlib
import json
import math
import sys
from pathlib import Path

study = Path("training/challenge")
manifest = json.loads((study / "completion.json").read_text())
for name in ("train.json", "validation.json", "test.json"):
    path = study / name
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if digest != manifest["sha256"][str(path)]:
        raise SystemExit(f"Archived SHA-256 mismatch for {path}: {digest}")
    print(f"Archived SHA-256 matched for {path}: {digest}")

def compare(expected, actual, location):
    if isinstance(expected, dict) and isinstance(actual, dict) and expected.keys() == actual.keys():
        for key, value in expected.items():
            compare(value, actual[key], f"{location}.{key}")
    elif isinstance(expected, list) and isinstance(actual, list) and len(expected) == len(actual):
        for index, (left, right) in enumerate(zip(expected, actual)):
            compare(left, right, f"{location}[{index}]")
    elif type(expected) is float and type(actual) is float and math.isclose(
        expected, actual, rel_tol=1e-9, abs_tol=1e-11
    ):
        return
    elif type(expected) is not type(actual) or expected != actual:
        raise SystemExit(f"Archived value mismatch at {location}")

for name in ("model.json", "statistics.json"):
    path = study / name
    archived = Path(sys.argv[1]) / path
    compare(json.loads(archived.read_text()), json.loads(path.read_text()), name)
    print(f"Archived values matched for {path}")
PY
