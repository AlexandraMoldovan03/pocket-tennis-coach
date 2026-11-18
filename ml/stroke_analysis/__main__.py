"""Command line: python -m stroke_analysis <landmarks.csv> [--pose-video X_pose.mp4]"""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import asdict
from pathlib import Path

from .analysis import analyze_landmarks
from .swings import LEFT_WRIST, RIGHT_WRIST


def main() -> int:
    parser = argparse.ArgumentParser(description="Detect swings and compute basic metrics.")
    parser.add_argument("landmarks_csv", type=Path, help="CSV produced by pose_pipeline")
    parser.add_argument("--pose-video", type=Path, help="Annotated video to label with phases")
    parser.add_argument("--output-dir", type=Path, default=Path("output"))
    parser.add_argument("--left-handed", action="store_true")
    args = parser.parse_args()

    if not args.landmarks_csv.is_file():
        print(f"Error: file not found: {args.landmarks_csv}", file=sys.stderr)
        return 2
    try:
        summary, _ = analyze_landmarks(
            args.landmarks_csv,
            args.output_dir,
            args.pose_video,
            LEFT_WRIST if args.left_handed else RIGHT_WRIST,
        )
    except (ValueError, OSError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 2

    print(json.dumps(asdict(summary), indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
