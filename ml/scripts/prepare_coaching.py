"""Makes the local page where a coach says what to fix in every stroke.

Run from ml/:
  .venv/bin/python scripts/prepare_coaching.py --videos path/to/folder

Every video is analysed once; running again with more videos only adds the new
ones. For each stroke it saves a short clip for the page, the measurements and
the whole body movement, which is what a model will learn from. Use
--left-handed in a separate run for the videos of left-handed players.

The page does not show what the app thinks of a stroke, so it cannot influence
the coach. Everything stays in output/coach/. It holds videos of the players:
do not share it.
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
from concurrent.futures import ProcessPoolExecutor
from fractions import Fraction
from pathlib import Path

import numpy as np

ML_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ML_DIR))

from pose_pipeline.video_io import SUPPORTED_EXTENSIONS, VideoReader
from scripts.export_dataset import file_id
from stroke_analysis.coach_faults import page_vocabulary
from stroke_analysis.dataset import read_rows, stroke_rows, write_rows
from stroke_analysis.landmarks import LandmarkSeries
from stroke_analysis.movement import OFFSETS_MS, stroke_movement

OUTPUT = ML_DIR / "output" / "coach"
BEFORE_MS, AFTER_MS = 1500.0, 1000.0
CLIP_PX = 640  # longest side
# Room around the body for the racket and the ball, in body heights.
MARGIN = 0.35


def clip_box(series: LandmarkSeries, inside: np.ndarray, width: int, height: int) -> tuple[int, int, int, int]:
    """The part of the picture that holds the player during the whole clip."""
    points = series.image[inside][series.visibility[inside] >= 0.5] * (width, height)
    if len(points) == 0:
        return 0, 0, width, height
    # Percentiles: one badly placed landmark must not zoom the clip out.
    low, high = np.percentile(points, 1, axis=0), np.percentile(points, 99, axis=0)
    margin = MARGIN * (high[1] - low[1])
    x0, y0 = np.clip(low - margin, 0, (width - 2, height - 2)).astype(int)
    x1, y1 = np.clip(high + margin, (x0 + 2, y0 + 2), (width, height)).astype(int)
    return int(x0), int(y0), int(x1), int(y1)


class ClipWriter:
    """H.264 for the browser. OpenCV's own encoder makes files it cannot play."""

    def __init__(self, path: Path, box: tuple[int, int, int, int], fps: float) -> None:
        import av

        self._box = box
        x0, y0, x1, y1 = box
        scale = min(1.0, CLIP_PX / max(x1 - x0, y1 - y0))
        self._size = (max(2, round((x1 - x0) * scale / 2) * 2), max(2, round((y1 - y0) * scale / 2) * 2))
        self._file = av.open(str(path), "w", options={"movflags": "+faststart"})
        self._stream = self._file.add_stream("libx264", rate=Fraction(fps).limit_denominator(1001))
        self._stream.width, self._stream.height = self._size
        self._stream.pix_fmt = "yuv420p"
        # Key frames close together make stepping frame by frame quick.
        self._stream.options = {"crf": "23", "preset": "veryfast", "g": "8"}

    def write(self, image: np.ndarray) -> None:
        import av
        import cv2

        x0, y0, x1, y1 = self._box
        small = cv2.resize(image[y0:y1, x0:x1], self._size, interpolation=cv2.INTER_AREA)
        self._file.mux(self._stream.encode(av.VideoFrame.from_ndarray(small, format="bgr24")))

    def close(self) -> None:
        self._file.mux(self._stream.encode())
        self._file.close()


def write_clips(video: Path, series: LandmarkSeries, contacts: dict[int, float], folder: Path) -> None:
    times = series.timestamps_ms
    with VideoReader(video) as reader:
        info = reader.info
        windows = {n: (times >= c - BEFORE_MS) & (times <= c + AFTER_MS) for n, c in contacts.items()}
        open_clips: dict[int, ClipWriter] = {}
        for frame in reader.frames():
            for number, window in windows.items():
                wanted = frame.index < len(window) and window[frame.index]
                if wanted:
                    if number not in open_clips:
                        box = clip_box(series, window, info.width, info.height)
                        open_clips[number] = ClipWriter(folder / f"stroke_{number}.mp4", box, info.fps)
                    open_clips[number].write(frame.image_bgr)
                elif number in open_clips:
                    open_clips.pop(number).close()
        for clip in open_clips.values():
            clip.close()


