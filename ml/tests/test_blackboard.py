"""Unit tests for the Blackboard, knowledge sources and Controller."""

import unittest
from pathlib import Path
from typing import Any

import numpy as np

from blackboard import AnalysisConfig, Blackboard, Controller, ControllerError, KnowledgeSource
from blackboard.pipeline import GOAL, analyze_pose_frames, build_controller
from blackboard.sources import (
    BiomechanicsAnalyzer,
    CameraViewEstimator,
    FeedbackGenerator,
    PoseEstimator,
    ContactEstimator,
    StrokeDetector,
)
from blackboard.sources.pose_estimator import series_from_frame_poses
from stroke_analysis.landmarks import clean
from stroke_analysis.metrics import compute_metrics
from stroke_analysis.swings import detect_swings
from tests.synthetic import synthetic_frame_poses


def _series():
    return series_from_frame_poses(synthetic_frame_poses())


class BlackboardTest(unittest.TestCase):
    def test_from_video_has_only_inputs(self) -> None:
        board = Blackboard.from_video(Path("clip.mp4"), AnalysisConfig())
        self.assertEqual(board.available(), {"video_path"})
        self.assertEqual(board.pose_origin, "server_video")

    def test_from_landmarks_derives_metadata(self) -> None:
        board = Blackboard.from_landmarks(_series(), AnalysisConfig())
        self.assertEqual(board.available(), {"pose_frames", "video_metadata"})
        self.assertEqual(board.pose_origin, "precomputed")
        self.assertEqual(board.video_metadata.frames, 300)
        self.assertAlmostEqual(board.video_metadata.fps, 30.0, places=3)
        self.assertIsNone(board.video_metadata.width)

    def test_write_records_history(self) -> None:
        board = Blackboard()
        board.write("Source", {"strokes": []}, 1.5)
        self.assertEqual(board.strokes, [])
        self.assertEqual(board.history[0].source, "Source")
        self.assertEqual(board.history[0].wrote, ("strokes",))

    def test_write_refuses_overwrite_and_unknown_fields(self) -> None:
        board = Blackboard()
        board.write("A", {"strokes": []}, 0)
        with self.assertRaises(ValueError):
            board.write("B", {"strokes": []}, 0)
        with self.assertRaises(KeyError):
            board.write("B", {"not_a_field": 1}, 0)
        with self.assertRaises(KeyError):
            board.write("B", {"config": AnalysisConfig()}, 0)


class KnowledgeSourceTest(unittest.TestCase):
    def test_can_contribute_follows_requires_and_produces(self) -> None:
        detector = StrokeDetector()
        self.assertFalse(detector.can_contribute(Blackboard()))
        board = Blackboard.from_landmarks(_series(), AnalysisConfig())
        self.assertTrue(detector.can_contribute(board))
        board.write("x", detector.contribute(board), 0)
        self.assertFalse(detector.can_contribute(board))

    def test_pose_estimator_skipped_for_precomputed_landmarks(self) -> None:
        board = Blackboard.from_landmarks(_series(), AnalysisConfig())
        board.video_path = Path("clip.mp4")
        self.assertFalse(PoseEstimator().can_contribute(board))

    def test_pose_estimator_requires_model_path(self) -> None:
        board = Blackboard.from_video(Path("clip.mp4"), AnalysisConfig(model_path=None))
        with self.assertRaises(ValueError):
            PoseEstimator().contribute(board)

    def test_sources_reuse_existing_algorithms(self) -> None:
        series = _series()
        board = Blackboard.from_landmarks(series, AnalysisConfig())
        board.write("StrokeDetector", StrokeDetector().contribute(board), 0)
        board.write("ContactEstimator", ContactEstimator().contribute(board), 0)
        board.write("BiomechanicsAnalyzer", BiomechanicsAnalyzer().contribute(board), 0)

        expected_swings, _ = detect_swings(clean(series))
        self.assertEqual(board.strokes, expected_swings)
        self.assertEqual(len(board.strokes), 3)
        expected_metrics = [compute_metrics(clean(series), swing) for swing in expected_swings]
        self.assertEqual(board.metrics, expected_metrics)

    def test_series_from_frame_poses_layout(self) -> None:
        series = _series()
        self.assertEqual(series.world.shape, (300, 33, 3))
        self.assertEqual(series.image.shape, (300, 33, 2))
        self.assertTrue(np.all(series.visibility == 0.95))


