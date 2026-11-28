"""Camera-view estimation, its feedback and its use in session comparison.

The poses are built geometrically (a torso turned by a known angle), so the
tests check the geometry of the estimate, not its accuracy on real video.
"""

import math
import unittest

import numpy as np

from blackboard import AnalysisConfig, Blackboard, VideoMetadata
from blackboard.sources import FeedbackGenerator
from sessions import compare_results
from stroke_analysis.camera_view import MIN_FRAMES, estimate_camera_view
from stroke_analysis.landmarks import NUM_LANDMARKS, LandmarkSeries
from stroke_analysis.swings import LEFT_WRIST, Swing

L_SHOULDER, R_SHOULDER, L_HIP, R_HIP = 11, 12, 23, 24
NOSE, L_ANKLE, R_ANKLE = 0, 27, 28


def _turned_series(angle_deg: float, frames: int = 60, feet_visible: bool = True,
                   body_height: float = 0.5) -> LandmarkSeries:
    """Torso whose right-minus-left line points at `angle_deg` in the x–z plane:
    ±180 faces the camera, -90 shows the right side, 0 shows the back."""
    direction = np.array([math.cos(math.radians(angle_deg)), math.sin(math.radians(angle_deg))])
    world = np.zeros((frames, NUM_LANDMARKS, 3))
    for right, left, half_width in ((R_SHOULDER, L_SHOULDER, 0.2), (R_HIP, L_HIP, 0.15)):
        world[:, right, [0, 2]] = direction * half_width
        world[:, left, [0, 2]] = -direction * half_width
    image = np.full((frames, NUM_LANDMARKS, 2), 0.5)
    image[:, NOSE, 1] = 0.3
    image[:, [L_ANKLE, R_ANKLE], 1] = 0.3 + body_height
    visibility = np.full((frames, NUM_LANDMARKS), 0.95)
    if not feet_visible:
        visibility[:, [L_ANKLE, R_ANKLE]] = 0.1
    timestamps = np.arange(frames) * 1000 / 30
    return LandmarkSeries(timestamps, world, image, visibility)


def _estimate(series: LandmarkSeries, swings=()):
    return estimate_camera_view(series, series, list(swings))


class CameraViewTest(unittest.TestCase):
    def test_views_follow_torso_turn(self) -> None:
        cases = [(-170, "front", 10), (-135, "front_oblique", 45), (-90, "side", 90),
                 (-45, "back_oblique", 135), (-5, "back", 175)]
        for angle, expected_view, expected_yaw in cases:
            view = _estimate(_turned_series(angle))
            self.assertEqual(view.view, expected_view, angle)
            self.assertAlmostEqual(view.torso_yaw_deg, expected_yaw, places=3)
            self.assertAlmostEqual(view.yaw_spread_deg, 0.0, places=3)

    def test_near_side(self) -> None:
        self.assertEqual(_estimate(_turned_series(-90)).near_side, "right")
        self.assertEqual(_estimate(_turned_series(90)).near_side, "left")
        self.assertIsNone(_estimate(_turned_series(180)).near_side)

    def test_frames_inside_swings_are_ignored(self) -> None:
        side = _turned_series(-90, frames=60)
        front = _turned_series(180, frames=60)
        world = np.concatenate([side.world[:30], front.world[30:]])
        series = LandmarkSeries(side.timestamps_ms, world, side.image, side.visibility)
        swing = Swing(number=1, start_frame=30, impact_frame=45, end_frame=59, peak_speed_mps=5.0)
        view = _estimate(series, [swing])
        self.assertEqual(view.view, "side")
        self.assertEqual(view.frames_used, 30)

    def test_too_few_frames_is_unknown(self) -> None:
        view = _estimate(_turned_series(-90, frames=MIN_FRAMES - 1))
        self.assertEqual(view.view, "unknown")
        self.assertIsNone(view.torso_yaw_deg)

    def test_framing(self) -> None:
        view = _estimate(_turned_series(-90, body_height=0.4))
        self.assertAlmostEqual(view.body_height_fraction, 0.4)
        self.assertEqual(view.feet_visible_fraction, 1.0)
        hidden = _estimate(_turned_series(-90, feet_visible=False))
        self.assertEqual(hidden.feet_visible_fraction, 0.0)
        self.assertIsNone(hidden.body_height_fraction)


