"""Session history: storage, comparison and the API handlers (called directly)."""

from __future__ import annotations

import tempfile
import time
import unittest
from pathlib import Path
from typing import Any

from fastapi import HTTPException

from api import main as api
from sessions import FrameStore, SessionStore, compare_results


def make_result(speeds: list[float], elbows: list[float | None], feedback_ids: list[str],
                width: int = 1080, fps: float = 30.0) -> dict[str, Any]:
    return {
        "stroke_type": "forehand",
        "video": {"width": width, "height": 1920, "fps": fps, "frames": 300,
                  "frames_with_pose": 300, "duration_ms": 10000.0},
        "swings": [
            {"number": index + 1, "impact_ms": 1000.0 * (index + 1), "forward_swing_ms": 200.0,
             "follow_through_ms": 300.0, "peak_wrist_speed_mps_est": speed,
             "elbow_angle_at_impact_deg": elbow, "min_right_knee_angle_deg": 130.0,
             "shoulder_hip_separation_at_impact_deg": None, "max_shoulder_hip_separation_deg": 25.0}
            for index, (speed, elbow) in enumerate(zip(speeds, elbows))
        ],
        "processing_ms": 1000.0,
        "feedback": [
            {"id": key, "category": "technique", "title": key.replace("_", " "), "message": "m",
             "evidence": {}, "basis": "within_session"}
            for key in feedback_ids
        ],
    }


class TempStoreCase(unittest.TestCase):
    def setUp(self) -> None:
        self._dir = tempfile.TemporaryDirectory()
        self.store = SessionStore(Path(self._dir.name) / "nested" / "sessions.sqlite3")

    def tearDown(self) -> None:
        self.store.close()
        self._dir.cleanup()


class SessionStoreTest(TempStoreCase):
    def test_round_trip_and_newest_first(self) -> None:
        first = self.store.add("forehand", make_result([5.0], [120.0], []))
        time.sleep(1.1)  # created_at has one-second resolution
        second = self.store.add("backhand", make_result([6.0], [130.0], []))

        self.assertEqual(self.store.get(first.id).result["swings"][0]["peak_wrist_speed_mps_est"], 5.0)
        self.assertEqual([s.id for s in self.store.list()], [second.id, first.id])

    def test_delete(self) -> None:
        session = self.store.add("forehand", make_result([5.0], [120.0], []))
        self.assertTrue(self.store.delete(session.id))
        self.assertIsNone(self.store.get(session.id))
        self.assertFalse(self.store.delete(session.id))

    def test_persists_across_connections(self) -> None:
        path = Path(self._dir.name) / "nested" / "sessions.sqlite3"
        session = self.store.add("forehand", make_result([5.0], [120.0], []))
        reopened = SessionStore(path)
        try:
            self.assertIsNotNone(reopened.get(session.id))
        finally:
            reopened.close()


class CompareResultsTest(unittest.TestCase):
    def test_median_and_spread_changes(self) -> None:
        baseline = make_result([5.0, 5.0, 6.0], [110.0, 120.0, 130.0], ["knee_bend_limited", "resolution_low"])
        current = make_result([6.0, 6.5, 7.0], [140.0, 140.0, None], ["knee_bend_present", "resolution_low"])

        comparison = compare_results(baseline, current)
        speed = next(m for m in comparison["metrics"] if m["metric"] == "peak_wrist_speed_mps_est")
        elbow = next(m for m in comparison["metrics"] if m["metric"] == "elbow_angle_at_impact_deg")

        self.assertEqual(speed["baseline"]["median"], 5.0)
        self.assertEqual(speed["current"]["median"], 6.5)
        self.assertEqual(speed["median_change"], 1.5)
        # Missing values are skipped, not treated as zero.
        self.assertEqual(elbow["current"]["strokes"], 2)
        self.assertEqual(elbow["median_change"], 20.0)
        self.assertEqual(elbow["current"]["std"], 0.0)
        self.assertEqual([f["id"] for f in comparison["feedback_only_in_baseline"]], ["knee_bend_limited"])
        self.assertEqual([f["id"] for f in comparison["feedback_only_in_current"]], ["knee_bend_present"])

    def test_metric_without_values(self) -> None:
        comparison = compare_results(make_result([5.0] * 3, [120.0] * 3, []), make_result([5.0] * 3, [120.0] * 3, []))
        separation = next(m for m in comparison["metrics"] if m["metric"] == "shoulder_hip_separation_at_impact_deg")
        self.assertEqual(separation["baseline"]["strokes"], 0)
        self.assertIsNone(separation["median_change"])
        self.assertIsNone(separation["std_change"])

    def test_warnings_for_different_conditions(self) -> None:
        baseline = make_result([5.0], [120.0], [], width=720, fps=30.0)
        current = make_result([5.0] * 3, [120.0] * 3, [], width=1080, fps=60.0)
        current["stroke_type"] = "backhand"

        ids = {w["id"] for w in compare_results(baseline, current)["warnings"]}
        self.assertEqual(ids, {"different_stroke_type", "few_strokes", "different_resolution",
                               "different_frame_rate", "camera_angle"})

    def test_same_conditions_keep_only_camera_note(self) -> None:
        result = make_result([5.0] * 3, [120.0] * 3, [])
        ids = [w["id"] for w in compare_results(result, result)["warnings"]]
        self.assertEqual(ids, ["camera_angle"])


