"""Key moments of a stroke and small still images of them.

Each stroke gets the same five moments, so strokes from different sessions (or
players) can be laid out side by side. Each image is a crop around the player,
scaled by body height so players filmed from different distances appear at a
similar size, with the detected skeleton drawn on top.

The impact moment comes from `contact` (sound of the hit, else peak wrist speed).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import cv2
import numpy as np

from pose_pipeline.drawing import CONNECTIONS, LINE_COLOR, POINT_COLOR
from pose_pipeline.video_io import VideoReader

from .landmarks import LandmarkSeries
from .metrics import _shoulder_hip_separation
from .swings import RIGHT_WRIST, Swing

MOMENTS = ("racket_back", "forward_start", "pre_contact", "contact", "finish")
MOMENT_LABELS = {
    "racket_back": "Racket back",
    "forward_start": "Swing start",
    "pre_contact": "Before contact",
    "contact": "Contact (est.)",
    "finish": "Finish",
}
PRE_CONTACT_MS = 100.0
# Detected stroke windows cover only the fast part of the swing, so the
# preparation and the finish are searched in wider windows around contact.
PREPARATION_WINDOW_MS = (1200.0, 150.0)  # from 1.2 s to 0.15 s before contact
FINISH_WINDOW_MS = 800.0  # up to 0.8 s after contact

# Output image: portrait, 4:5, sharp enough for a phone grid cell.
OUTPUT_WIDTH = 320
OUTPUT_HEIGHT = 400
# Crop height in body heights; the width follows from the 4:5 aspect.
CROP_BODY_HEIGHTS = 1.5
JPEG_QUALITY = 85
VISIBILITY_THRESHOLD = 0.5
MIN_VISIBLE_POINTS = 8


@dataclass(frozen=True)
class KeyMoment:
    moment: str
    frame_index: int
    offset_ms: float  # relative to the estimated contact; negative before it


@dataclass(frozen=True)
class StrokeKeyFrames:
    number: int
    moments: list[KeyMoment]
    # JPEG bytes per moment; moments without a usable pose have no image.
    images: dict[str, bytes] = field(default_factory=dict, repr=False)

    def to_dict(self) -> dict[str, Any]:
        """Metadata only; the images are stored as files."""
        return {
            "number": self.number,
            "moments": [
                {
                    "moment": m.moment,
                    "label": MOMENT_LABELS[m.moment],
                    "frame_index": m.frame_index,
                    "offset_ms": round(m.offset_ms, 1),
                    "has_image": m.moment in self.images,
                }
                for m in self.moments
            ],
        }


def _frames_between(times: np.ndarray, start_ms: float, end_ms: float, low: int, high: int) -> list[int]:
    return [f for f in range(low, high + 1) if start_ms <= times[f] <= end_ms]


def key_moments(
    series: LandmarkSeries,
    swing: Swing,
    wrist: int = RIGHT_WRIST,
    bounds: tuple[int, int] | None = None,
) -> list[KeyMoment]:
    """The five moments of one stroke, in time order (smoothed series).

    - racket back: largest shoulder–hip separation in the preparation window;
    - swing start: start of the detected stroke (wrist starts to accelerate);
    - before contact: PRE_CONTACT_MS before the estimated contact;
    - contact: the impact frame of the stroke (an estimate, the ball is not tracked);
    - finish: highest racket-wrist position after contact.
    `bounds` (first, last frame) keeps the search away from neighbouring strokes.
    """
    times = series.timestamps_ms
    low, high = bounds or (0, series.frame_count - 1)
    start, impact = swing.start_frame, swing.impact_frame
    contact_ms = times[impact]

    window = _frames_between(times, contact_ms - PREPARATION_WINDOW_MS[0], contact_ms - PREPARATION_WINDOW_MS[1],
                             low, impact)
    separations = [(_shoulder_hip_separation(series.world[f]), f) for f in window]
    present = [(value, f) for value, f in separations if value is not None]
    racket_back = max(present)[1] if present else min(window, default=start)
    racket_back = min(racket_back, start)

    before = [f for f in range(low, impact) if times[f] <= contact_ms - PRE_CONTACT_MS]
    pre_contact = max(before[-1] if before else start, start)

    after = _frames_between(times, contact_ms, contact_ms + FINISH_WINDOW_MS, impact, high)
    # World y points down, so the highest wrist has the smallest y.
    heights = [(series.world[f, wrist, 1], f) for f in after if not np.isnan(series.world[f, wrist, 1])]
    finish = min(heights)[1] if heights else swing.end_frame
    finish = max(finish, impact)

    frames = {
        "racket_back": racket_back,
        "forward_start": start,
        "pre_contact": pre_contact,
        "contact": impact,
        "finish": finish,
    }
    return [KeyMoment(name, int(frames[name]), float(times[frames[name]] - contact_ms)) for name in MOMENTS]


def _visible_points(series: LandmarkSeries, frame: int, width: int, height: int) -> np.ndarray | None:
    visible = series.visibility[frame] >= VISIBILITY_THRESHOLD
    if visible.sum() < MIN_VISIBLE_POINTS:
        return None
    return series.image[frame, visible] * [width, height]


def crop_box(
    series: LandmarkSeries, frames: list[int], width: int, height: int
) -> tuple[float, float, float, float] | None:
    """One box (x0, y0, x1, y1) for all moments of a stroke, so the player keeps
    the same position and scale along the row. It may extend past the frame."""
    centres, heights = [], []
    for frame in frames:
        points = _visible_points(series, frame, width, height)
        if points is None:
            continue
        low, high = points.min(axis=0), points.max(axis=0)
        centres.append((low + high) / 2)
        heights.append(high[1] - low[1])
    if not heights:
        return None
    centre = np.median(centres, axis=0)
    crop_height = float(np.median(heights)) * CROP_BODY_HEIGHTS
    crop_width = crop_height * OUTPUT_WIDTH / OUTPUT_HEIGHT
    return (
        float(centre[0] - crop_width / 2),
        float(centre[1] - crop_height / 2),
        float(centre[0] + crop_width / 2),
        float(centre[1] + crop_height / 2),
    )


def render_moment(
    image_bgr: np.ndarray, series: LandmarkSeries, frame: int, box: tuple[float, float, float, float]
) -> bytes:
    """Crops (padding with black outside the frame), resizes and draws the skeleton."""
    height, width = image_bgr.shape[:2]
    x0, y0, x1, y1 = box
    scale = OUTPUT_WIDTH / (x1 - x0)
    # Affine map from the frame to the output image; areas outside the frame stay black.
    matrix = np.array([[scale, 0, -x0 * scale], [0, scale, -y0 * scale]], dtype=np.float64)
    tile = cv2.warpAffine(image_bgr, matrix, (OUTPUT_WIDTH, OUTPUT_HEIGHT),
                          flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0))

    points: dict[int, tuple[int, int]] = {}
    for landmark in range(series.image.shape[1]):
        if series.visibility[frame, landmark] < VISIBILITY_THRESHOLD:
            continue
        x, y = series.image[frame, landmark] * [width, height]
        points[landmark] = (round((x - x0) * scale), round((y - y0) * scale))
    for start, end in CONNECTIONS:
        if start in points and end in points:
            cv2.line(tile, points[start], points[end], LINE_COLOR, 2, cv2.LINE_AA)
    for point in points.values():
        cv2.circle(tile, point, 3, POINT_COLOR, -1, cv2.LINE_AA)

    ok, encoded = cv2.imencode(".jpg", tile, [cv2.IMWRITE_JPEG_QUALITY, JPEG_QUALITY])
    if not ok:
        raise ValueError("Could not encode a key frame as JPEG")
    return encoded.tobytes()


def extract_key_frames(
    video_path: Path,
    raw: LandmarkSeries,
    smoothed: LandmarkSeries,
    swings: list[Swing],
    wrist: int = RIGHT_WRIST,
) -> list[StrokeKeyFrames]:
    """Reads the video once more and renders the key moments of every stroke.

    Moments come from the smoothed series; the drawn skeleton is the raw pose of
    that frame, so it matches the image exactly.
    """
    ordered = sorted(swings, key=lambda s: s.impact_frame)
    moments = {}
    for index, swing in enumerate(ordered):
        low = ordered[index - 1].impact_frame + 1 if index > 0 else 0
        high = ordered[index + 1].impact_frame - 1 if index + 1 < len(ordered) else smoothed.frame_count - 1
        moments[swing.number] = key_moments(smoothed, swing, wrist, (low, high))
    wanted: dict[int, list[tuple[int, str]]] = {}
    for number, items in moments.items():
        for item in items:
            wanted.setdefault(item.frame_index, []).append((number, item.moment))

    images: dict[int, dict[str, bytes]] = {number: {} for number in moments}
    boxes: dict[int, tuple[float, float, float, float] | None] = {}
    if wanted:
        with VideoReader(video_path) as reader:
            width, height = reader.info.width, reader.info.height
            for number, items in moments.items():
                boxes[number] = crop_box(raw, [m.frame_index for m in items], width, height)
            last = max(wanted)
            for frame in reader.frames():
                if frame.index > last:
                    break
                for number, moment in wanted.get(frame.index, []):
                    box = boxes[number]
                    if box is None or _visible_points(raw, frame.index, width, height) is None:
                        continue
                    images[number][moment] = render_moment(frame.image_bgr, raw, frame.index, box)

    return [StrokeKeyFrames(number, moments[number], images[number]) for number in moments]