class CameraFeedbackTest(unittest.TestCase):
    def _feedback(self, series: LandmarkSeries, height: int = 1920, config=AnalysisConfig()):
        board = Blackboard.from_landmarks(series, config, VideoMetadata(1080, height, 30.0, 60, 60, 2000.0))
        board.write("test", {"smoothed_pose": series, "strokes": [], "peak_threshold_mps": 2.0,
                             "metrics": [], "camera_view": _estimate(series)}, 0)
        return {item.id: item for item in FeedbackGenerator().contribute(board)["feedback"]}

    def test_view_note_cites_evidence(self) -> None:
        items = self._feedback(_turned_series(-90))
        self.assertEqual(items["camera_view"].title, "Filmed from the side")
        self.assertEqual(items["camera_view"].evidence["view"], "side")
        self.assertEqual(items["camera_view"].basis, "measurement_quality")
        self.assertNotIn("far side", items["camera_view"].message)

    def test_racket_arm_on_far_side(self) -> None:
        items = self._feedback(_turned_series(90))  # left side nearer, right-handed
        self.assertIn("far side", items["camera_view"].message)
        lefty = self._feedback(_turned_series(90), config=AnalysisConfig(racket_wrist=LEFT_WRIST))
        self.assertNotIn("far side", lefty["camera_view"].message)

    def test_framing_problems(self) -> None:
        items = self._feedback(_turned_series(-90, feet_visible=False))
        self.assertIn("feet_out_of_frame", items)
        small = self._feedback(_turned_series(-90, body_height=0.1), height=1920)  # 192 px
        self.assertIn("player_small_in_frame", small)
        self.assertNotIn("player_small_in_frame", self._feedback(_turned_series(-90)))


def _result(camera_view):
    swings = [{"peak_wrist_speed_mps_est": 5.0}] * 3
    result = {"stroke_type": "forehand", "swings": swings, "feedback": [],
              "video": {"width": 1080, "height": 1920, "fps": 30.0}}
    if camera_view is not None:
        result["camera_view"] = camera_view
    return result


def _view(view: str, yaw: float, side=None, size=0.3):
    return {"view": view, "torso_yaw_deg": yaw, "near_side": side, "body_height_fraction": size}


class CameraComparisonTest(unittest.TestCase):
    def _warning_ids(self, old, new):
        return {w["id"] for w in compare_results(_result(old), _result(new))["warnings"]}

    def test_similar_position_has_no_camera_warning(self) -> None:
        ids = self._warning_ids(_view("side", 85, "right"), _view("side", 100, "right"))
        self.assertFalse(ids & {"camera_angle", "different_camera_view", "different_distance"})

    def test_different_angle_or_side(self) -> None:
        self.assertIn("different_camera_view",
                      self._warning_ids(_view("side", 90, "right"), _view("front", 15)))
        self.assertIn("different_camera_view",
                      self._warning_ids(_view("side", 90, "right"), _view("side", 90, "left")))

    def test_different_distance(self) -> None:
        self.assertIn("different_distance",
                      self._warning_ids(_view("side", 90, "right", 0.2), _view("side", 90, "right", 0.5)))

    def test_unknown_view_keeps_generic_warning(self) -> None:
        self.assertIn("camera_angle", self._warning_ids(None, _view("side", 90, "right")))
        self.assertIn("camera_angle", self._warning_ids(_view("unknown", None), _view("side", 90)))


if __name__ == "__main__":
    unittest.main()
