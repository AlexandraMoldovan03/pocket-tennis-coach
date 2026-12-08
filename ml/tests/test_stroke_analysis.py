"""Synthetic signals: they check the detection logic, not real tennis data."""

import unittest

import numpy as np

from stroke_analysis.landmarks import LandmarkSeries, _fill_short_gaps, clean, frame_windows
from stroke_analysis.metrics import _joint_angle
from stroke_analysis.swings import RIGHT_WRIST, detect_swings, phase_at


def _series_with_wrist_path(x: np.ndarray, fps: float = 30.0) -> LandmarkSeries:
    frames = len(x)
    world = np.zeros((frames, 33, 3))
    world[:, RIGHT_WRIST, 0] = x
    return LandmarkSeries(
        timestamps_ms=np.arange(frames) * 1000.0 / fps,
        world=world,
        image=np.zeros((frames, 33, 2)),
        visibility=np.ones((frames, 33)),
    )


class SwingDetectionTest(unittest.TestCase):
    def test_detects_each_fast_movement_once(self) -> None:
        rng = np.random.default_rng(0)
        x = np.cumsum(rng.normal(0, 0.005, 300))  # slow jitter
        for centre in (60, 150, 240):  # three quick 0.6 m movements
            x[centre:] += np.clip((np.arange(300 - centre)) / 6, 0, 1)[: 300 - centre] * 0.6
        swings, _ = detect_swings(_series_with_wrist_path(x))
        self.assertEqual(len(swings), 3)
        for swing, centre in zip(swings, (60, 150, 240)):
            self.assertTrue(centre <= swing.impact_frame <= centre + 6)
            self.assertLessEqual(swing.start_frame, swing.impact_frame)
            self.assertGreaterEqual(swing.end_frame, swing.impact_frame)

    def test_no_swings_when_still(self) -> None:
        swings, _ = detect_swings(_series_with_wrist_path(np.zeros(120)))
        self.assertEqual(swings, [])

    def test_phase_labels(self) -> None:
        x = np.zeros(120)
        x[60:] += np.clip(np.arange(60) / 6, 0, 1) * 0.6
        swing = detect_swings(_series_with_wrist_path(x))[0][0]
        self.assertEqual(phase_at(swing, swing.impact_frame), "impact")
        self.assertIsNone(phase_at(swing, swing.end_frame + 1))


def _noisy_strokes(fps: float, seed: int = 1) -> LandmarkSeries:
    """Three 0.6 m wrist movements of 0.2 s, plus per-frame pose jitter of the
    same size at any frame rate (MediaPipe's noise does not shrink with fps)."""
    rng = np.random.default_rng(seed)
    t = np.arange(0, 10.0, 1.0 / fps)
    x = np.zeros_like(t)
    for start in (2.0, 5.0, 8.0):
        x += np.clip((t - start) / 0.2, 0, 1) * 0.6
    return _series_with_wrist_path(x + rng.normal(0, 0.01, t.size), fps)


class FrameRateTest(unittest.TestCase):
    def test_windows_keep_30_fps_values_and_scale_with_fps(self) -> None:
        self.assertEqual(frame_windows(np.arange(100) * 1000.0 / 30), (6, 5))
        self.assertEqual(frame_windows(np.arange(100) * 1000.0 / 120), (24, 21))
        _, window = frame_windows(np.arange(100) * 1000.0 / 60)
        self.assertEqual(window % 2, 1)  # centred average

    def test_same_strokes_found_at_30_and_120_fps(self) -> None:
        results = {}
        for fps in (30.0, 120.0):
            swings, _ = detect_swings(clean(_noisy_strokes(fps)))
            results[fps] = swings
            self.assertEqual(len(swings), 3, f"{fps} fps")
        for slow, fast in zip(results[30.0], results[120.0]):
            self.assertAlmostEqual(fast.peak_speed_mps / slow.peak_speed_mps, 1.0, delta=0.25)


class HelpersTest(unittest.TestCase):
    def test_fill_short_gaps_only(self) -> None:
        values = np.array([0, np.nan, 2, np.nan, np.nan, np.nan, 6, 7.0])
        filled = _fill_short_gaps(values, max_gap=1)
        self.assertEqual(filled[1], 1.0)
        self.assertTrue(np.isnan(filled[3:6]).all())

    def test_joint_angle(self) -> None:
        angle = _joint_angle(np.array([1.0, 0, 0]), np.zeros(3), np.array([0, 1.0, 0]))
        self.assertAlmostEqual(angle, 90.0)
        self.assertIsNone(_joint_angle(np.array([np.nan, 0, 0]), np.zeros(3), np.ones(3)))


if __name__ == "__main__":
    unittest.main()
