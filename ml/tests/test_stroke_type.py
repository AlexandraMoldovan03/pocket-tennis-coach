"""Stroke classification on an arm turned by hand. The turn is exact here, so
these tests check the rule, not how well it works on real players."""

from __future__ import annotations

import unittest

import numpy as np

from blackboard import AnalysisConfig
from blackboard.pipeline import analyze_pose_frames
from blackboard.sources.pose_estimator import series_from_frame_poses
from sessions import compare_results
from stroke_analysis.handedness import for_racket_hand
from stroke_analysis.landmarks import NUM_LANDMARKS, LandmarkSeries
from stroke_analysis.stroke_type import classify_strokes, forehand_swings
from stroke_analysis.swings import Swing
from tests.synthetic import synthetic_frame_poses
from tests.test_sessions import make_result

FPS = 30.0
CONTACT = 30


def arm_series(turn_deg: float, camera_deg: float = 0.0, wrist_y: float = -0.2) -> LandmarkSeries:
    """The right hand circles the shoulders by `turn_deg` in the 400 ms window."""
    frames = 61
    times = np.arange(frames) * 1000.0 / FPS
    world = np.zeros((frames, NUM_LANDMARKS, 3))
    world[:, 0] = (0.0, -0.6, 0.0)
    world[:, 11], world[:, 12] = (0.2, -0.45, 0.0), (-0.2, -0.45, 0.0)
    angle = np.radians(200 + camera_deg + turn_deg * (times - times[CONTACT] + 250.0) / 400.0)
    world[:, 16] = np.stack([0.6 * np.cos(angle), np.full(frames, wrist_y), 0.6 * np.sin(angle)], axis=1)
    return LandmarkSeries(times, world, np.zeros((frames, NUM_LANDMARKS, 2)), np.ones((frames, NUM_LANDMARKS)))


def classify(series: LandmarkSeries):
    return classify_strokes([Swing(1, 20, CONTACT, 40, 6.0)], series)[0]


class ClassifyTest(unittest.TestCase):
    def test_direction_decides_from_any_camera_angle(self) -> None:
        for camera in range(0, 360, 45):
            self.assertEqual(classify(arm_series(150, camera)).kind, "forehand")
            self.assertEqual(classify(arm_series(-150, camera)).kind, "backhand")

    def test_small_turn_is_unclassified(self) -> None:
        for turn in (-50, 0, 50):
            result = classify(arm_series(turn))
            self.assertEqual(result.kind, "unclassified")
            self.assertIsNotNone(result.arm_turn_deg)

    def test_overhead_contact_is_unclassified(self) -> None:
        self.assertEqual(classify(arm_series(150, wrist_y=-0.9)).kind, "unclassified")

    def test_hidden_arm_is_unclassified(self) -> None:
        series = arm_series(150)
        series.world[24:30, 16] = np.nan
        result = classify(series)
        self.assertEqual((result.kind, result.arm_turn_deg), ("unclassified", None))

    def test_left_handed_forehand(self) -> None:
        # The mirror image of a right-handed forehand, as MediaPipe would see it.
        mirrored = for_racket_hand(arm_series(150), "left")
        self.assertEqual(classify(for_racket_hand(mirrored, "left")).kind, "forehand")


class OnlyForehandsTest(unittest.TestCase):
    def test_other_strokes_get_no_technique_feedback(self) -> None:
        # The synthetic hand slides sideways, so nothing here is a forehand.
        board = analyze_pose_frames(series_from_frame_poses(synthetic_frame_poses()), AnalysisConfig())
        self.assertEqual(len(board.stroke_turns), 3)
        self.assertNotIn("forehand", {turn.kind for turn in board.stroke_turns})
        self.assertEqual({item.category for item in board.feedback}, {"data_quality"})
        note = next(item for item in board.feedback if item.id == "strokes_not_forehand")
        self.assertEqual(note.evidence["strokes"], [1, 2, 3])

    def test_sessions_compare_forehands_and_older_sessions_keep_all(self) -> None:
        old = make_result([5.0, 6.0, 7.0], [140.0] * 3, [])
        new = make_result([5.0, 6.0, 20.0], [140.0] * 3, [])
        for swing, kind in zip(new["swings"], ("forehand", "forehand", "backhand")):
            swing["stroke_kind"] = kind
        self.assertEqual(len(forehand_swings(old)), 3)
        speed = compare_results(old, new)["metrics"][0]
        self.assertEqual((speed["baseline"]["strokes"], speed["current"]["strokes"]), (3, 2))
        self.assertEqual(speed["current"]["median"], 5.5)


if __name__ == "__main__":
    unittest.main()
