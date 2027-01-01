"""Prints whether watch recordings are complete: rates, gaps and sensor limits.

Run from ml/:  .venv/bin/python scripts/inspect_watch.py path/to/*.ptcw
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from watch import read_recording


def _timing(name: str, times: np.ndarray, expected_hz: int) -> str:
    if len(times) < 2:
        return f"  {name}: no data"
    steps = np.diff(times)
    gaps = int((steps > 3 / expected_hz).sum()) if expected_hz else 0
    return (f"  {name}: {len(times)} samples, {1 / np.median(steps):.0f} Hz (expected {expected_hz}), "
            f"{gaps} gaps, longest {steps.max() * 1000:.0f} ms, {int((steps <= 0).sum())} out of order")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Check watch recordings.")
    parser.add_argument("files", type=Path, nargs="+")
    for path in parser.parse_args(argv).files:
        recording = read_recording(path)
        header = recording.header
        print(f"{path.name}: {header['drill']}, {header['source']} sensors, worn on the {header['wrist']} wrist"
              + (" (cut short)" if recording.truncated else ""))
        print(_timing("motion", recording.motion[:, 0], header["motion_hz"]))
        print(_timing("accelerometer", recording.accelerometer[:, 0], header["accelerometer_hz"]))
        if len(recording.motion):
            rotation = np.degrees(np.abs(recording.motion[:, 1:4]).max(axis=0))
            print("  fastest rotation per axis: " + ", ".join(f"{value:.0f}°/s" for value in rotation))
        if len(recording.accelerometer):
            print(f"  strongest acceleration on one axis: {np.abs(recording.accelerometer[:, 1:]).max():.1f} g")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
