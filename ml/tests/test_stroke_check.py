"""Tests for the per-stroke status (synthetic data, no video)."""

import unittest

import numpy as np

from blackboard.blackboard import Blackboard
from blackboard.sources.feedback import FeedbackGenerator
from stroke_analysis.landmarks import LandmarkSeries
from stroke_analysis.racket import StrokeRacket
from stroke_analysis.stroke_check import StrokeCheck, check_strokes, longest_hidden_ms
from stroke_analysis.swings import RIGHT_WRIST, Swing

FPS = 120.0


def _series(hidden_s: tuple[float, float] | None = None) -> LandmarkSeries:
    frames = int(FPS * 3)
    times = np.arange(frames) * 1000.0 / FPS
    visibility = np.ones((frames, 33))
    if hidden_s:
        hide = (times >= hidden_s[0] * 1000) & (times < hidden_s[1] * 1000)
        visibility[hide, RIGHT_WRIST] = 0.1
    return LandmarkSeries(times, np.zeros((frames, 33, 3)), np.zeros((frames, 33, 2)), visibility)


def _swing(number: int = 1, contact_s: float = 2.0) -> Swing:
    impact = int(contact_s * FPS)
    return Swing(number, impact - 30, impact, impact + 30, 5.0)


def _racket(number: int, rise: float | None) -> StrokeRacket:
    return StrokeRacket(number, 40, [], tip_drop_bh=0.3, lowest_tip_offset_ms=-50.0, rise_bh=rise)


class CheckStrokesTest(unittest.TestCase):
    def test_statuses(self) -> None:
        swings = [_swing(1), _swing(2), _swing(3)]
        racket = [_racket(1, 1.1), _racket(2, 0.3), _racket(3, None)]
        statuses = [c.status for c in check_strokes(swings, racket, _series())]
        self.assertEqual(statuses, ["confirmed", "not_confirmed", "unknown"])

    def test_missing_racket_entry_is_unknown(self) -> None:
        self.assertEqual(check_strokes([_swing(1)], [], _series())[0].status, "unknown")

    def test_hidden_wrist_before_contact_wins(self) -> None:
        # The wrist is hidden for 250 ms, 0.6 s before the estimated contact.
        series = _series(hidden_s=(1.4, 1.65))
        check = check_strokes([_swing(1)], [_racket(1, 1.2)], series)[0]
        self.assertEqual(check.status, "wrist_hidden")
        self.assertAlmostEqual(check.longest_hidden_ms, 250.0, delta=10)

    def test_short_blur_or_hiding_after_contact_is_ignored(self) -> None:
        self.assertLess(longest_hidden_ms(_series(hidden_s=(1.9, 1.95)), _swing()), 150)
        self.assertEqual(longest_hidden_ms(_series(hidden_s=(2.01, 2.5)), _swing()), 0.0)
        self.assertEqual(longest_hidden_ms(_series(hidden_s=(0.2, 0.9)), _swing()), 0.0)  # too early


class StrokeCheckFeedbackTest(unittest.TestCase):
    def test_note_lists_hidden_wrist_strokes_only(self) -> None:
        board = Blackboard(stroke_checks=[
            StrokeCheck(1, "wrist_hidden", 0.4, 240.0),
            StrokeCheck(2, "confirmed", 1.0, 0.0),
            StrokeCheck(3, "not_confirmed", 0.2, 0.0),
        ])
        items = FeedbackGenerator()._stroke_checks(board)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0].evidence["strokes"], [1])
        self.assertEqual(items[0].basis, "heuristic_threshold")
        self.assertIn("Stroke #1", items[0].message)

    def test_no_note_without_hidden_wrist(self) -> None:
        board = Blackboard(stroke_checks=[StrokeCheck(1, "confirmed", 1.0, 0.0),
                                          StrokeCheck(2, "not_confirmed", 0.2, 0.0),
                                          StrokeCheck(3, "unknown", None, 0.0)])
        self.assertEqual(FeedbackGenerator()._stroke_checks(board), [])


if __name__ == "__main__":
    unittest.main()
