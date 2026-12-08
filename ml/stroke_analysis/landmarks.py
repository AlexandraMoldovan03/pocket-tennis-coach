"""Loading and cleaning per-frame landmark series."""

from __future__ import annotations

import csv
import warnings
from dataclasses import dataclass
from pathlib import Path

import numpy as np

NUM_LANDMARKS = 33
MIN_VISIBILITY = 0.5
# Defined in time, not frames, so that 30 fps and 120 fps videos are cleaned
# the same way. At 30 fps they equal the original 6-frame gap and 5-frame window.
MAX_GAP_MS = 200.0  # longer gaps stay missing
SMOOTHING_WINDOW_MS = 5 * 1000.0 / 30.0  # ~167 ms
# Short median filter applied before the moving average. It removes isolated
# jumps of a landmark (one or a few frames where the model loses a fast,
# blurred limb), which an average would spread into a false speed peak. A
# median keeps steady motion unchanged, so real speed peaks are preserved.
SPIKE_FILTER_MS = 60.0


@dataclass(frozen=True)
class LandmarkSeries:
    timestamps_ms: np.ndarray  # (frames,)
    world: np.ndarray  # (frames, 33, 3) metres, hip-centred, NaN when missing
    image: np.ndarray  # (frames, 33, 2) normalised image coordinates
    visibility: np.ndarray  # (frames, 33)

    @property
    def frame_count(self) -> int:
        return len(self.timestamps_ms)


def load_landmarks(path: Path) -> LandmarkSeries:
    with path.open(newline="", encoding="utf-8") as file:
        rows = list(csv.DictReader(file))
    if not rows:
        raise ValueError(f"Landmark CSV is empty: {path}")

    frame_count = max(int(row["frame_index"]) for row in rows) + 1
    timestamps = np.full(frame_count, np.nan)
    world = np.full((frame_count, NUM_LANDMARKS, 3), np.nan)
    image = np.full((frame_count, NUM_LANDMARKS, 2), np.nan)
    visibility = np.zeros((frame_count, NUM_LANDMARKS))

    for row in rows:
        frame = int(row["frame_index"])
        timestamps[frame] = float(row["timestamp_ms"])
        if row["pose_detected"] != "1":
            continue
        landmark = int(row["landmark_id"])
        image[frame, landmark] = (float(row["x"]), float(row["y"]))
        visibility[frame, landmark] = float(row["visibility"] or 0)
        if row["world_x"]:
            world[frame, landmark] = (
                float(row["world_x"]), float(row["world_y"]), float(row["world_z"]),
            )

    if np.isnan(timestamps).any():
        raise ValueError("Landmark CSV skips frame indices; re-run pose_pipeline.")
    return LandmarkSeries(timestamps, world, image, visibility)


def _fill_short_gaps(values: np.ndarray, max_gap: int) -> np.ndarray:
    """Linearly interpolates NaN runs no longer than `max_gap` frames."""
    filled = values.copy()
    missing = np.isnan(values)
    if missing.all() or not missing.any():
        return filled
    valid_indices = np.flatnonzero(~missing)
    interpolated = np.interp(np.arange(len(values)), valid_indices, values[valid_indices])

    run_start = None
    for index, is_missing in enumerate(np.append(missing, False)):
        if is_missing and run_start is None:
            run_start = index
        elif not is_missing and run_start is not None:
            inside = run_start > 0 and index < len(values)
            if inside and index - run_start <= max_gap:
                filled[run_start:index] = interpolated[run_start:index]
            run_start = None
    return filled


def _moving_average(values: np.ndarray, window: int) -> np.ndarray:
    """Centred moving average that ignores NaN and keeps missing frames missing."""
    valid = ~np.isnan(values)
    kernel = np.ones(window)
    sums = np.convolve(np.where(valid, values, 0.0), kernel, mode="same")
    counts = np.convolve(valid.astype(float), kernel, mode="same")
    with np.errstate(invalid="ignore", divide="ignore"):
        smoothed = sums / counts
    smoothed[~valid] = np.nan
    return smoothed


def _moving_median(values: np.ndarray, window: int) -> np.ndarray:
    """Centred median that ignores NaN and keeps missing frames missing."""
    if window <= 1 or len(values) < window:
        return values.copy()
    half = window // 2
    padded = np.concatenate([np.full(half, np.nan), values, np.full(half, np.nan)])
    windows = np.lib.stride_tricks.sliding_window_view(padded, window)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", category=RuntimeWarning)  # all-NaN windows
        filtered = np.nanmedian(windows, axis=1)
    filtered[np.isnan(values)] = np.nan
    return filtered


def _frame_ms(timestamps_ms: np.ndarray) -> float:
    steps = np.diff(timestamps_ms)
    steps = steps[np.isfinite(steps) & (steps > 0)]
    return float(np.median(steps)) if steps.size else 1000.0 / 30.0


def _odd(frames: float) -> int:
    window = max(1, round(frames))
    return window + 1 if window % 2 == 0 else window


def spike_window(timestamps_ms: np.ndarray) -> int:
    """Median-filter window in frames: 3 at 30 fps, 7 at 120 fps."""
    return _odd(SPIKE_FILTER_MS / _frame_ms(timestamps_ms))


def frame_windows(timestamps_ms: np.ndarray) -> tuple[int, int]:
    """(max gap, smoothing window) in frames for this frame rate.

    The smoothing window is odd so the moving average stays centred.
    """
    frame_ms = _frame_ms(timestamps_ms)
    return max(1, round(MAX_GAP_MS / frame_ms)), _odd(SMOOTHING_WINDOW_MS / frame_ms)


def clean(series: LandmarkSeries) -> LandmarkSeries:
    """Drops low-visibility points, bridges short gaps, removes isolated jumps
    and smooths jitter."""
    world = series.world.copy()
    world[series.visibility < MIN_VISIBILITY] = np.nan
    max_gap, window = frame_windows(series.timestamps_ms)
    spike = spike_window(series.timestamps_ms)
    for landmark in range(NUM_LANDMARKS):
        for axis in range(3):
            column = _fill_short_gaps(world[:, landmark, axis], max_gap)
            world[:, landmark, axis] = _moving_average(_moving_median(column, spike), window)
    return LandmarkSeries(series.timestamps_ms, world, series.image, series.visibility)
