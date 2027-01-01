"""A left-handed player must get the same values as their mirror image."""

from __future__ import annotations

import unittest

import numpy as np

from blackboard import AnalysisConfig, analyze_pose_frames
from blackboard.sources import FeedbackGenerator
from blackboard.sources.pose_estimator import series_from_frame_poses
from stroke_analysis.handedness import _SWAP, for_racket_hand
from stroke_analysis.landmarks import LandmarkSeries
from stroke_analysis.stroke_type import StrokeTurn
from tests.synthetic import synthetic_frame_poses


def mirrored(series: LandmarkSeries) -> LandmarkSeries:
    """What MediaPipe would return for the horizontally flipped video."""
    image = series.image[:, _SWAP].copy()
    image[..., 0] = 1 - image[..., 0]
    return LandmarkSeries(series.timestamps_ms, series.world[:, _SWAP] * np.array([-1.0, 1.0, 1.0]),
                          image, series.visibility[:, _SWAP])


class HandednessTest(unittest.TestCase):
    def setUp(self) -> None:
        self.series = series_from_frame_poses(synthetic_frame_poses())

    def test_swap_pairs(self) -> None:
        self.assertEqual([_SWAP[i] for i in (0, 11, 14, 16, 23, 26, 28, 32)], [0, 12, 13, 15, 24, 25, 27, 31])
        self.assertTrue(np.array_equal(_SWAP[_SWAP], np.arange(33)))

    def test_right_hand_is_unchanged(self) -> None:
        self.assertIs(for_racket_hand(self.series, "right"), self.series)

    def test_mirrored_player_gets_the_same_analysis(self) -> None:
        right = analyze_pose_frames(self.series, AnalysisConfig())
        left = analyze_pose_frames(mirrored(self.series), AnalysisConfig(dominant_hand="left"))
        self.assertEqual(right.metrics, left.metrics)
        self.assertEqual(right.camera_view.view, left.camera_view.view)
        self.assertAlmostEqual(right.camera_view.torso_yaw_deg, left.camera_view.torso_yaw_deg)
        if right.camera_view.near_side is not None:
            self.assertNotEqual(right.camera_view.near_side, left.camera_view.near_side)

    def test_knee_message_names_the_racket_side(self) -> None:
        left = analyze_pose_frames(mirrored(self.series), AnalysisConfig(dominant_hand="left"))
        # The synthetic hand slides sideways, which is not a forehand.
        left.stroke_turns = [StrokeTurn(m.swing.number, "forehand", 150.0) for m in left.metrics]
        feedback = FeedbackGenerator().contribute(left)["feedback"]
        knee = next(item for item in feedback if item.id.startswith("knee_bend"))
        self.assertIn("left knee", knee.message)


if __name__ == "__main__":
    unittest.main()
