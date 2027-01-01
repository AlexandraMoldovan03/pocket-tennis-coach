"""The whole movement of a stroke on a fixed time grid, for training a model.

The scalar metrics describe a few moments of a forehand. Faults such as leaning
back, or opening the body too early, need the movement itself, so every stroke
keeps all body landmarks from before the backswing to after the follow-through.
Every stroke gets the same number of steps, whatever the frame rate. Times with
no video or no visible body stay NaN and are never filled in.
"""

from __future__ import annotations

import numpy as np

from .landmarks import NUM_LANDMARKS, LandmarkSeries
from .racket import StrokeRacket

STEP_MS = 20.0
OFFSETS_MS = np.arange(-1200.0, 800.0 + STEP_MS, STEP_MS)  # from the estimated contact


def _resample(times: np.ndarray, values: np.ndarray, at: np.ndarray) -> np.ndarray:
    """Linear interpolation; a NaN neighbour or a time outside the video gives NaN."""
    flat = values.reshape(len(times), -1)
    columns = [np.interp(at, times, column, left=np.nan, right=np.nan) for column in flat.T]
    return np.stack(columns, axis=1).reshape(len(at), *values.shape[1:]).astype(np.float32)


def stroke_movement(series: LandmarkSeries, contact_ms: float, size: tuple[int, int],
                    racket: StrokeRacket | None, left_handed: bool = False) -> dict[str, np.ndarray]:
    """`size` is the (width, height) of the video. Image positions are in frame
    heights on both axes, so angles in the picture are not distorted. For a
    left-handed player `series` already holds the mirrored 3D body; the image
    positions are mirrored here too, so every stroke looks right-handed."""
    width, height = size
    at = contact_ms + OFFSETS_MS
    image = series.image[:, :, :2] * np.array([width / height, 1.0])
    tip = np.full((len(at), 2), np.nan, np.float32)
    for sample in racket.samples if racket else []:
        step = int(np.argmin(np.abs(OFFSETS_MS - sample.offset_ms)))
        if abs(OFFSETS_MS[step] - sample.offset_ms) <= STEP_MS / 2:
            tip[step] = (sample.tip[0] / height, sample.tip[1] / height)
    if left_handed:
        image = image * (-1.0, 1.0) + (width / height, 0.0)
        tip = (tip * (-1.0, 1.0) + (width / height, 0.0)).astype(np.float32)
    movement = {
        "world": _resample(series.timestamps_ms, series.world, at),  # metres, hip-centred
        "image": _resample(series.timestamps_ms, image, at),
        "visibility": _resample(series.timestamps_ms, series.visibility, at),
        "racket_tip": tip,
    }
    assert movement["world"].shape == (len(at), NUM_LANDMARKS, 3)
    return movement
