"""Per-swing biomechanical metrics computed from 3D world landmarks."""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from .contact import UNCERTAINTY_MS
from .landmarks import LandmarkSeries
from .swings import Swing

LEFT_SHOULDER, RIGHT_SHOULDER = 11, 12
RIGHT_ELBOW, RIGHT_WRIST = 14, 16
LEFT_HIP, RIGHT_HIP = 23, 24
RIGHT_KNEE, RIGHT_ANKLE = 26, 28


@dataclass(frozen=True)
class SwingMetrics:
    swing: Swing
    start_ms: float
    impact_ms: float
    # None when the stroke boundary fell in missing pose data (see Swing).
    forward_swing_ms: float | None
    follow_through_ms: float | None
    elbow_angle_at_impact_deg: float | None
    min_right_knee_angle_deg: float | None
    shoulder_hip_separation_at_impact_deg: float | None
    max_shoulder_hip_separation_deg: float | None
    # Smallest and largest value within the time the contact may really have
    # been. Covers the timing only, not the error of the pose model itself.
    elbow_angle_range_deg: tuple[float, float] | None = None
    shoulder_hip_separation_range_deg: tuple[float, float] | None = None


def _joint_angle(a: np.ndarray, b: np.ndarray, c: np.ndarray) -> float | None:
    """Angle ABC in degrees, or None when a point is missing."""
    if np.isnan(a).any() or np.isnan(b).any() or np.isnan(c).any():
        return None
    first, second = a - b, c - b
    norm = np.linalg.norm(first) * np.linalg.norm(second)
    if norm == 0:
        return None
    return math.degrees(math.acos(float(np.clip(np.dot(first, second) / norm, -1.0, 1.0))))


def _shoulder_hip_separation(frame: np.ndarray) -> float | None:
    """Angle between the shoulder line and hip line seen from above (x-z plane)."""
    shoulders = frame[RIGHT_SHOULDER] - frame[LEFT_SHOULDER]
    hips = frame[RIGHT_HIP] - frame[LEFT_HIP]
    if np.isnan(shoulders).any() or np.isnan(hips).any():
        return None
    difference = math.atan2(shoulders[2], shoulders[0]) - math.atan2(hips[2], hips[0])
    return abs(math.degrees(math.atan2(math.sin(difference), math.cos(difference))))


def _max_or_none(values: list[float | None]) -> float | None:
    present = [value for value in values if value is not None]
    return max(present) if present else None


def _min_or_none(values: list[float | None]) -> float | None:
    present = [value for value in values if value is not None]
    return min(present) if present else None


def _range_or_none(values: list[float | None]) -> tuple[float, float] | None:
    present = [value for value in values if value is not None]
    return (min(present), max(present)) if present else None


def _elbow_angle(frame: np.ndarray) -> float | None:
    return _joint_angle(frame[RIGHT_SHOULDER], frame[RIGHT_ELBOW], frame[RIGHT_WRIST])


def compute_metrics(
    series: LandmarkSeries, swing: Swing, contact_uncertainty_ms: tuple[float, float] = UNCERTAINTY_MS["motion"]
) -> SwingMetrics:
    world = series.world
    times = series.timestamps_ms
    impact = world[swing.impact_frame]
    frames = range(swing.start_frame, swing.end_frame + 1)
    before_ms, after_ms = contact_uncertainty_ms
    offsets = times - times[swing.impact_frame]
    # At least the neighbouring frames: the contact can fall between two frames.
    around = [f for f in range(series.frame_count)
              if -before_ms <= offsets[f] <= after_ms or abs(f - swing.impact_frame) <= 1]
    elbow, separation = _elbow_angle(impact), _shoulder_hip_separation(impact)
    forward_swing = range(swing.start_frame, swing.impact_frame + 1)

    return SwingMetrics(
        swing=swing,
        start_ms=float(times[swing.start_frame]),
        impact_ms=float(times[swing.impact_frame]),
        forward_swing_ms=(float(times[swing.impact_frame] - times[swing.start_frame])
                          if swing.start_observed else None),
        follow_through_ms=(float(times[swing.end_frame] - times[swing.impact_frame])
                           if swing.end_observed else None),
        elbow_angle_at_impact_deg=elbow,
        min_right_knee_angle_deg=_min_or_none([
            _joint_angle(world[f, RIGHT_HIP], world[f, RIGHT_KNEE], world[f, RIGHT_ANKLE])
            for f in forward_swing
        ]),
        shoulder_hip_separation_at_impact_deg=separation,
        max_shoulder_hip_separation_deg=_max_or_none(
            [_shoulder_hip_separation(world[f]) for f in frames]),
        elbow_angle_range_deg=(None if elbow is None else
                               _range_or_none([_elbow_angle(world[f]) for f in around])),
        shoulder_hip_separation_range_deg=(None if separation is None else
                                           _range_or_none([_shoulder_hip_separation(world[f]) for f in around])),
    )
