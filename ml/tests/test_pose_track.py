import unittest

import numpy as np

from stroke_analysis.landmarks import NUM_LANDMARKS, LandmarkSeries
from stroke_analysis.pose_track import TRACK_LANDMARKS, _sample_indices, build_pose_track


def _series(fps: float, frames: int) -> LandmarkSeries:
    timestamps = np.arange(frames) * 1000.0 / fps
    image = np.full((frames, NUM_LANDMARKS, 2), 0.5)
    visibility = np.ones((frames, NUM_LANDMARKS))
    world = np.zeros((frames, NUM_LANDMARKS, 3))
    return LandmarkSeries(timestamps, world, image, visibility)


class SampleIndicesTest(unittest.TestCase):
    def test_120_fps_keeps_every_second_frame(self) -> None:
        times = np.arange(12) * 1000.0 / 120.0
        self.assertEqual(_sample_indices(times, 60.0), [0, 2, 4, 6, 8, 10])

    def test_30_fps_keeps_every_frame(self) -> None:
        times = np.arange(5) * 1000.0 / 30.0
        self.assertEqual(_sample_indices(times, 60.0), [0, 1, 2, 3, 4])


class BuildPoseTrackTest(unittest.TestCase):
    def test_row_layout(self) -> None:
        track = build_pose_track(_series(30.0, 3))
        self.assertEqual(track.landmarks, TRACK_LANDMARKS)
        self.assertEqual(len(track.t_ms), 3)
        self.assertEqual(len(track.points[0]), 2 * len(TRACK_LANDMARKS))
        self.assertEqual(track.points[0][:2], [0.5, 0.5])

    def test_hidden_points_are_none(self) -> None:
        series = _series(30.0, 2)
        series.visibility[1, 15] = 0.2  # left wrist hidden in the second frame
        series.image[0, 16] = np.nan  # right wrist missing in the first frame
        track = build_pose_track(series)
        wrist_l = TRACK_LANDMARKS.index(15) * 2
        wrist_r = TRACK_LANDMARKS.index(16) * 2
        self.assertEqual(track.points[1][wrist_l:wrist_l + 2], [None, None])
        self.assertEqual(track.points[0][wrist_r:wrist_r + 2], [None, None])
        self.assertEqual(track.points[0][wrist_l:wrist_l + 2], [0.5, 0.5])

    def test_to_dict_is_json_ready(self) -> None:
        data = build_pose_track(_series(30.0, 2)).to_dict()
        self.assertEqual(set(data), {"landmarks", "t_ms", "points"})
        self.assertIsInstance(data["landmarks"], list)


if __name__ == "__main__":
    unittest.main()
