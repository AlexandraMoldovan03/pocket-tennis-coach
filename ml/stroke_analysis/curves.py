"""Per-stroke kinematic curves: how body angles evolve through a stroke.

The scalar metrics describe single moments (impact, a minimum, a maximum).
Comparing a stroke with a reference needs the whole movement, so each stroke
keeps one value per frame for a few channels, from swing start to swing end.
Angles use the same 3D world landmarks and definitions as `metrics.py`.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np

from .landmarks import LandmarkSeries
from .metrics import (
    RIGHT_ANKLE,
    RIGHT_ELBOW,
    RIGHT_HIP,
    RIGHT_KNEE,
    RIGHT_SHOULDER,
    RIGHT_WRIST,
    _joint_angle,
    _shoulder_hip_separation,
)
from .swings import Swing, wrist_speed

# Channel name → (label, unit). Angles drive the alignment; the wrist speed is
# compared after alignment only (see reference.py).
CHANNELS: dict[str, tuple[str, str]] = {
    "elbow_deg": ("Elbow angle", "deg"),
    "knee_deg": ("Knee angle", "deg"),
    "separation_deg": ("Shoulder–hip separation", "deg"),
    "wrist_speed_mps": ("Wrist speed", "m/s"),
}
ANGLE_CHANNELS = ("elbow_deg", "knee_deg", "separation_deg")


@dataclass(frozen=True)
class StrokeCurve:
    number: int
    impact_index: int  # index of the impact frame inside the curve
    t_ms: list[float]  # time relative to impact (negative before impact)
    channels: dict[str, list[float | None]]

    @property
    def length(self) -> int:
        return len(self.t_ms)

    def to_dict(self) -> dict[str, Any]:
        return {"number": self.number, "impact_index": self.impact_index,
                "t_ms": self.t_ms, "channels": self.channels}

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> StrokeCurve:
        return cls(int(data["number"]), int(data["impact_index"]),
                   [float(value) for value in data["t_ms"]],
                   {key: list(values) for key, values in data["channels"].items()})


def _rounded(value: float | None, digits: int) -> float | None:
    if value is None or not np.isfinite(value):
        return None
    return round(float(value), digits)


def stroke_curve(series: LandmarkSeries, swing: Swing, wrist: int = RIGHT_WRIST) -> StrokeCurve:
    world = series.world
    frames = range(swing.start_frame, swing.end_frame + 1)
    speed = wrist_speed(series, wrist)
    impact_time = float(series.timestamps_ms[swing.impact_frame])
    return StrokeCurve(
        number=swing.number,
        impact_index=swing.impact_frame - swing.start_frame,
        t_ms=[round(float(series.timestamps_ms[f]) - impact_time, 1) for f in frames],
        channels={
            "elbow_deg": [_rounded(_joint_angle(world[f, RIGHT_SHOULDER], world[f, RIGHT_ELBOW],
                                                world[f, RIGHT_WRIST]), 1) for f in frames],
            "knee_deg": [_rounded(_joint_angle(world[f, RIGHT_HIP], world[f, RIGHT_KNEE],
                                               world[f, RIGHT_ANKLE]), 1) for f in frames],
            "separation_deg": [_rounded(_shoulder_hip_separation(world[f]), 1) for f in frames],
            "wrist_speed_mps": [_rounded(speed[f], 2) for f in frames],
        },
    )
