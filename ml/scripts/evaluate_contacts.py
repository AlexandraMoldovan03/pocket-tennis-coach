"""Error of the estimated contact against the hand labels, with and without sound.

Run from ml/:
  .venv/bin/python scripts/evaluate_contacts.py --videos FOLDER --labels output/contact_labels.csv

A label is matched to the nearest detected stroke, so labels stay valid when
stroke numbers change. Labels on frames are only as exact as the frame rate.
"""

from __future__ import annotations

import argparse
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

ML_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ML_DIR))

from api.main import MODEL_PATH
from blackboard import AnalysisConfig, analyze_video
from pose_pipeline.video_io import SUPPORTED_EXTENSIONS
from scripts.export_dataset import file_id
from stroke_analysis.dataset import read_rows

MATCH_MS = 400.0


def estimates(path: Path) -> list[tuple[str, float, float]]:
    """(source, wrist-peak time, reported contact) of every stroke."""
    board = analyze_video(path, AnalysisConfig(model_path=MODEL_PATH))
    return [(c.source, c.motion_ms, c.contact_ms) for c in board.contacts or []]


def describe(name: str, errors: list[float]) -> str:
    size = np.abs(errors)
    return (f"  {name:<16} median {np.median(size):5.0f} ms   90% within {np.percentile(size, 90):5.0f} ms   "
            f"bias {np.median(errors):+5.0f} ms   max {size.max():5.0f} ms")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compare estimated contacts with hand labels.")
    parser.add_argument("--videos", type=Path, required=True, metavar="FOLDER")
    parser.add_argument("--labels", type=Path, default=ML_DIR / "output" / "contact_labels.csv")
    args = parser.parse_args(argv)
    labels: dict[str, list[float]] = {}
    for row in read_rows(args.labels):
        if row["label"] == "contact":
            labels.setdefault(row["video_id"], []).append(float(row["contact_ms"]))
    paths = {file_id(p): p for p in sorted(args.videos.iterdir())
             if p.is_file() and p.suffix.lower() in SUPPORTED_EXTENSIONS}
    videos = [(paths[video_id], truth) for video_id, truth in labels.items() if video_id in paths]
    if not videos:
        parser.error("none of the labelled videos is in this folder")

    before_all, after_all = [], []
    with ProcessPoolExecutor(max_workers=3) as pool:
        for (path, truth), found in zip(videos, pool.map(estimates, [path for path, _ in videos])):
            before, after, by_sound = [], [], 0
            for contact in truth:
                near = [item for item in found if abs(item[1] - contact) <= MATCH_MS]
                if not near:
                    continue
                source, motion, reported = min(near, key=lambda item: abs(item[1] - contact))
                before.append(motion - contact)
                after.append(reported - contact)
                by_sound += source == "sound_and_motion"
            print(f"{path.name}: {len(before)} of {len(truth)} labels matched, {by_sound} contacts from sound; "
                  f"{sum(item[0] == 'sound_and_motion' for item in found)} of {len(found)} detected strokes use sound")
            if before:
                print(describe("wrist speed only", before))
                print(describe("with sound", after))
            before_all += before
            after_all += after
    if before_all:
        print(f"All videos, {len(before_all)} strokes")
        print(describe("wrist speed only", before_all))
        print(describe("with sound", after_all))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
