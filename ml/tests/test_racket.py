"""Tests for the racket measurements (no detector or video needed)."""

import unittest

from stroke_analysis.racket import (
    MAX_SAMPLE_FPS,
    RacketSample,
    measure_stroke,
    racket_tip,
    sample_frames,
    select_racket,
)
from stroke_analysis.swings import Swing

import numpy as np

BODY = 500.0
WRIST = (300.0, 400.0)


def _sample(offset_ms: float, tip_y: float, wrist_y: float = 400.0) -> RacketSample:
    return RacketSample(0, offset_ms, (0, 0, 1, 1), 0.8, (350.0, tip_y), (300.0, wrist_y), BODY)


class SelectRacketTest(unittest.TestCase):
    def test_keeps_box_touching_the_wrist(self) -> None:
        own = ((290.0, 390.0, 420.0, 560.0), 0.6)
        other = ((900.0, 300.0, 1000.0, 450.0), 0.9)  # another player's racket
        self.assertEqual(select_racket([other, own], WRIST, BODY), own)

    def test_rejects_far_or_weak_boxes(self) -> None:
        far = ((600.0, 400.0, 700.0, 500.0), 0.9)  # 300 px = 0.6 body heights away
        weak = ((290.0, 390.0, 420.0, 560.0), 0.2)
        self.assertIsNone(select_racket([far, weak], WRIST, BODY))

    def test_prefers_the_closest_box(self) -> None:
        near = ((310.0, 380.0, 400.0, 500.0), 0.5)
        touching_less = ((400.0, 300.0, 500.0, 400.0), 0.9)
        self.assertEqual(select_racket([touching_less, near], WRIST, BODY), near)


class RacketTipTest(unittest.TestCase):
    def test_tip_is_corner_farthest_from_wrist(self) -> None:
        # Racket hanging down and back from the hand.
        self.assertEqual(racket_tip((200.0, 390.0, 310.0, 600.0), WRIST), (200.0, 600.0))
        # Racket pointing up and forward.
        self.assertEqual(racket_tip((290.0, 150.0, 480.0, 410.0), WRIST), (480.0, 150.0))


class MeasureStrokeTest(unittest.TestCase):
    def test_tip_drop_and_low_to_high_rise(self) -> None:
        samples = [
            _sample(-400, 350),
            _sample(-250, 450),
            _sample(-150, 520),  # lowest: 120 px = 0.24 body heights below the wrist
            _sample(-80, 480),
            _sample(0, 400),  # contact frame is ignored (often blurred)
            _sample(100, 300),
            _sample(200, 220),  # highest after contact
        ]
        result = measure_stroke(3, 60, samples)
        self.assertAlmostEqual(result.tip_drop_bh, 0.24)
        self.assertEqual(result.lowest_tip_offset_ms, -150)
        self.assertAlmostEqual(result.rise_bh, (520 - 220) / BODY)
        self.assertEqual(result.frames_found, 7)
        self.assertEqual(result.to_dict()["frames_checked"], 60)

    def test_tip_above_wrist_gives_negative_drop(self) -> None:
        samples = [_sample(-300, 300), _sample(-200, 320), _sample(-100, 340)]
        result = measure_stroke(1, 30, samples)
        self.assertLess(result.tip_drop_bh, 0)
        self.assertIsNone(result.rise_bh)  # nothing found after contact

    def test_preparation_before_swing_start_is_ignored(self) -> None:
        samples = [
            _sample(-380, 650),  # racket hanging down during the preparation
            _sample(-200, 450),
            _sample(-150, 500),
            _sample(-80, 470),
        ]
        result = measure_stroke(1, 30, samples, earliest_ms=-250)
        self.assertEqual(result.lowest_tip_offset_ms, -150)
        self.assertAlmostEqual(result.tip_drop_bh, 0.2)

    def test_too_few_detections_give_no_values(self) -> None:
        result = measure_stroke(1, 30, [_sample(-200, 500), _sample(100, 300)])
        self.assertIsNone(result.tip_drop_bh)
        self.assertIsNone(result.rise_bh)
        self.assertIsNone(result.to_dict()["tip_drop_bh"])


class SampleFramesTest(unittest.TestCase):
    def test_sampling_is_capped_and_includes_contact(self) -> None:
        for fps in (30.0, 120.0):
            times = np.arange(int(fps * 3)) * 1000.0 / fps
            swing = Swing(1, int(fps * 1.4), int(fps * 1.5), int(fps * 1.7), 5.0)
            frames = sample_frames(times, swing, fps)
            self.assertIn(swing.impact_frame, frames)
            rate = 1000.0 * (len(frames) - 1) / (times[frames[-1]] - times[frames[0]])
            self.assertLessEqual(rate, MAX_SAMPLE_FPS + 1)
            self.assertGreaterEqual(rate, min(fps, MAX_SAMPLE_FPS) - 1)


if __name__ == "__main__":
    unittest.main()
