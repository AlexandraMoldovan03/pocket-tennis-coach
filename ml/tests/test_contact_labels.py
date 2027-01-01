"""Frames and crops shown when labelling the true contact."""

from __future__ import annotations

import unittest

import numpy as np

from stroke_analysis.contact_labels import HALF_WINDOW_MS, MAX_SHIFT_MS, crop_box, window_frames


class WindowTest(unittest.TestCase):
    def test_estimate_is_shown_but_not_always_in_the_middle(self) -> None:
        times = np.arange(300) * 1000 / 30
        positions = set()
        for number in range(20):
            frames = window_frames(times, times[150], f"clip-{number}")
            self.assertIn(150, frames)
            self.assertEqual(frames, window_frames(times, times[150], f"clip-{number}"))
            positions.add(frames.index(150))
        self.assertGreater(len(positions), 3)

    def test_high_frame_rate_is_thinned(self) -> None:
        times = np.arange(1200) * 1000 / 120
        frames = window_frames(times, times[600], "clip")
        self.assertEqual(set(np.diff(frames)), {2})
        self.assertLessEqual(abs(times[frames[0]] - times[600]), HALF_WINDOW_MS + MAX_SHIFT_MS + 1)

    def test_window_at_the_start_of_the_clip(self) -> None:
        self.assertEqual(window_frames(np.arange(100) * 1000 / 30, 0.0, "clip")[0], 0)


class CropTest(unittest.TestCase):
    def test_square_inside_the_image(self) -> None:
        for points in ([[10, 10], [60, 300]], [[1000, 1500], [1079, 1900]], [[0, 0], [1080, 1920]]):
            x0, y0, x1, y1 = crop_box(np.array(points, dtype=float), 1080, 1920)
            self.assertEqual(x1 - x0, y1 - y0)
            self.assertTrue(0 <= x0 < x1 <= 1080 and 0 <= y0 < y1 <= 1920)


if __name__ == "__main__":
    unittest.main()
