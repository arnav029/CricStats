"""
run_pipeline.py -- Run the full xRuns pipeline end-to-end.

Usage:
    python run_pipeline.py
"""

import sys
import subprocess
from pathlib import Path

ROOT = Path(__file__).parent
SRC = ROOT / "src"
OUT = ROOT / "out"


def step(name, module):
    print(f"\n{'='*60}")
    print(f"STEP: {name}")
    print("=" * 60)
    result = subprocess.run([sys.executable, str(SRC / module)], cwd=str(ROOT))
    if result.returncode != 0:
        print(f"FAILED: {module}")
        sys.exit(1)


if __name__ == "__main__":
    step("P0 - Parse JSON -> DataFrame", "parse.py")
    step("P1 - Build feature vectors", "features.py")
    step("P2+P3 - Train lookup table + GBM model", "model.py")
    step("P4 - Aggregate player RAE -> players.json", "aggregate.py")
    step("P5 - Sanity checks", "validate.py")

    # Copy outputs to React public folder
    import shutil
    pub = ROOT / "app" / "public"
    if pub.exists():
        shutil.copy(OUT / "players.json", pub / "players.json")
        shutil.copy(OUT / "lookup_table.json", pub / "lookup_table.json")
        print("\nCopied players.json + lookup_table.json to app/public/")

    print("\nPipeline complete. Run the frontend with:")
    print("  cd app && npm run dev")
