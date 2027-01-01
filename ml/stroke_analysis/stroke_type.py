"""Forehand, backhand or neither, from how the racket arm turns around the body.

Seen from above, the racket hand travels around the shoulders in one direction
for a forehand and in the other for a backhand. The turn is summed over a short
window around the contact, in MediaPipe's 3D body coordinates, so it does not
depend on where the camera stands. Landmarks of left-handed players are mirrored
before they get here (see `handedness`), so the sign means the same for both.

Measured on three clips (right-handed players, 28 detected movements): the 25
forehands turned by +127° to +182°, the 3 movements without a hit by -31° to
+18°. The thresholds were chosen on those same clips. They contain NO backhand:
that side is the mirrored rule and has not been checked on a real one.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal

import numpy as np

from .landmarks import LandmarkSeries
from .swings import RIGHT_WRIST, Swing

StrokeKind = Literal["forehand", "backhand", "unclassified"]

NOSE, LEFT_SHOULDER, RIGHT_SHOULDER = 0, 11, 12

BEFORE_MS, AFTER_MS = 250.0, 150.0
MIN_TURN_DEG = 75.0  # about midway between the two measured groups
# A wrist this far above the nose at contact is a serve or a smash, whose arm
# path seen from above says nothing about forehand or backhand.
OVERHEAD_M = 0.15
# With more of the window missing, part of the turn would be a guess.
MIN_WINDOW_SEEN = 0.7


@dataclass(frozen=True)
class StrokeTurn:
    number: int
    kind: StrokeKind
    arm_turn_deg: float | None  # positive = forehand direction; None when not seen


def classify_strokes(strokes: list[Swing], series: LandmarkSeries, wrist: int = RIGHT_WRIST) -> list[StrokeTurn]:
    world, times = series.world, series.timestamps_ms
    shoulders = (world[:, LEFT_SHOULDER] + world[:, RIGHT_SHOULDER]) / 2
    arm = world[:, wrist] - shoulders
    angle = np.arctan2(arm[:, 2], arm[:, 0])  # around the vertical axis
    above_nose = world[:, NOSE, 1] - world[:, wrist, 1]  # world y points down

    results = []
    for stroke in strokes:
        contact = times[stroke.impact_frame]
        window = angle[(times >= contact - BEFORE_MS) & (times <= contact + AFTER_MS)]
        seen = window[~np.isnan(window)]
        if len(seen) < 3 or len(seen) < MIN_WINDOW_SEEN * len(window):
            results.append(StrokeTurn(stroke.number, "unclassified", None))
            continue
        unwrapped = np.unwrap(seen)
        turn = float(np.degrees(unwrapped[-1] - unwrapped[0]))
        overhead = above_nose[stroke.impact_frame] > OVERHEAD_M  # False when NaN
        kind: StrokeKind = "unclassified"
        if not overhead and abs(turn) >= MIN_TURN_DEG:
            kind = "forehand" if turn > 0 else "backhand"
        results.append(StrokeTurn(stroke.number, kind, turn))
    return results


def forehand_swings(result: dict[str, Any]) -> list[dict[str, Any]]:
    """The swings of a stored result that medians may be taken over. Sessions
    saved before strokes were classified have no kind and keep all of them."""
    return [swing for swing in result["swings"] if swing.get("stroke_kind") in (None, "forehand")]
