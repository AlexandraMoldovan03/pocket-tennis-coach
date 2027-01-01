"""Confidence score per stroke and its effect on the feedback."""

from __future__ import annotations

import unittest
from dataclasses import replace

from blackboard import AnalysisConfig, analyze_pose_frames
from blackboard.sources.feedback import FeedbackGenerator
from blackboard.sources.pose_estimator import series_from_frame_poses
from stroke_analysis.confidence import confidence_from_result, stroke_confidence
from stroke_analysis.stroke_type import StrokeTurn
from tests.synthetic import synthetic_frame_poses


class StrokeConfidenceTest(unittest.TestCase):
    def test_clear_confirmed_stroke_is_high(self) -> None:
        result = stroke_confidence(1, "confirmed", 0.0, 40, 40, "side")
        self.assertEqual((result.score, result.level), (100, "high"))

    def test_weights(self) -> None:
        # 0.45 + 0.35 * 0.5 + 0.20 * 0.85 = 0.795
        self.assertIn(stroke_confidence(1, "confirmed", 0.0, 20, 10, "front_oblique").score, (79, 80))

    def test_hidden_wrist_is_low_whatever_the_rest(self) -> None:
        result = stroke_confidence(1, "wrist_hidden", 241.7, 40, 40, "side")
        self.assertEqual((result.score, result.level), (39, "low"))

    def test_unconfirmed_path_is_at_most_medium(self) -> None:
        for status in ("not_confirmed", "unknown"):
            result = stroke_confidence(1, status, 0.0, 40, 40, "side")
            self.assertEqual((result.score, result.level), (74, "medium"))

    def test_no_racket_frames_do_not_divide_by_zero(self) -> None:
        result = stroke_confidence(1, "unknown", 0.0, 0, 0, "side")
        self.assertEqual((result.racket_detection, result.score), (0.0, 65))

    def test_stored_sessions(self) -> None:
        stored = {"camera_view": {"view": "side"},
                  "racket": [{"number": 1, "frames_checked": 10, "frames_found": 10}],
                  "stroke_checks": [{"number": 1, "status": "confirmed", "longest_hidden_ms": 0.0}]}
        self.assertEqual([c.score for c in confidence_from_result(stored)], [100])
        # Unknown, not low: these sessions predate the inputs.
        self.assertEqual(confidence_from_result({**stored, "camera_view": None}), [])
        self.assertEqual(confidence_from_result({"camera_view": {"view": "side"}}), [])


class LowConfidenceFeedbackTest(unittest.TestCase):
    def _feedback(self, low: set[int]):
        board = analyze_pose_frames(series_from_frame_poses(synthetic_frame_poses()), AnalysisConfig())
        board.stroke_confidence = [
            replace(c, score=20 if c.number in low else 90, level="low" if c.number in low else "high")
            for c in board.stroke_confidence
        ]
        # The synthetic hand slides sideways; here only the confidence matters.
        board.stroke_turns = [StrokeTurn(c.number, "forehand", 150.0) for c in board.stroke_confidence]
        return {item.id: item for item in FeedbackGenerator().contribute(board)["feedback"]}

    def test_low_strokes_are_left_out_of_the_rules(self) -> None:
        found = self._feedback({1})
        self.assertEqual(found["contact_arm_style"].evidence["strokes"], [2, 3])
        self.assertNotIn("speed_consistency", found)  # only two strokes left
        self.assertEqual(found["strokes_low_confidence"].evidence["strokes"], [1])

    def test_all_low_replaces_the_technique_feedback(self) -> None:
        found = self._feedback({1, 2, 3})
        self.assertIn("insufficient_data", found)
        self.assertTrue(all(item.category == "data_quality" for item in found.values()))

    def test_reliable_strokes_raise_no_note(self) -> None:
        found = self._feedback(set())
        self.assertNotIn("insufficient_data", found)
        self.assertNotIn("strokes_low_confidence", found)


if __name__ == "__main__":
    unittest.main()
