"""Regression: the blackboard pipeline must reproduce the Checkpoint 6/7 results.

1. Precomputed landmarks: old CSV path (`stroke_analysis.analyze_landmarks`) vs
   `blackboard.analyze_pose_frames`, on synthetic data. Always runs.
2. Raw video: old path (`pose_pipeline.process_video` → CSV → analysis) vs
   `blackboard.analyze_video`. Needs a real video with a person, so it runs only
   when PTC_REGRESSION_VIDEO points to one (personal videos are not committed).
"""

import os
import tempfile
import unittest
from pathlib import Path

from blackboard import AnalysisConfig, analyze_pose_frames, analyze_video
from pose_pipeline import process_video
from pose_pipeline.export import LandmarkCsvWriter
from stroke_analysis import analyze_landmarks
from stroke_analysis.landmarks import load_landmarks
from tests.synthetic import synthetic_frame_poses

MODEL_PATH = Path(__file__).resolve().parent.parent / "models" / "pose_landmarker_full.task"
ANGLE_TOLERANCE_DEG = 1.0
SPEED_TOLERANCE_MPS = 0.05
TIME_TOLERANCE_MS = 1.0


class RegressionMixin:
    def assert_equivalent(self, old_metrics, board) -> None:
        self.assertEqual(len(board.metrics), len(old_metrics))
        for old, new in zip(old_metrics, board.metrics):
            self.assertEqual(new.swing.impact_frame, old.swing.impact_frame)
            self.assertAlmostEqual(new.swing.peak_speed_mps, old.swing.peak_speed_mps,
                                   delta=SPEED_TOLERANCE_MPS)
            self.assertAlmostEqual(new.impact_ms, old.impact_ms, delta=TIME_TOLERANCE_MS)
            for field in ("elbow_angle_at_impact_deg", "min_right_knee_angle_deg",
                          "shoulder_hip_separation_at_impact_deg", "max_shoulder_hip_separation_deg"):
                old_value, new_value = getattr(old, field), getattr(new, field)
                if old_value is None or new_value is None:
                    self.assertEqual(old_value, new_value, field)
                else:
                    self.assertAlmostEqual(new_value, old_value, delta=ANGLE_TOLERANCE_DEG, msg=field)


class PrecomputedLandmarksRegressionTest(RegressionMixin, unittest.TestCase):
    def test_csv_path_matches_blackboard(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            csv_path = Path(directory) / "clip_landmarks.csv"
            with LandmarkCsvWriter(csv_path) as writer:
                for pose in synthetic_frame_poses():
                    writer.write(pose)
            _, old_metrics = analyze_landmarks(csv_path, Path(directory))
            board = analyze_pose_frames(load_landmarks(csv_path), AnalysisConfig())
        self.assertEqual(len(old_metrics), 3)
        self.assert_equivalent(old_metrics, board)


@unittest.skipUnless(os.environ.get("PTC_REGRESSION_VIDEO"), "set PTC_REGRESSION_VIDEO to a real video")
class VideoRegressionTest(RegressionMixin, unittest.TestCase):
    def test_video_path_matches_blackboard(self) -> None:
        video = Path(os.environ["PTC_REGRESSION_VIDEO"])
        with tempfile.TemporaryDirectory() as directory:
            pose = process_video(video, Path(directory), MODEL_PATH)
            _, old_metrics = analyze_landmarks(Path(pose.output_csv_path), Path(directory))
        board = analyze_video(video, AnalysisConfig(model_path=MODEL_PATH, use_audio=False))
        self.assertEqual(board.video_metadata.frames, pose.frames_processed)
        self.assertEqual(board.video_metadata.frames_with_pose, pose.frames_with_pose)
        self.assert_equivalent(old_metrics, board)


if __name__ == "__main__":
    unittest.main()
