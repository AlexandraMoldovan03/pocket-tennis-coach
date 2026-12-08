"""Racket position around contact, from a general-purpose object detector.

EfficientDet-Lite2 (COCO class "tennis racket") gives a box per frame. The box
attached to the player's racket hand is kept, and the racket tip is estimated
as the box corner farthest from that wrist. Two values are measured per stroke:

- tip drop: how far the tip is below the wrist at its lowest point in the
  BEFORE_MS before contact (positive = tip below the wrist);
- low-to-high rise: how much higher the tip is shortly after contact than at
  that lowest point (positive = the path goes from low to high).

Both are in body heights, in image coordinates, so they depend on the camera
angle (most reliable from the side). Contact is still the peak wrist speed:
the ball is not tracked. The racket is often blurred at contact, so only the
frames before and after it are used, and a value is reported only when enough
frames had a racket.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Iterable

import cv2
import numpy as np

from pose_pipeline.video_io import VideoReader

from .landmarks import LandmarkSeries
from .swings import RIGHT_WRIST, Swing

L_HIP, R_HIP = 23, 24
# Search window around the estimated contact. 400 ms covers the drop of the
# forward swing; a longer window reached the ready position, where the racket
# can simply hang down. (The detected swing start was tried as the limit, but
# at 120 fps it is often only 20-40 ms before contact and cut off the drop.)
BEFORE_MS = 400.0
AFTER_MS = 250.0
# Frames this close to contact are skipped for the "lowest tip" search: the
# racket is fastest and most often blurred there.
CONTACT_GAP_MS = 30.0
MAX_SAMPLE_FPS = 60.0
MIN_SCORE = 0.4
# A racket box must touch the racket hand: its closest point within this
# distance of the wrist (body heights). Rejects rackets of other players.
MAX_WRIST_DISTANCE = 0.45
MIN_FRAMES_BEFORE = 3
MIN_FRAMES_AFTER = 2
VISIBILITY_THRESHOLD = 0.5
MIN_VISIBLE_POINTS = 8

Box = tuple[float, float, float, float]  # x0, y0, x1, y1 in pixels


@dataclass(frozen=True)
class RacketSample:
    frame_index: int
    offset_ms: float  # relative to the estimated contact
    box: Box
    score: float
    tip: tuple[float, float]  # pixels
    wrist: tuple[float, float]  # pixels
    body_px: float


@dataclass(frozen=True)
class StrokeRacket:
    number: int
    frames_checked: int
    samples: list[RacketSample] = field(repr=False)
    # None when there were too few racket detections to measure it.
    tip_drop_bh: float | None = None
    lowest_tip_offset_ms: float | None = None
    rise_bh: float | None = None

    @property
    def frames_found(self) -> int:
        return len(self.samples)

    def to_dict(self) -> dict[str, Any]:
        def rounded(value: float | None, digits: int) -> float | None:
            return None if value is None else round(value, digits)

        return {
            "number": self.number,
            "frames_checked": self.frames_checked,
            "frames_found": self.frames_found,
            "tip_drop_bh": rounded(self.tip_drop_bh, 3),
            "lowest_tip_offset_ms": rounded(self.lowest_tip_offset_ms, 1),
            "rise_bh": rounded(self.rise_bh, 3),
        }


def body_height_px(series: LandmarkSeries, frame: int, height: int) -> float | None:
    visible = series.visibility[frame] >= VISIBILITY_THRESHOLD
    if visible.sum() < MIN_VISIBLE_POINTS:
        return None
    ys = series.image[frame, visible, 1] * height
    return float(ys.max() - ys.min()) or None


def _distance_to_box(point: tuple[float, float], box: Box) -> float:
    x, y = point
    x0, y0, x1, y1 = box
    dx = max(x0 - x, 0.0, x - x1)
    dy = max(y0 - y, 0.0, y - y1)
    return float(np.hypot(dx, dy))


def select_racket(
    detections: Iterable[tuple[Box, float]], wrist: tuple[float, float], body_px: float
) -> tuple[Box, float] | None:
    """The detection touching the racket hand; the closest one if several do."""
    best = None
    for box, score in detections:
        if score < MIN_SCORE:
            continue
        distance = _distance_to_box(wrist, box) / body_px
        if distance <= MAX_WRIST_DISTANCE and (best is None or distance < best[0]):
            best = (distance, box, score)
    return None if best is None else (best[1], best[2])


def racket_tip(box: Box, wrist: tuple[float, float]) -> tuple[float, float]:
    """Estimate: the box corner farthest from the wrist."""
    x0, y0, x1, y1 = box
    corners = [(x0, y0), (x1, y0), (x0, y1), (x1, y1)]
    return max(corners, key=lambda c: (c[0] - wrist[0]) ** 2 + (c[1] - wrist[1]) ** 2)


def measure_stroke(
    number: int, frames_checked: int, samples: list[RacketSample], earliest_ms: float = -BEFORE_MS
) -> StrokeRacket:
    """Tip drop and low-to-high rise from the samples of one stroke; the lowest
    tip is searched from `earliest_ms` (relative to contact) on."""
    before = [s for s in samples if earliest_ms <= s.offset_ms <= -CONTACT_GAP_MS]
    after = [s for s in samples if s.offset_ms >= CONTACT_GAP_MS]
    tip_drop = lowest_offset = rise = None
    if len(before) >= MIN_FRAMES_BEFORE:
        # Image y points down: the lowest tip has the largest y.
        lowest = max(before, key=lambda s: s.tip[1])
        tip_drop = (lowest.tip[1] - lowest.wrist[1]) / lowest.body_px
        lowest_offset = lowest.offset_ms
        if len(after) >= MIN_FRAMES_AFTER:
            highest = min(after, key=lambda s: s.tip[1])
            rise = float((lowest.tip[1] - highest.tip[1]) / np.median([lowest.body_px, highest.body_px]))
    return StrokeRacket(number, frames_checked, samples, tip_drop, lowest_offset, rise)


class RacketDetector:
    """MediaPipe Object Detector restricted to the COCO "tennis racket" class."""

    def __init__(self, model_path: Path) -> None:
        from mediapipe.tasks.python import BaseOptions, vision

        if not model_path.is_file():
            raise FileNotFoundError(f"Racket detection model not found: {model_path}")
        self._detector = vision.ObjectDetector.create_from_options(vision.ObjectDetectorOptions(
            base_options=BaseOptions(model_asset_path=str(model_path)),
            score_threshold=MIN_SCORE,
            category_allowlist=["tennis racket"],
            max_results=5,
        ))

    def __enter__(self) -> RacketDetector:
        return self

    def __exit__(self, *_: object) -> None:
        self._detector.close()

    def detect(self, image_bgr: np.ndarray, roi: Box) -> list[tuple[Box, float]]:
        """Detections inside roi (searching a crop around the player finds a
        small racket more often), returned in full-frame pixels."""
        import mediapipe as mp

        height, width = image_bgr.shape[:2]
        x0, y0 = max(int(roi[0]), 0), max(int(roi[1]), 0)
        x1, y1 = min(int(roi[2]), width), min(int(roi[3]), height)
        if x1 - x0 < 16 or y1 - y0 < 16:
            return []
        crop = cv2.cvtColor(np.ascontiguousarray(image_bgr[y0:y1, x0:x1]), cv2.COLOR_BGR2RGB)
        result = self._detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=crop))
        out = []
        for detection in result.detections:
            b = detection.bounding_box
            box = (x0 + b.origin_x, y0 + b.origin_y, x0 + b.origin_x + b.width, y0 + b.origin_y + b.height)
            out.append((tuple(float(v) for v in box), float(detection.categories[0].score)))
        return out


def player_roi(series: LandmarkSeries, frame: int, width: int, height: int, body_px: float) -> Box | None:
    hips = series.image[frame, [L_HIP, R_HIP]]
    if np.isnan(hips).any():
        return None
    hx, hy = hips.mean(axis=0) * [width, height]
    return (hx - 1.2 * body_px, hy - 1.3 * body_px, hx + 1.2 * body_px, hy + 0.8 * body_px)


def sample_frames(times: np.ndarray, swing: Swing, fps: float) -> list[int]:
    contact = times[swing.impact_frame]
    step = max(1, round(fps / MAX_SAMPLE_FPS))
    frames = [f for f in range(len(times)) if contact - BEFORE_MS <= times[f] <= contact + AFTER_MS]
    # Keep the contact frame on the sampling grid.
    return [f for f in frames if (f - swing.impact_frame) % step == 0]


def track_racket(
    video_path: Path,
    raw: LandmarkSeries,
    swings: list[Swing],
    model_path: Path,
    wrist: int = RIGHT_WRIST,
) -> list[StrokeRacket]:
    """Reads the video once and measures the racket around every stroke."""
    times = raw.timestamps_ms
    if len(times) < 2 or not swings:
        return []
    fps = 1000.0 / float(np.median(np.diff(times)))
    wanted: dict[int, list[Swing]] = {}
    checked: dict[int, int] = {}
    for swing in swings:
        frames = sample_frames(times, swing, fps)
        checked[swing.number] = len(frames)
        for f in frames:
            wanted.setdefault(f, []).append(swing)

    samples: dict[int, list[RacketSample]] = {s.number: [] for s in swings}
    if wanted:
        with VideoReader(video_path) as reader, RacketDetector(model_path) as detector:
            width, height = reader.info.width, reader.info.height
            last = max(wanted)
            for frame in reader.frames():
                if frame.index > last:
                    break
                if frame.index not in wanted or raw.visibility[frame.index, wrist] < VISIBILITY_THRESHOLD:
                    continue
                body = body_height_px(raw, frame.index, height)
                if body is None:
                    continue
                roi = player_roi(raw, frame.index, width, height, body)
                if roi is None:
                    continue
                wrist_px = tuple(float(v) for v in raw.image[frame.index, wrist] * [width, height])
                chosen = select_racket(detector.detect(frame.image_bgr, roi), wrist_px, body)
                if chosen is None:
                    continue
                box, score = chosen
                for swing in wanted[frame.index]:
                    samples[swing.number].append(RacketSample(
                        frame.index, float(times[frame.index] - times[swing.impact_frame]), box, score,
                        racket_tip(box, wrist_px), wrist_px, body))

    return [measure_stroke(s.number, checked[s.number], samples[s.number]) for s in swings]
