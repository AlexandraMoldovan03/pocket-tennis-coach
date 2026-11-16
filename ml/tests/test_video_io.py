"""Run with: .venv/bin/python -m unittest discover tests"""

import tempfile
import unittest
from pathlib import Path

import cv2
import numpy as np

from pose_pipeline import InvalidVideoError
from pose_pipeline.video_io import VideoReader


class VideoReaderTest(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self._tmp.name)

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def test_missing_file(self) -> None:
        with self.assertRaises(InvalidVideoError):
            VideoReader(self.dir / "missing.mp4")

    def test_unsupported_extension(self) -> None:
        path = self.dir / "clip.avi"
        path.write_bytes(b"data")
        with self.assertRaises(InvalidVideoError):
            VideoReader(path)

    def test_corrupt_file(self) -> None:
        path = self.dir / "corrupt.mp4"
        path.write_bytes(b"not a video" * 100)
        with self.assertRaises(InvalidVideoError):
            VideoReader(path)

    def test_frames_and_timestamps(self) -> None:
        # Synthetic blank video: checks decoding and timing only, not pose output.
        path = self.dir / "synthetic.mp4"
        writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"mp4v"), 30, (64, 48))
        for _ in range(10):
            writer.write(np.zeros((48, 64, 3), dtype=np.uint8))
        writer.release()

        with VideoReader(path) as reader:
            frames = list(reader.frames())
        self.assertEqual(len(frames), 10)
        self.assertEqual((reader.info.width, reader.info.height), (64, 48))
        timestamps = [frame.timestamp_ms for frame in frames]
        self.assertEqual(timestamps[0], 0.0)
        self.assertTrue(all(b > a for a, b in zip(timestamps, timestamps[1:])))
        self.assertAlmostEqual(timestamps[-1], 9 * 1000 / 30, delta=1.0)


if __name__ == "__main__":
    unittest.main()
