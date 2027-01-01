"""Swing detection from the speed of the racket-hand wrist."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .landmarks import LandmarkSeries

RIGHT_WRIST = 16
LEFT_WRIST = 15

MIN_SEPARATION_S = 1.0  # two swings cannot peak closer than this
MAX_HALF_WINDOW_S = 1.5  # a swing extends at most this far around its peak
# A peak must stand out from typical movement: median + k * MAD of the speed.
PEAK_MAD_FACTOR = 4.0
# Floor so random jitter in a mostly still clip is never reported as a swing.
MIN_PEAK_SPEED_MPS = 2.0
# The swing starts/ends where speed drops below this fraction of its peak.
BOUNDARY_FRACTION = 0.25


@dataclass(frozen=True)
class Swing:
    number: int
    start_frame: int
    # Peak wrist speed here; `contact.locate_contacts` moves it to the sound of
    # the hit when that is clear. The ball is not tracked.
    impact_frame: int
    end_frame: int
    peak_speed_mps: float
    # False when the boundary search ran into missing pose data (or the edge
    # of the video): the real start / end is not known, so durations measured
    # from it would be too short.
    start_observed: bool = True
    end_observed: bool = True


def wrist_speed(series: LandmarkSeries, wrist: int) -> np.ndarray:
    """Wrist speed relative to the hips, in model-estimated metres per second.
    World coordinates are hip-centred, so camera motion and cuts mostly cancel."""
    positions = series.world[:, wrist]
    seconds = np.diff(series.timestamps_ms) / 1000.0
    speed = np.linalg.norm(np.diff(positions, axis=0), axis=1) / seconds
    return np.append(speed, np.nan)  # speed[i] covers frame i → i + 1


def detect_swings(series: LandmarkSeries, wrist: int = RIGHT_WRIST) -> tuple[list[Swing], float]:
    """Returns the detected swings and the peak threshold that was used."""
    speed = wrist_speed(series, wrist)
    valid = speed[~np.isnan(speed)]
    if valid.size == 0:
        return [], float("nan")
    median = float(np.median(valid))
    mad = float(np.median(np.abs(valid - median)))
    threshold = max(median + PEAK_MAD_FACTOR * mad, MIN_PEAK_SPEED_MPS)

    fps = 1000.0 / float(np.median(np.diff(series.timestamps_ms)))
    separation = max(1, round(MIN_SEPARATION_S * fps))
    half_window = round(MAX_HALF_WINDOW_S * fps)

    # Greedy non-maximum suppression: take the fastest frames first.
    candidates = [i for i in np.argsort(np.nan_to_num(speed, nan=-1.0))[::-1] if speed[i] > threshold]
    peaks: list[int] = []
    for index in candidates:
        if all(abs(index - peak) >= separation for peak in peaks):
            peaks.append(int(index))
    peaks.sort()

    swings = []
    for number, peak in enumerate(peaks, start=1):
        boundary = speed[peak] * BOUNDARY_FRACTION
        start = peak
        first = max(0, peak - half_window)
        while start > first and speed[start - 1] > boundary:
            start -= 1
        start_observed = start > 0 and not (start > first and np.isnan(speed[start - 1]))
        end = peak
        last = min(series.frame_count - 1, peak + half_window)
        while end < last and not np.isnan(speed[end + 1]) and speed[end + 1] > boundary:
            end += 1
        end_observed = end < series.frame_count - 2 and not (end < last and np.isnan(speed[end + 1]))
        swings.append(Swing(number, start, peak, end, float(speed[peak]), start_observed, end_observed))
    return swings, threshold


def phase_at(swing: Swing, frame: int) -> str | None:
    if frame < swing.start_frame or frame > swing.end_frame:
        return None
    if frame < swing.impact_frame:
        return "forward swing"
    if frame == swing.impact_frame:
        return "impact"
    return "follow-through"
