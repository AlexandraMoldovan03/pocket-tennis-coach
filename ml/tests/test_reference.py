"""DTW, reference comparison, its knowledge source, storage and API handlers.

Curves are synthetic (sine-shaped angles), so these tests check the
alignment logic, not how well it reflects real tennis technique.
"""

import math
import sqlite3
import tempfile
import unittest
from pathlib import Path

import numpy as np
from fastapi import HTTPException

from api import main as api
from blackboard import AnalysisConfig, analyze_pose_frames, compare_with_reference
from blackboard.sources.pose_estimator import series_from_frame_poses
from sessions import SessionStore
from stroke_analysis.curves import CHANNELS, StrokeCurve
from stroke_analysis.dtw import dtw
from stroke_analysis.reference import align, choose_template, compare_to_reference
from tests.synthetic import synthetic_frame_poses
from tests.test_sessions import make_result


def _curve(number: int, before: int = 10, after: int = 10, elbow_offset: float = 0.0,
           knee_offset: float = 0.0) -> StrokeCurve:
    """A stroke with `before` frames up to impact and `after` frames after it.
    The shapes depend on the movement phase, not on the frame count."""
    phase = np.concatenate([np.linspace(-1, 0, before + 1), np.linspace(0, 1, after + 1)[1:]])
    elbow = 120 + 30 * np.sin(phase * math.pi / 2) + elbow_offset
    knee = 150 - 25 * np.cos(phase * math.pi / 2) + knee_offset
    separation = 20 + 15 * np.cos(phase * math.pi)
    speed = 6 * np.exp(-(phase * 3) ** 2)
    return StrokeCurve(
        number=number,
        impact_index=before,
        t_ms=[round((index - before) * 33.3, 1) for index in range(len(phase))],
        channels={
            "elbow_deg": [float(v) for v in elbow],
            "knee_deg": [float(v) for v in knee],
            "separation_deg": [float(v) for v in separation],
            "wrist_speed_mps": [float(v) for v in speed],
        },
    )


class DtwTest(unittest.TestCase):
    def test_identical_curves_align_diagonally(self) -> None:
        a = np.sin(np.linspace(0, 3, 20))[:, None]
        cost, path = dtw(a, a)
        self.assertAlmostEqual(cost, 0.0)
        self.assertEqual(path, [(i, i) for i in range(20)])

    def test_stretched_curve_aligns_better_than_frame_by_frame(self) -> None:
        a = np.sin(np.linspace(0, math.pi, 20))[:, None]
        b = np.sin(np.linspace(0, math.pi, 30))[:, None]
        cost, path = dtw(a, b)
        self.assertEqual(path[0], (0, 0))
        self.assertEqual(path[-1], (19, 29))
        for (i1, j1), (i2, j2) in zip(path, path[1:]):
            self.assertIn((i2 - i1, j2 - j1), {(1, 0), (0, 1), (1, 1)})
        resampled = np.interp(np.linspace(0, 1, 30), np.linspace(0, 1, 20), a[:, 0])
        naive = float(np.abs(resampled - np.sin(np.linspace(0, math.pi, 20)).repeat(2)[:30]).sum())
        self.assertLess(cost / len(path), naive / 30)

    def test_rejects_nan(self) -> None:
        with self.assertRaises(ValueError):
            dtw(np.array([[np.nan]]), np.array([[1.0]]))


class ReferenceComparisonTest(unittest.TestCase):
    def test_template_is_the_typical_stroke(self) -> None:
        curves = [_curve(1, elbow_offset=3), _curve(2, elbow_offset=1), _curve(3, elbow_offset=-2),
                  _curve(4, elbow_offset=40), _curve(5)]
        self.assertEqual(choose_template(curves).number, 2)

    def test_impact_matches_impact(self) -> None:
        user, reference = _curve(1, before=6, after=14), _curve(2, before=12, after=8)
        path = align(user, reference, ("elbow_deg", "knee_deg", "separation_deg"))
        self.assertIn((6, 12), path)

    def test_same_movement_at_different_speed_is_close(self) -> None:
        result = compare_to_reference([_curve(1, before=6, after=14)], [_curve(9, before=12, after=8)])
        self.assertLess(result["deviation_deg_median"], 3.0)
        self.assertEqual(result["reference_stroke"], 9)
        self.assertEqual(result["timing"]["user_forward_swing_ms"], 199.8)
        self.assertEqual(result["timing"]["reference_forward_swing_ms"], 399.6)

    def test_offsets_become_signed_differences(self) -> None:
        result = compare_to_reference([_curve(1, elbow_offset=20, knee_offset=-12)], [_curve(2)])
        by_channel = {item["channel"]: item for item in result["channels"]}
        self.assertAlmostEqual(by_channel["elbow_deg"]["difference"], 20.0, places=1)
        self.assertAlmostEqual(by_channel["elbow_deg"]["mean_abs_difference"], 20.0, places=1)
        self.assertAlmostEqual(by_channel["knee_deg"]["difference"], -12.0, places=1)
        messages = [item["message"] for item in result["differences"]]
        self.assertIn("straighter arm than the reference by about 20°", messages[0])
        self.assertIn("more knee bend", messages[1])
        self.assertIn("close to the reference", messages[2])

    def test_aligned_curve_follows_reference_timeline(self) -> None:
        reference = _curve(2, before=12, after=8)
        result = compare_to_reference([_curve(1, before=6, after=14), _curve(3, elbow_offset=30)], [reference])
        curve = result["aligned_curve"]
        self.assertEqual(curve["user_stroke"], 1)  # the closest stroke
        self.assertEqual(result["closest_stroke"], 1)
        self.assertEqual(len(curve["t_ms"]), reference.length)
        self.assertEqual(set(curve["channels"]), set(CHANNELS))
        self.assertEqual(len(curve["channels"]["elbow_deg"]["user"]), reference.length)

    def test_missing_channel_is_skipped(self) -> None:
        user = _curve(1)
        user.channels["separation_deg"] = [None] * user.length
        result = compare_to_reference([user], [_curve(2)])
        separation = next(c for c in result["channels"] if c["channel"] == "separation_deg")
        self.assertIsNone(separation["user_value"])
        self.assertIsNone(separation["mean_abs_difference"])

    def test_curve_round_trip(self) -> None:
        curve = _curve(5)
        self.assertEqual(StrokeCurve.from_dict(curve.to_dict()), curve)


