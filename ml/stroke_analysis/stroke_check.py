"""Checks whether each detected stroke looks like a real, well-timed forehand.

Strokes are detected from the racket-wrist speed, and contact is estimated as
its peak. Checked against the frames of one 120 fps session, that estimate was
right for most forehands but failed in two ways the wrist alone cannot reveal:

- the wrist was hidden behind the body during the swing, so the detected peak
  was a later movement (contact estimated far too late);
- a fast arm movement that was not a stroke (lifting the racket) was counted.

In that session the racket rose clearly from low to high around the estimated
contact in every real forehand and in neither wrong case. A low rise is not
evidence against a stroke, though: in a 30 fps, 352p session, 7 of 20 real
forehands rose little because the racket's lowest point was not detected. So
each stroke gets a status instead of a corrected contact, and only positive
evidence or missing data is reported:

- "confirmed": the racket rose at least MIN_CONFIRMED_RISE_BH body heights;
- "wrist_hidden": the wrist was not visible for a long stretch just before the
  estimated contact (the real swing may have been missed);
- "not_confirmed": the racket was tracked but did not rise enough (neutral);
- "unknown": the racket was found in too few frames to tell.

MIN_CONFIRMED_RISE_BH is a heuristic from one session (6 real forehands rose
0.85-1.30 body heights, the 2 wrong cases 0.24-0.40), measured in the image
plane, so it depends on the camera angle. It has not been validated.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal

import numpy as np

from .landmarks import LandmarkSeries
from .racket import StrokeRacket
from .swings import RIGHT_WRIST, Swing

StrokeStatus = Literal["confirmed", "wrist_hidden", "not_confirmed", "unknown"]

MIN_CONFIRMED_RISE_BH = 0.6
HIDDEN_SEARCH_MS = 1000.0  # how far before the estimated contact to look
MIN_HIDDEN_RUN_MS = 150.0  # a shorter loss is ordinary motion blur
VISIBILITY_THRESHOLD = 0.5


@dataclass(frozen=True)
class StrokeCheck:
    number: int
    status: StrokeStatus
    rise_bh: float | None
    longest_hidden_ms: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "number": self.number,
            "status": self.status,
            "rise_bh": None if self.rise_bh is None else round(self.rise_bh, 3),
            "longest_hidden_ms": round(self.longest_hidden_ms, 1),
        }


def longest_hidden_ms(series: LandmarkSeries, swing: Swing, wrist: int = RIGHT_WRIST) -> float:
    """Longest run of frames with the wrist not visible in the HIDDEN_SEARCH_MS
    before the estimated contact."""
    times = series.timestamps_ms
    contact = times[swing.impact_frame]
    longest, run_start = 0.0, None
    for f in range(swing.impact_frame + 1):
        if times[f] < contact - HIDDEN_SEARCH_MS:
            continue
        hidden = series.visibility[f, wrist] < VISIBILITY_THRESHOLD and f < swing.impact_frame
        if hidden and run_start is None:
            run_start = f
        elif not hidden and run_start is not None:
            longest = max(longest, float(times[f] - times[run_start]))
            run_start = None
    return longest


def check_stroke(
    swing: Swing, racket: StrokeRacket | None, series: LandmarkSeries, wrist: int = RIGHT_WRIST
) -> StrokeCheck:
    hidden = longest_hidden_ms(series, swing, wrist)
    rise = racket.rise_bh if racket is not None else None
    if hidden >= MIN_HIDDEN_RUN_MS:
        status: StrokeStatus = "wrist_hidden"
    elif rise is None:
        status = "unknown"
    elif rise >= MIN_CONFIRMED_RISE_BH:
        status = "confirmed"
    else:
        status = "not_confirmed"
    return StrokeCheck(swing.number, status, rise, hidden)


def check_strokes(
    swings: list[Swing], racket: list[StrokeRacket], series: LandmarkSeries, wrist: int = RIGHT_WRIST
) -> list[StrokeCheck]:
    by_number = {item.number: item for item in racket}
    return [check_stroke(s, by_number.get(s.number), series, wrist) for s in swings]
