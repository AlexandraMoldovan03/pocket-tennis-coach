"""Left-handed players, analysed by the right-handed pipeline.

Every metric is defined for the right arm and right knee. Instead of a second
set of definitions, the landmarks of a left-handed player are relabelled so the
racket hand is always "right":

- left and right landmarks swap places (image, world and visibility);
- world x is negated, so the 3D body is the mirror image of the player. That
  keeps the direction the player faces, which a label swap alone would reverse.

Image coordinates keep their place in the picture, because the racket tracker
and the skeleton overlay look them up in the original frames.
"""

from __future__ import annotations

from typing import Literal

import numpy as np

from .landmarks import NUM_LANDMARKS, LandmarkSeries

Hand = Literal["right", "left"]

# MediaPipe's left/right landmark pairs; the nose (0) has no counterpart.
_PAIRS = [(1, 4), (2, 5), (3, 6), (7, 8), (9, 10), *((i, i + 1) for i in range(11, 33, 2))]
_SWAP = np.arange(NUM_LANDMARKS)
for _left, _right in _PAIRS:
    _SWAP[_left], _SWAP[_right] = _right, _left


def for_racket_hand(series: LandmarkSeries, hand: Hand) -> LandmarkSeries:
    """The series with the racket hand on the "right" landmarks."""
    if hand == "right":
        return series
    return LandmarkSeries(
        series.timestamps_ms,
        series.world[:, _SWAP] * np.array([-1.0, 1.0, 1.0]),
        series.image[:, _SWAP],
        series.visibility[:, _SWAP],
    )