class ReferenceBlackboardTest(unittest.TestCase):
    def test_analysis_produces_curves_and_reference_mode_runs_one_source(self) -> None:
        board = analyze_pose_frames(series_from_frame_poses(synthetic_frame_poses()), AnalysisConfig())
        self.assertEqual(len(board.stroke_curves), len(board.strokes))
        self.assertEqual(board.stroke_curves[0].number, board.strokes[0].number)

        reference = compare_with_reference([_curve(1)], [_curve(2)])
        self.assertEqual([entry.source for entry in reference.history], ["ReferenceComparator"])
        self.assertIsNotNone(reference.reference_comparison)


class ReferenceStoreAndApiTest(unittest.TestCase):
    def setUp(self) -> None:
        self._dir = tempfile.TemporaryDirectory()
        self.path = Path(self._dir.name) / "sessions.sqlite3"

    def tearDown(self) -> None:
        self._dir.cleanup()

    def _result(self, curves: list[StrokeCurve]) -> dict:
        result = make_result([5.0] * len(curves), [120.0] * len(curves), [])
        result["stroke_curves"] = [curve.to_dict() for curve in curves]
        return result

    def test_old_database_gets_reference_column(self) -> None:
        connection = sqlite3.connect(self.path)
        connection.execute("CREATE TABLE sessions (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, "
                           "stroke_type TEXT NOT NULL, result_json TEXT NOT NULL)")
        connection.execute("INSERT INTO sessions VALUES ('old', '2026-01-01T00:00:00+00:00', 'forehand', '{}')")
        connection.commit()
        connection.close()
        store = SessionStore(self.path)
        try:
            self.assertIsNone(store.get("old").reference_label)
            self.assertEqual(store.set_reference_label("old", "Coach").reference_label, "Coach")
            self.assertIsNone(store.set_reference_label("missing", "Coach"))
        finally:
            store.close()

    def test_mark_and_compare_with_reference(self) -> None:
        store = SessionStore(self.path)
        try:
            player = store.add("forehand", self._result([_curve(1, elbow_offset=15), _curve(2), _curve(3)]))
            coach = store.add("forehand", self._result([_curve(1), _curve(2), _curve(3)]))
            old = store.add("forehand", make_result([5.0], [120.0], []))

            summary = api.mark_reference(coach.id, api.ReferenceLabel(label="  Coach  "), store)
            self.assertEqual(summary.reference_label, "Coach")
            self.assertTrue(summary.has_curves)
            self.assertFalse(api._summary(store.get(old.id)).has_curves)

            comparison = api.compare_with_reference_session(player.id, coach.id, store)
            self.assertEqual(comparison.reference.reference_label, "Coach")
            self.assertEqual(comparison.closest_stroke, 2)
            self.assertIn("same_hand", {w.id for w in comparison.warnings})
            # Curves stay on the server: the session detail does not carry them.
            self.assertNotIn("stroke_curves", api.get_session(player.id, store).model_dump())

            self.assertIsNone(api.unmark_reference(coach.id, store).reference_label)
            for args, status in (((player.id, player.id), 400), ((player.id, old.id), 409),
                                 ((player.id, "missing"), 404)):
                with self.assertRaises(HTTPException) as error:
                    api.compare_with_reference_session(*args, store)
                self.assertEqual(error.exception.status_code, status)
            with self.assertRaises(HTTPException) as missing:
                api.mark_reference("missing", api.ReferenceLabel(label="x"), store)
            self.assertEqual(missing.exception.status_code, 404)
        finally:
            store.close()


if __name__ == "__main__":
    unittest.main()
