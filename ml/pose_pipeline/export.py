"""CSV export of per-frame landmarks."""

from __future__ import annotations

import csv
from pathlib import Path
from typing import TextIO

from .pose_estimator import FramePose

COLUMNS = [
    "frame_index", "timestamp_ms", "pose_detected", "landmark_id", "landmark_name",
    "x", "y", "z", "visibility", "presence", "world_x", "world_y", "world_z",
]


def _value(value: float | None) -> str:
    return "" if value is None else f"{value:.6f}"


class LandmarkCsvWriter:
    """One row per landmark; frames without a detection get a single row with
    `pose_detected=0` so every processed frame appears in the file."""

    def __init__(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        self._file: TextIO = path.open("w", newline="", encoding="utf-8")
        self._writer = csv.writer(self._file)
        self._writer.writerow(COLUMNS)

    def write(self, pose: FramePose) -> None:
        timestamp = f"{pose.timestamp_ms:.3f}"
        if not pose.detected:
            self._writer.writerow([pose.frame_index, timestamp, 0] + [""] * (len(COLUMNS) - 3))
            return
        for landmark in pose.landmarks:
            self._writer.writerow([
                pose.frame_index, timestamp, 1, landmark.id, landmark.name,
                _value(landmark.x), _value(landmark.y), _value(landmark.z),
                _value(landmark.visibility), _value(landmark.presence),
                _value(landmark.world_x), _value(landmark.world_y), _value(landmark.world_z),
            ])

    def close(self) -> None:
        self._file.close()

    def __enter__(self) -> LandmarkCsvWriter:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()
