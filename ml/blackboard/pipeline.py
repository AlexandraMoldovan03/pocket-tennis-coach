"""Default wiring of the knowledge sources and the entry points."""

from __future__ import annotations

from pathlib import Path

from stroke_analysis.curves import StrokeCurve
from stroke_analysis.landmarks import LandmarkSeries

from .blackboard import AnalysisConfig, Blackboard, VideoMetadata
from .controller import Controller
from .sources import (
    BiomechanicsAnalyzer,
    CameraViewEstimator,
    ContactEstimator,
    FeedbackGenerator,
    KeyFrameExtractor,
    PoseEstimator,
    RacketTracker,
    ReferenceComparator,
    StrokeClassifier,
    StrokeDetector,
    StrokeKinematics,
    StrokeVerifier,
)

GOAL = frozenset({
    "video_metadata", "pose_frames", "strokes", "contacts", "stroke_turns", "camera_view", "stroke_curves", "key_frames",
    "racket", "stroke_checks", "stroke_confidence", "metrics", "feedback",
})
REFERENCE_GOAL = frozenset({"reference_comparison"})


def build_controller(goal: frozenset[str] = GOAL) -> Controller:
    return Controller(
        [
            PoseEstimator(),
            StrokeDetector(),
            ContactEstimator(),
            StrokeClassifier(),
            CameraViewEstimator(),
            StrokeKinematics(),
            KeyFrameExtractor(),
            RacketTracker(),
            StrokeVerifier(),
            BiomechanicsAnalyzer(),
            FeedbackGenerator(),
            ReferenceComparator(),
        ],
        goal=goal,
    )


def analyze_video(video_path: Path, config: AnalysisConfig) -> Blackboard:
    """Raw-video mode: pose is estimated on this machine."""
    return build_controller().run(Blackboard.from_video(video_path, config))


def analyze_pose_frames(
    pose_frames: LandmarkSeries,
    config: AnalysisConfig,
    video_metadata: VideoMetadata | None = None,
) -> Blackboard:
    """Precomputed-landmarks mode: PoseEstimator is skipped.

    This is the entry point a future on-device MediaPipe client would use; no
    such client exists yet, so today it is exercised with landmark CSVs.
    """
    return build_controller().run(Blackboard.from_landmarks(pose_frames, config, video_metadata))


def compare_with_reference(
    stroke_curves: list[StrokeCurve],
    reference_curves: list[StrokeCurve],
    config: AnalysisConfig | None = None,
) -> Blackboard:
    """Reference mode: the same controller and sources, with a different goal.
    Only ReferenceComparator has its inputs, so it is the only one that runs."""
    board = Blackboard.from_curves(stroke_curves, reference_curves, config or AnalysisConfig())
    return build_controller(REFERENCE_GOAL).run(board)