def prepare(video: Path, video_id: str, hand: str, output: Path) -> int:
    """Analyses one video into its own folder; returns the number of strokes."""
    from api.main import MODEL_PATH, RACKET_MODEL_PATH, analysis_response, stored_result
    from blackboard import AnalysisConfig, analyze_video

    board = analyze_video(video, AnalysisConfig(model_path=MODEL_PATH, racket_model_path=RACKET_MODEL_PATH,
                                                dominant_hand=hand))  # type: ignore[arg-type]
    assert board.pose_frames is not None and board.smoothed_pose is not None and board.video_metadata is not None
    rows = stroke_rows(stored_result(analysis_response(board, 0.0)), video_id, video.name, "")
    # Finished folders only: an interrupted run must not look complete.
    temporary, final = output / f".{video_id}", output / video_id
    shutil.rmtree(temporary, ignore_errors=True)
    temporary.mkdir(parents=True)
    write_rows(temporary / "strokes.csv", rows)
    if rows:
        contacts = {int(row["stroke_number"]): float(row["contact_ms"]) for row in rows}
        write_clips(video, board.pose_frames, contacts, temporary)
        size = (board.video_metadata.width or 1, board.video_metadata.height or 1)
        racket = {item.number: item for item in board.racket or []}
        moves = [stroke_movement(board.smoothed_pose, contact, size, racket.get(number), hand == "left")
                 for number, contact in contacts.items()]
        np.savez_compressed(temporary / "movement.npz", stroke_number=list(contacts), offsets_ms=OFFSETS_MS,
                            **{key: np.stack([move[key] for move in moves]) for key in moves[0]})
    temporary.rename(final)
    return len(rows)


def make_page(output: Path) -> int:
    """Rebuilds the page from every prepared video; returns the number of strokes."""
    strokes = [{
        "video_id": row["video_id"], "source": row["source"], "stroke_number": int(row["stroke_number"]),
        "contact_ms": float(row["contact_ms"]), "fps": float(row["video_fps"]),
        "clip": f"videos/{table.parent.name}/stroke_{row['stroke_number']}.mp4",
    } for table in sorted(output.glob("videos/file-*/strokes.csv")) for row in read_rows(table)]
    if strokes:
        # "<" is escaped so a file name can never close the script element.
        data = json.dumps({"strokes": strokes, "vocabulary": page_vocabulary()}, ensure_ascii=False)
        template = Path(__file__).with_name("coach_page.html").read_text(encoding="utf-8")
        page = template.replace("__DATA__", data.replace("<", "\\u003c"))
        (output / "index.html").write_text(page, encoding="utf-8")
    return len(strokes)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Make a page where a coach labels every stroke.")
    parser.add_argument("--videos", type=Path, required=True, metavar="FOLDER")
    parser.add_argument("--left-handed", action="store_true", help="every player in the folder is left-handed")
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args(argv)
    if not args.videos.is_dir():
        parser.error(f"not a folder: {args.videos}")

    videos = args.output / "videos"
    paths: dict[str, Path] = {}
    for path in sorted(args.videos.iterdir()):
        if path.is_file() and path.suffix.lower() in SUPPORTED_EXTENSIONS:
            paths.setdefault(file_id(path), path)
    new = {video_id: path for video_id, path in paths.items() if not (videos / video_id).is_dir()}
    print(f"{len(paths)} videos, {len(new)} new", flush=True)
    failed = 0
    with ProcessPoolExecutor(max_workers=2) as pool:
        jobs = {path: pool.submit(prepare, path, video_id, "left" if args.left_handed else "right", videos)
                for video_id, path in new.items()}
        for path, job in jobs.items():
            try:
                print(f"{path.name}: {job.result()} strokes", flush=True)
            except Exception as error:  # noqa: BLE001 - one bad video must not stop the others
                failed += 1
                print(f"{path.name}: could not be prepared ({error})", file=sys.stderr)
    count = make_page(args.output)
    if not count:
        print("No strokes found, so there is no page.", file=sys.stderr)
        return 1
    print(f"{count} strokes ready: {args.output / 'index.html'}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