class SessionApiTest(TempStoreCase):
    def test_list_get_compare_delete(self) -> None:
        older = self.store.add("forehand", make_result([5.0, 6.0, 7.0], [120.0] * 3, []))
        time.sleep(1.1)
        newer = self.store.add("forehand", make_result([7.0, 8.0, 9.0], [125.0] * 3, []))

        summaries = api.list_sessions(self.store)
        self.assertEqual([s.id for s in summaries], [newer.id, older.id])
        self.assertEqual(summaries[1].median_peak_wrist_speed_mps, 6.0)
        self.assertEqual(summaries[0].swing_count, 3)

        detail = api.get_session(older.id, self.store)
        self.assertEqual(detail.session_id, older.id)
        self.assertEqual(len(detail.swings), 3)

        # Argument order does not matter: the older session is the baseline.
        comparison = api.compare_sessions(newer.id, older.id, self.store)
        self.assertEqual(comparison.baseline.id, older.id)
        self.assertEqual(comparison.metrics[0].median_change, 2.0)

        frames = FrameStore(Path(self._dir.name) / "frames")
        self.assertEqual(api.delete_session(older.id, self.store, frames).status_code, 204)
        with self.assertRaises(HTTPException) as missing:
            api.get_session(older.id, self.store)
        self.assertEqual(missing.exception.status_code, 404)

    def test_compare_rejects_same_or_unknown_session(self) -> None:
        session = self.store.add("forehand", make_result([5.0], [120.0], []))
        with self.assertRaises(HTTPException) as same:
            api.compare_sessions(session.id, session.id, self.store)
        self.assertEqual(same.exception.status_code, 400)
        with self.assertRaises(HTTPException) as unknown:
            api.compare_sessions(session.id, "missing", self.store)
        self.assertEqual(unknown.exception.status_code, 404)

    def test_stored_result_matches_response_schema(self) -> None:
        # What create_analysis stores must be loadable as an AnalysisResponse.
        response = api.AnalysisResponse(**make_result([5.0], [None], ["no_strokes"]))
        session = self.store.add("forehand", response.model_dump(exclude={"session_id", "created_at"}))
        self.assertEqual(api.get_session(session.id, self.store).feedback[0].id, "no_strokes")


class ContactMethodWarningTest(unittest.TestCase):
    def test_sessions_timed_in_different_ways_are_flagged(self) -> None:
        old = make_result([5.0, 5.0, 5.0], [120.0, 120.0, 120.0], [])
        new = make_result([5.0, 5.0, 5.0], [120.0, 120.0, 120.0], [])
        ids = [w["id"] for w in compare_results(old, new)["warnings"]]
        self.assertNotIn("different_contact_method", ids)
        for swing in new["swings"]:
            swing["contact_source"] = "sound_and_motion"
        ids = [w["id"] for w in compare_results(old, new)["warnings"]]
        self.assertIn("different_contact_method", ids)


if __name__ == "__main__":
    unittest.main()