class FeedbackGeneratorTest(unittest.TestCase):
    def _board(self) -> Blackboard:
        board = Blackboard.from_landmarks(_series(), AnalysisConfig())
        board.write("StrokeDetector", StrokeDetector().contribute(board), 0)
        board.write("ContactEstimator", ContactEstimator().contribute(board), 0)
        board.write("CameraViewEstimator", CameraViewEstimator().contribute(board), 0)
        board.write("BiomechanicsAnalyzer", BiomechanicsAnalyzer().contribute(board), 0)
        return board

    def test_every_item_has_evidence_and_basis(self) -> None:
        feedback = FeedbackGenerator().contribute(self._board())["feedback"]
        self.assertTrue(feedback)
        for item in feedback:
            self.assertTrue(item.evidence)
            self.assertIn(item.basis, {"within_session", "heuristic_threshold", "measurement_quality"})

    def test_no_strokes_is_reported(self) -> None:
        board = Blackboard.from_landmarks(_series(), AnalysisConfig())
        board.write("x", {"smoothed_pose": board.pose_frames, "strokes": [],
                          "peak_threshold_mps": 2.0, "metrics": []}, 0)
        board.write("CameraViewEstimator", CameraViewEstimator().contribute(board), 0)
        ids = [item.id for item in FeedbackGenerator().contribute(board)["feedback"]]
        self.assertIn("no_strokes", ids)
        self.assertNotIn("speed_consistency", ids)


class _Recorder(KnowledgeSource):
    def __init__(self, name: str, requires: set[str], produces: dict[str, Any], log: list[str]):
        self.name = name  # type: ignore[misc]
        self.requires = frozenset(requires)  # type: ignore[misc]
        self.produces = frozenset(produces)  # type: ignore[misc]
        self._values = produces
        self._log = log

    def contribute(self, board: Blackboard) -> dict[str, Any]:
        self._log.append(self.name)
        return dict(self._values)


class ControllerTest(unittest.TestCase):
    def test_runs_sources_in_dependency_order(self) -> None:
        log: list[str] = []
        sources = [  # deliberately listed in reverse order
            _Recorder("C", {"metrics"}, {"feedback": []}, log),
            _Recorder("B", {"strokes"}, {"metrics": []}, log),
            _Recorder("A", {"video_path"}, {"strokes": []}, log),
        ]
        board = Controller(sources, goal=frozenset({"feedback"})).run(
            Blackboard(video_path=Path("clip.mp4")))
        self.assertEqual(log, ["A", "B", "C"])
        self.assertEqual([entry.source for entry in board.history], ["A", "B", "C"])

    def test_failure_keeps_partial_results(self) -> None:
        class Failing(KnowledgeSource):
            name = "Failing"
            requires = frozenset({"strokes"})
            produces = frozenset({"metrics"})

            def contribute(self, board: Blackboard) -> dict[str, Any]:
                raise RuntimeError("boom")

        log: list[str] = []
        controller = Controller([_Recorder("A", {"video_path"}, {"strokes": []}, log), Failing()],
                                goal=frozenset({"metrics"}))
        with self.assertRaises(ControllerError) as context:
            controller.run(Blackboard(video_path=Path("clip.mp4")))
        self.assertEqual(context.exception.board.strokes, [])
        self.assertIsInstance(context.exception.__cause__, RuntimeError)

    def test_missing_goal_raises(self) -> None:
        controller = Controller([StrokeDetector()], goal=frozenset({"feedback"}))
        with self.assertRaises(ControllerError):
            controller.run(Blackboard())

    def test_source_missing_declared_output_raises(self) -> None:
        source = _Recorder("A", {"video_path"}, {}, [])
        source.produces = frozenset({"strokes"})  # type: ignore[misc]
        with self.assertRaises(ControllerError):
            Controller([source], goal=frozenset()).run(Blackboard(video_path=Path("x.mp4")))

    def test_duplicate_names_rejected(self) -> None:
        with self.assertRaises(ValueError):
            Controller([StrokeDetector(), StrokeDetector()], goal=frozenset())

    def test_default_pipeline_on_precomputed_landmarks(self) -> None:
        board = analyze_pose_frames(_series(), AnalysisConfig())
        self.assertTrue(GOAL <= board.available())
        self.assertEqual([entry.source for entry in board.history],
                         ["StrokeDetector", "ContactEstimator", "StrokeClassifier", "CameraViewEstimator", "StrokeKinematics",
                          "KeyFrameExtractor", "RacketTracker", "StrokeVerifier",
                          "BiomechanicsAnalyzer", "FeedbackGenerator"])
        self.assertEqual(board.key_frames, [])  # no video, so no images
        self.assertEqual(board.racket, [])  # no video, so no racket
        self.assertTrue(all(c.status in ("unknown", "wrist_hidden") for c in board.stroke_checks))
        self.assertIsNone(board.reference_comparison)  # no reference was given
        self.assertEqual(len(build_controller()._sources), 12)


if __name__ == "__main__":
    unittest.main()
