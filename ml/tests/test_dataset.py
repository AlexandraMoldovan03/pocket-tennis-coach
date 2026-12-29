"""Dataset export: rows, duplicate recordings and manual labels."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from scripts.export_dataset import rows_from_sessions
from sessions import SessionStore
from stroke_analysis.dataset import FIELDNAMES, carry_labels, read_rows, stroke_rows, write_rows


def result(impacts: tuple[float, ...] = (1000.0, 4000.0), frames: int = 300, racket: bool = True) -> dict:
    numbers = range(1, len(impacts) + 1)
    return {
        "video": {"width": 1080, "height": 1920, "fps": 120.0, "frames": frames, "duration_ms": 5000.0},
        "swings": [{
            "number": n, "impact_ms": impact, "forward_swing_ms": None, "follow_through_ms": 300.0,
            "peak_wrist_speed_mps_est": 5.0, "elbow_angle_at_impact_deg": 140.0,
            "min_right_knee_angle_deg": 0.0, "shoulder_hip_separation_at_impact_deg": 10.0,
            "max_shoulder_hip_separation_deg": 30.0,
        } for n, impact in zip(numbers, impacts)],
        "camera_view": {"view": "side", "torso_yaw_deg": 90.0},
        "racket": [{"number": n, "frames_checked": 40, "frames_found": 30, "tip_drop_bh": 0.2, "rise_bh": 0.9}
                   for n in numbers] if racket else [],
        "stroke_checks": [{"number": n, "status": "confirmed", "rise_bh": 0.9, "longest_hidden_ms": 0.0}
                          for n in numbers] if racket else [],
    }


class DatasetRowsTest(unittest.TestCase):
    def test_row_has_every_column_and_an_empty_label(self) -> None:
        row = stroke_rows(result(), "v", "clip.mov", "forehand")[0]
        self.assertEqual(list(row), FIELDNAMES)
        self.assertEqual(row["racket_detection_rate"], 0.75)
        self.assertEqual(row["confidence_level"], "high")
        self.assertEqual(row["dominant_hand"], "right")
        self.assertIsNone(row["coach_label"])

    def test_missing_values_are_empty_and_zero_is_kept(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "out" / "dataset.csv"
            write_rows(path, stroke_rows(result(racket=False), "v", "clip.mov", "forehand"))
            row = read_rows(path)[0]
        for column in ("forward_swing_ms", "racket_rise_bh", "racket_detection_rate", "confidence_score",
                       "verification_status", "coach_label"):
            self.assertEqual(row[column], "", column)
        self.assertEqual(row["min_knee_angle_deg"], "0.0")


class LabelsTest(unittest.TestCase):
    def test_labels_follow_the_contact_not_the_number(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "dataset.csv"
            old = stroke_rows(result(), "v", "clip.mov", "forehand")
            old[1]["coach_label"] = "good"
            write_rows(path, old)
            # The new analysis finds one more stroke in front, so numbers shift.
            new = stroke_rows(result((500.0, 1000.0, 4010.0)), "v", "clip.mov", "forehand")
            self.assertEqual(carry_labels(new, read_rows(path)), [])
        self.assertEqual([row["coach_label"] for row in new], [None, None, "good"])

    def test_lost_strokes_and_other_videos_are_returned(self) -> None:
        old = [{"video_id": "v", "contact_ms": "9000", "coach_label": "needs_work"},
               {"video_id": "other", "contact_ms": "1000", "coach_label": "good"},
               {"video_id": "v", "contact_ms": "1000", "coach_label": " "}]
        new = stroke_rows(result(), "v", "clip.mov", "forehand")
        self.assertEqual(carry_labels(new, old), old[:2])


class SessionExportTest(unittest.TestCase):
    def test_one_analysis_per_recording(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            store = SessionStore(Path(directory) / "sessions.sqlite3")
            for stored in (result((1000.0,)), result(), result(frames=999)):
                store.add("forehand", stored)
            rows = rows_from_sessions(store)
            store.close()
        self.assertEqual(len(rows), 4)  # the newest of the repeated clip, and the other clip
        self.assertEqual(len({row["video_id"] for row in rows}), 2)


if __name__ == "__main__":
    unittest.main()
