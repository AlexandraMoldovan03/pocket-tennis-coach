"""The 2D skeleton the app draws over the user's own video.

These are the raw MediaPipe image landmarks, not the smoothed world landmarks
the metrics use: the overlay shows what the pose model actually detected in each
frame, including its mistakes. Points below MIN_VISIBILITY are left out, so a
hidden arm shows as missing rather than as a guess.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np

from .landmarks import MIN_VISIBILITY, LandmarkSeries

# MediaPipe ids: nose, shoulders, elbows, wrists, hips, knees, ankles.
TRACK_LANDMARKS = (0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28)
# The app interpolates between frames, so 60 per second looks smooth even in
# slow motion while keeping the response small (about 250 kB for 30 s).
MAX_TRACK_FPS = 60.0
DECIMALS = 4


@dataclass(frozen=True)
class PoseTrack:
    landmarks: tuple[int, ...]
    t_ms: list[float]
    # One row per frame: x0, y0, x1, y1, … in TRACK_LANDMARKS order, as a
    # fraction of the frame width / height; None where the point is not visible.
    points: list[list[float | None]]

    def to_dict(self) -> dict[str, Any]:
        return {"landmarks": list(self.landmarks), "t_ms": self.t_ms, "points": self.points}


def _sample_indices(timestamps_ms: np.ndarray, max_fps: float) -> list[int]:
    """Keeps a frame only once at least 1/max_fps has passed since the last kept one."""
    step = 1000.0 / max_fps
    kept: list[int] = []
    next_ms = -np.inf
    for index, t in enumerate(timestamps_ms):
        # The small tolerance stops a 120 fps clip from keeping every third frame
        # when timestamps fall a hair short of the step.
        if t >= next_ms - 0.5:
            kept.append(index)
            next_ms = t + step
    return kept


def build_pose_track(series: LandmarkSeries, max_fps: float = MAX_TRACK_FPS) -> PoseTrack:
    ids = list(TRACK_LANDMARKS)
    rows: list[list[float | None]] = []
    times: list[float] = []
    for frame in _sample_indices(series.timestamps_ms, max_fps):
        row: list[float | None] = []
        for landmark in ids:
            x, y = series.image[frame, landmark]
            visible = series.visibility[frame, landmark] >= MIN_VISIBILITY
            if visible and np.isfinite(x) and np.isfinite(y):
                row += [round(float(x), DECIMALS), round(float(y), DECIMALS)]
            else:
                row += [None, None]
        rows.append(row)
        times.append(round(float(series.timestamps_ms[frame]), 1))
    return PoseTrack(TRACK_LANDMARKS, times, rows)
