"""Default wiring of the knowledge sources and the two entry points."""

from __future__ import annotations

from pathlib import Path

from stroke_analysis.landmarks import LandmarkSeries

from .blackboard import AnalysisConfig, Blackboard, VideoMetadata
from .controller import Controller
from .sources import (
    BiomechanicsAnalyzer,
    CameraViewEstimator,
    FeedbackGenerator,
    PoseEstimator,
    StrokeDetector,
)

GOAL = frozenset({"video_metadata", "pose_frames", "strokes", "camera_view", "metrics", "feedback"})


def build_controller() -> Controller:
    return Controller(
        [
            PoseEstimator(),
            StrokeDetector(),
            CameraViewEstimator(),
            BiomechanicsAnalyzer(),
            FeedbackGenerator(),
        ],
        goal=GOAL,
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
