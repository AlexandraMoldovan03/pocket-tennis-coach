"""Command line: python -m pose_pipeline <video> [--output-dir output]"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path

from .pipeline import process_video
from .video_io import InvalidVideoError

DEFAULT_MODEL = Path(__file__).resolve().parent.parent / "models" / "pose_landmarker_full.task"


def main() -> int:
    parser = argparse.ArgumentParser(description="Extract pose landmarks from a tennis video.")
    parser.add_argument("video", type=Path, help="Input MP4 or MOV file")
    parser.add_argument("--output-dir", type=Path, default=Path("output"))
    parser.add_argument("--model", type=Path, default=DEFAULT_MODEL)
    parser.add_argument("--min-confidence", type=float, default=0.5)
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    try:
        summary = process_video(args.video, args.output_dir, args.model, args.min_confidence)
    except (InvalidVideoError, FileNotFoundError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 2

    print(json.dumps(summary.to_dict(), indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
