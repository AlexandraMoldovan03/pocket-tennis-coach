"""CSV export with one row per detected swing."""

from __future__ import annotations

import csv
from pathlib import Path

from .metrics import SwingMetrics

COLUMNS = [
    "swing", "start_frame", "impact_frame", "end_frame", "start_ms", "impact_ms",
    "forward_swing_ms", "follow_through_ms", "peak_wrist_speed_mps_est",
    "elbow_angle_at_impact_deg", "min_right_knee_angle_deg",
    "shoulder_hip_separation_at_impact_deg", "max_shoulder_hip_separation_deg",
]


def _value(value: float | None, digits: int = 1) -> str:
    return "" if value is None else f"{value:.{digits}f}"


def write_swings_csv(path: Path, metrics: list[SwingMetrics]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(COLUMNS)
        for item in metrics:
            swing = item.swing
            writer.writerow([
                swing.number, swing.start_frame, swing.impact_frame, swing.end_frame,
                _value(item.start_ms), _value(item.impact_ms),
                _value(item.forward_swing_ms), _value(item.follow_through_ms),
                _value(swing.peak_speed_mps, 2),
                _value(item.elbow_angle_at_impact_deg),
                _value(item.min_right_knee_angle_deg),
                _value(item.shoulder_hip_separation_at_impact_deg),
                _value(item.max_shoulder_hip_separation_deg),
            ])
