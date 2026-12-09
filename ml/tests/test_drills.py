"""Drill selection and how drills reach the app."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from api import main as api
from blackboard.sources.feedback import FeedbackGenerator
from sessions import SessionStore
from stroke_analysis.drills import drill_for

from test_sessions import make_result


class DrillForTest(unittest.TestCase):
    def test_improvement_items_get_a_drill(self) -> None:
        for feedback_id in ("knee_bend_limited", "rotation_limited", "elbow_consistency"):
            with self.subTest(feedback_id):
                drill = drill_for(feedback_id, {})
                self.assertIsNotNone(drill)
                assert drill is not None
                self.assertTrue(drill.steps)
                self.assertTrue(drill.check)

    def test_strengths_and_recording_notes_get_none(self) -> None:
        for feedback_id in ("knee_bend_present", "contact_arm_style", "camera_view",
                            "wrist_visibility_low", "unknown_future_item"):
            with self.subTest(feedback_id):
                self.assertIsNone(drill_for(feedback_id, {}))

    def test_speed_drill_only_when_speed_varies(self) -> None:
        varies = {"coefficient_of_variation": 0.2, "threshold_cv": 0.15}
        steady = {"coefficient_of_variation": 0.1, "threshold_cv": 0.15}
        self.assertIsNotNone(drill_for("speed_consistency", varies))
        self.assertIsNone(drill_for("speed_consistency", steady))
        self.assertIsNone(drill_for("speed_consistency", {}))

    def test_check_quotes_the_feedback_threshold(self) -> None:
        # The "film again" target must match the threshold that raised the item.
        t = FeedbackGenerator().thresholds
        cases = {
            "knee_bend_limited": f"{t.knee_limited_bend_deg:.0f}°",
            "rotation_limited": f"{t.rotation_limited_deg:.0f}°",
            "elbow_consistency": f"{t.elbow_std_inconsistent_deg:.0f}°",
        }
        for feedback_id, text in cases.items():
            with self.subTest(feedback_id):
                drill = drill_for(feedback_id, {})
                assert drill is not None
                self.assertIn(text, drill.check)
        speed = drill_for("speed_consistency", {"coefficient_of_variation": 1.0, "threshold_cv": 0.15})
        assert speed is not None
        self.assertIn(f"{t.speed_cv_inconsistent * 100:.0f}%", speed.check)


class DrillApiTest(unittest.TestCase):
    def setUp(self) -> None:
        self._dir = tempfile.TemporaryDirectory()
        self.store = SessionStore(Path(self._dir.name) / "sessions.sqlite3")

    def tearDown(self) -> None:
        self.store.close()
        self._dir.cleanup()

    def test_old_session_without_drills_gets_them_when_loaded(self) -> None:
        session = self.store.add("forehand", make_result([5.0], [120.0], ["knee_bend_limited", "no_strokes"]))
        feedback = api.get_session(session.id, self.store).feedback
        self.assertEqual(feedback[0].drill.title if feedback[0].drill else None, "Sit, then lift")
        self.assertIsNone(feedback[1].drill)

    def test_drill_text_in_stored_result_is_ignored(self) -> None:
        result = make_result([5.0], [120.0], ["knee_bend_limited"])
        result["feedback"][0]["drill"] = {"title": "stale"}
        session = self.store.add("forehand", result)
        drill = api.get_session(session.id, self.store).feedback[0].drill
        self.assertEqual(drill.title if drill else None, "Sit, then lift")


if __name__ == "__main__":
    unittest.main()
