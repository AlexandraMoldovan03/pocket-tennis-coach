"""Feedback rules on the racket path (rise and tip drop)."""

from __future__ import annotations

import unittest
from types import SimpleNamespace

from blackboard.sources.feedback import FeedbackGenerator
from stroke_analysis.drills import drill_for
from stroke_analysis.racket import StrokeRacket
from stroke_analysis.stroke_check import StrokeCheck
from stroke_analysis.stroke_type import StrokeTurn


def racket(number: int, drop: float | None, rise: float | None) -> StrokeRacket:
    return StrokeRacket(number, frames_checked=20, samples=[], tip_drop_bh=drop, rise_bh=rise)


def items(rackets: list[StrokeRacket], hidden: tuple[int, ...] = (),
          backhands: tuple[int, ...] = ()) -> dict[str, object]:
    checks = [StrokeCheck(n, "wrist_hidden", None, 120.0) for n in hidden]
    board = SimpleNamespace(racket=rackets, stroke_checks=checks, stroke_confidence=[],
                            stroke_turns=[StrokeTurn(n, "backhand", -150.0) for n in backhands])
    return {item.id: item for item in FeedbackGenerator()._racket_path(board)}  # type: ignore[arg-type]


class RacketPathFeedbackTest(unittest.TestCase):
    def test_backhands_are_left_out(self) -> None:
        strokes = [racket(1, 0.2, 0.9), racket(2, 0.3, 0.9), racket(3, 0.2, 0.1)]
        self.assertEqual(items(strokes, backhands=(3,))["swing_path_low_to_high"].evidence["strokes"],  # type: ignore[attr-defined]
                         [1, 2])

    def test_flat_path_is_an_improvement_with_a_drill(self) -> None:
        found = items([racket(1, 0.2, 0.2), racket(2, 0.3, 0.3), racket(3, 0.2, 0.9)])
        self.assertIn("swing_path_flat", found)
        self.assertNotIn("swing_path_low_to_high", found)
        self.assertEqual(found["swing_path_flat"].evidence["median"], 30.0)  # type: ignore[attr-defined]
        self.assertIsNotNone(drill_for("swing_path_flat", {}))

    def test_low_to_high_path_is_a_strength_without_drill(self) -> None:
        found = items([racket(1, 0.3, 1.1), racket(2, 0.3, 1.2)])
        self.assertIn("swing_path_low_to_high", found)
        self.assertIsNone(drill_for("swing_path_low_to_high", {}))

    def test_tip_above_hand_lists_the_strokes(self) -> None:
        found = items([racket(1, -0.2, 1.0), racket(2, -0.1, 1.0), racket(3, 0.3, 1.0)])
        item = found["racket_drop_missing"]
        self.assertEqual(item.evidence["strokes_tip_above_hand"], [1, 2])  # type: ignore[attr-defined]
        self.assertIsNotNone(drill_for("racket_drop_missing", {}))

    def test_normal_drop_raises_nothing(self) -> None:
        self.assertNotIn("racket_drop_missing", items([racket(1, 0.3, 1.0), racket(2, 0.2, 1.0)]))

    def test_too_few_measured_strokes_raise_nothing(self) -> None:
        self.assertEqual(items([racket(1, -0.3, 0.1), racket(2, None, None)]), {})
        self.assertEqual(items([]), {})

    def test_strokes_with_hidden_wrist_are_left_out(self) -> None:
        # Without stroke 2 only one measured stroke is left: below the minimum.
        self.assertEqual(items([racket(1, -0.3, 0.1), racket(2, -0.3, 0.1)], hidden=(2,)), {})

    def test_drill_checks_quote_the_thresholds(self) -> None:
        t = FeedbackGenerator().thresholds
        flat = drill_for("swing_path_flat", {})
        drop = drill_for("racket_drop_missing", {})
        assert flat is not None and drop is not None
        self.assertIn(f"{t.flat_path_rise_bh * 100:.0f}%", flat.check)
        self.assertIn(f"{t.no_racket_drop_bh * 100:.0f}%", drop.check)


if __name__ == "__main__":
    unittest.main()
