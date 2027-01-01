"""Manual labels for the true contact frame, used to measure the estimate.

The person labelling must not see where the algorithm put the contact, or the
labels would lean towards it. So the frames shown are not centred on the
estimate: the window is shifted by an amount that differs per stroke but stays
the same when the page is made again.
"""

from __future__ import annotations

import hashlib

import numpy as np

# Shown on each side of the shifted centre.
HALF_WINDOW_MS = 250.0
MAX_SHIFT_MS = 100.0
# At 120 fps every frame would be 60 images per stroke; 60 fps steps are shown
# first and the label is then at most half a step (about 8 ms) off.
MAX_SHOWN_FPS = 60.0


def window_frames(times_ms: np.ndarray, contact_ms: float, key: str) -> list[int]:
    """Frame indices to show for one stroke. `key` identifies the stroke."""
    fraction = int(hashlib.sha256(key.encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
    centre = contact_ms + (2 * fraction - 1) * MAX_SHIFT_MS
    step = max(1, round(1000.0 / float(np.median(np.diff(times_ms))) / MAX_SHOWN_FPS))
    inside = np.flatnonzero(np.abs(times_ms - centre) <= HALF_WINDOW_MS)
    return [int(i) for i in inside[::step]]


def crop_box(points: np.ndarray, width: int, height: int) -> tuple[int, int, int, int]:
    """A square around the player with room for the racket and the ball.
    `points` are pixel positions of the visible body landmarks."""
    low, high = points.min(axis=0), points.max(axis=0)
    centre = (low + high) / 2
    side = int(min(max(high - low) * 1.9, width, height))
    x0 = int(np.clip(centre[0] - side / 2, 0, width - side))
    y0 = int(np.clip(centre[1] - side / 2, 0, height - side))
    return x0, y0, x0 + side, y0 + side
