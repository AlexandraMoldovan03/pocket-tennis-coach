"""Key moments, key-frame images, their storage and the image endpoint.

The video is synthetic (blank frames) and the pose is synthetic: these tests
check timing rules, image format and storage, not real tennis strokes.
"""

import tempfile
import unittest
from pathlib import Path

import cv2
import numpy as np
from fastapi import HTTPException

import api.main as api
from blackboard.sources.pose_estimator import series_from_frame_poses
from sessions import FrameStore, SessionStore
from stroke_analysis.key_frames import (
    MOMENTS,
    OUTPUT_HEIGHT,
    OUTPUT_WIDTH,
    PRE_CONTACT_MS,
    KeyMoment,
    StrokeKeyFrames,
    extract_key_frames,
    key_moments,
)
from stroke_analysis.landmarks import clean
from stroke_analysis.swings import detect_swings
from tests.synthetic import synthetic_frame_poses
from tests.test_sessions import make_result


def _pose():
    raw = series_from_frame_poses(synthetic_frame_poses())
    smoothed = clean(raw)
    swings, _ = detect_swings(smoothed)
    return raw, smoothed, swings


def _write_video(path: Path, frames: int, size: tuple[int, int] = (160, 200)) -> None:
    writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"mp4v"), 30, size)
    for _ in range(frames):
        writer.write(np.full((size[1], size[0], 3), 90, dtype=np.uint8))
    writer.release()


class KeyMomentsTest(unittest.TestCase):
    def test_moments_are_ordered_and_relative_to_contact(self) -> None:
        _, smoothed, swings = _pose()
        self.assertTrue(swings)
        for swing in swings:
            moments = key_moments(smoothed, swing)
            self.assertEqual([m.moment for m in moments], list(MOMENTS))
            frames = [m.frame_index for m in moments]
            self.assertEqual(frames, sorted(frames))
            by_name = {m.moment: m for m in moments}
            self.assertEqual(by_name["contact"].frame_index, swing.impact_frame)
            self.assertEqual(by_name["contact"].offset_ms, 0.0)
            self.assertEqual(by_name["forward_start"].frame_index, swing.start_frame)
            pre = by_name["pre_contact"]
            self.assertTrue(pre.offset_ms <= -PRE_CONTACT_MS or pre.frame_index == swing.start_frame)
            self.assertGreaterEqual(by_name["finish"].offset_ms, 0.0)

    def test_bounds_keep_moments_inside_their_stroke(self) -> None:
        _, smoothed, swings = _pose()
        swing = swings[1]
        low, high = swings[0].impact_frame + 1, swings[2].impact_frame - 1
        for moment in key_moments(smoothed, swing, bounds=(low, high)):
            self.assertGreaterEqual(moment.frame_index, low)
            self.assertLessEqual(moment.frame_index, high)


class ExtractKeyFramesTest(unittest.TestCase):
    def test_one_jpeg_per_moment_with_the_output_size(self) -> None:
        raw, smoothed, swings = _pose()
        with tempfile.TemporaryDirectory() as folder:
            video = Path(folder) / "clip.mp4"
            _write_video(video, raw.frame_count)
            strokes = extract_key_frames(video, raw, smoothed, swings)
        self.assertEqual([s.number for s in strokes], [s.number for s in swings])
        for stroke in strokes:
            self.assertEqual(set(stroke.images), set(MOMENTS))
            image = cv2.imdecode(np.frombuffer(stroke.images["contact"], np.uint8), cv2.IMREAD_COLOR)
            self.assertEqual(image.shape, (OUTPUT_HEIGHT, OUTPUT_WIDTH, 3))
            metadata = stroke.to_dict()
            self.assertNotIn("images", metadata)
            self.assertTrue(all(m["has_image"] for m in metadata["moments"]))


def _stroke(number: int) -> StrokeKeyFrames:
    moments = [KeyMoment(name, index, float(index * 10)) for index, name in enumerate(MOMENTS)]
    return StrokeKeyFrames(number, moments, {"contact": b"\xff\xd8jpeg", "finish": b"\xff\xd8jpeg"})


class FrameStoreAndApiTest(unittest.TestCase):
    def setUp(self) -> None:
        self._dir = tempfile.TemporaryDirectory()
        self.root = Path(self._dir.name)

    def tearDown(self) -> None:
        self._dir.cleanup()

    def test_store_rejects_unsafe_paths(self) -> None:
        frames = FrameStore(self.root / "frames")
        session = "a" * 32
        self.assertEqual(frames.save(session, [_stroke(1)]), 2)
        self.assertIsNotNone(frames.path(session, 1, "contact"))
        self.assertIsNone(frames.path(session, 1, "racket_back"))  # no image for that moment
        self.assertIsNone(frames.path(session, 1, "../contact"))
        self.assertIsNone(frames.path("../" + session, 1, "contact"))
        self.assertIsNone(frames.path(session, 0, "contact"))
        with self.assertRaises(ValueError):
            frames.save("../escape", [_stroke(1)])
        frames.delete(session)
        self.assertIsNone(frames.path(session, 1, "contact"))

    def test_image_endpoint_and_summary_flag(self) -> None:
        store = SessionStore(self.root / "sessions.sqlite3")
        frames = FrameStore(self.root / "frames")
        try:
            result = make_result([5.0], [120.0], [])
            result["key_frames"] = [_stroke(1).to_dict()]
            with_frames = store.add("forehand", result)
            old = store.add("forehand", make_result([5.0], [120.0], []))
            frames.save(with_frames.id, [_stroke(1)])

            self.assertTrue(api._summary(store.get(with_frames.id)).has_frames)
            self.assertFalse(api._summary(store.get(old.id)).has_frames)
            detail = api.get_session(with_frames.id, store)
            self.assertEqual(detail.key_frames[0].moments[3].moment, "contact")

            response = api.get_key_frame(with_frames.id, 1, "contact", frames)
            self.assertEqual(response.media_type, "image/jpeg")
            self.assertIn("max-age", response.headers["cache-control"])
            for args in ((with_frames.id, 2, "contact"), (with_frames.id, 1, "nope"), (old.id, 1, "contact")):
                with self.assertRaises(HTTPException) as error:
                    api.get_key_frame(*args, frames)
                self.assertEqual(error.exception.status_code, 404)

            api.delete_session(with_frames.id, store, frames)
            self.assertIsNone(frames.path(with_frames.id, 1, "contact"))
        finally:
            store.close()


if __name__ == "__main__":
    unittest.main()
