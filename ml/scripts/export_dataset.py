"""Exports one CSV row per detected stroke, ready to be labelled by a coach.

Run from ml/:
  .venv/bin/python -m scripts.export_dataset --videos path/to/folder
  .venv/bin/python -m scripts.export_dataset --sessions

--videos runs the analysis pipeline on every MP4/MOV in the folder (nothing is
added to the session history). --sessions reads the saved sessions and takes
the newest analysis of each recording, since the same clip is often analysed
several times.

Exporting again to the same file keeps the labels already filled in.
"""

from __future__ import annotations

import argparse
import hashlib
import sqlite3
import sys
from pathlib import Path
from typing import Any

ML_DIR = Path(__file__).resolve().parent.parent
# Lets the file run directly (scripts/export_dataset.py) as well as with -m.
sys.path.insert(0, str(ML_DIR))

from api.main import DATA_DIR, MODEL_PATH, RACKET_MODEL_PATH, analysis_response, stored_result
from blackboard import AnalysisConfig, ControllerError, analyze_video
from pose_pipeline.video_io import SUPPORTED_EXTENSIONS
from sessions import SessionStore
from stroke_analysis.dataset import COACH_LABELS, carry_labels, read_rows, stroke_rows, write_rows


def file_id(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as file:
        while chunk := file.read(1024 * 1024):
            digest.update(chunk)
    return f"file-{digest.hexdigest()[:12]}"


def recording_id(result: dict[str, Any]) -> str:
    """Saved sessions do not keep the file, so a recording is recognised by its
    size, length, frame count and frame rate."""
    video = result["video"]
    key = "|".join(str(video[name]) for name in ("width", "height", "frames", "fps", "duration_ms"))
    return f"session-{hashlib.sha256(key.encode()).hexdigest()[:12]}"


def rows_from_videos(folder: Path, stroke_type: str, hand: str) -> list[dict[str, Any]]:
    paths = sorted(p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in SUPPORTED_EXTENSIONS)
    rows: list[dict[str, Any]] = []
    seen: set[str] = set()
    for path in paths:
        video_id = file_id(path)
        if video_id in seen:
            print(f"{path.name}: same file as an earlier one, skipped")
            continue
        seen.add(video_id)
        config = AnalysisConfig(model_path=MODEL_PATH, racket_model_path=RACKET_MODEL_PATH,
                                stroke_type=stroke_type, dominant_hand=hand)  # type: ignore[arg-type]
        try:
            board = analyze_video(path, config)
        except ControllerError as error:
            print(f"{path.name}: could not be analysed ({error})", file=sys.stderr)
            continue
        found = stroke_rows(stored_result(analysis_response(board, 0.0)), video_id, path.name, stroke_type)
        print(f"{path.name}: {len(found)} strokes")
        rows += found
    return rows


def rows_from_sessions(store: SessionStore) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    seen: set[str] = set()
    for session in store.list():  # newest first
        video_id = recording_id(session.result)
        if video_id in seen:
            continue
        seen.add(video_id)
        found = stroke_rows(session.result, video_id, session.id, session.stroke_type)
        print(f"session {session.id[:8]} ({session.created_at[:10]}): {len(found)} strokes")
        rows += found
    return rows


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Export per-stroke features to CSV for labelling.")
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--videos", type=Path, metavar="FOLDER", help="folder with MP4/MOV files")
    source.add_argument("--sessions", action="store_true", help="use the saved session history")
    parser.add_argument("--output", type=Path, help="CSV file (default: output/dataset_<source>.csv)")
    parser.add_argument("--stroke-type", choices=("forehand", "backhand", "serve"), default="forehand",
                        help="stroke type of every video in the folder")
    parser.add_argument("--left-handed", action="store_true", help="every player in the folder is left-handed")
    args = parser.parse_args(argv)

    output = args.output or ML_DIR / "output" / f"dataset_{'sessions' if args.sessions else 'videos'}.csv"
    # Read first: a broken label file must stop the export before the slow part.
    previous = read_rows(output) if output.is_file() else []

    if args.sessions:
        database = DATA_DIR / "sessions.sqlite3"
        if not database.is_file():
            parser.error(f"no session history at {database}")
        store = SessionStore(database)
        try:
            rows = rows_from_sessions(store)
        finally:
            store.close()
    else:
        if not args.videos.is_dir():
            parser.error(f"not a folder: {args.videos}")
        if not MODEL_PATH.is_file():
            parser.error(f"pose model missing: {MODEL_PATH}")
        rows = rows_from_videos(args.videos, args.stroke_type, "left" if args.left_handed else "right")

    unmatched = carry_labels(rows, previous)
    if unmatched:
        # Never drop manual work silently: keep those rows at the end of the file.
        rows += unmatched
        print(f"{len(unmatched)} labelled strokes were not found again; their old rows were kept.", file=sys.stderr)
    if not rows:
        print("No strokes found, nothing was written.", file=sys.stderr)
        return 1
    write_rows(output, rows)
    labelled = sum(1 for row in rows if row["coach_label"])
    videos = len({row["video_id"] for row in rows})
    print(f"\n{len(rows)} strokes from {videos} videos written to {output} ({labelled} labelled)")
    print(f"Fill in coach_label with one of: {', '.join(COACH_LABELS)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
