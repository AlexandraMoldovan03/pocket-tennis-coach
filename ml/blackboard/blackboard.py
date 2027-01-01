"""Shared analysis state read and written by the knowledge sources."""

from __future__ import annotations

from dataclasses import dataclass, field, fields
from pathlib import Path
from typing import Any, Literal

from stroke_analysis.camera_view import CameraView
from stroke_analysis.confidence import StrokeConfidence
from stroke_analysis.contact import StrokeContact
from stroke_analysis.curves import StrokeCurve
from stroke_analysis.handedness import Hand, for_racket_hand
from stroke_analysis.key_frames import StrokeKeyFrames
from stroke_analysis.landmarks import LandmarkSeries
from stroke_analysis.metrics import SwingMetrics
from stroke_analysis.racket import StrokeRacket
from stroke_analysis.stroke_check import StrokeCheck
from stroke_analysis.stroke_type import StrokeTurn
from stroke_analysis.swings import RIGHT_WRIST, Swing

PoseOrigin = Literal["server_video", "precomputed"]


@dataclass(frozen=True)
class AnalysisConfig:
    """Settings that do not change while an analysis runs."""

    model_path: Path | None = None  # required only when pose must be estimated
    racket_model_path: Path | None = None  # optional; without it the racket is not tracked
    stroke_type: str = "forehand"
    # The racket hand. Landmarks are relabelled before they reach the blackboard
    # (see stroke_analysis.handedness), so `racket_wrist` is right for both hands.
    dominant_hand: Hand = "right"
    racket_wrist: int = RIGHT_WRIST
    min_pose_confidence: float = 0.5
    use_audio: bool = True  # False times the contact by wrist speed only


@dataclass(frozen=True)
class VideoMetadata:
    width: int | None
    height: int | None
    fps: float
    frames: int
    frames_with_pose: int
    duration_ms: float


@dataclass(frozen=True)
class FeedbackItem:
    """One observation, always traceable to the metrics and swings behind it."""

    id: str
    category: Literal["technique", "consistency", "data_quality"]
    title: str
    message: str
    evidence: dict[str, Any]
    # How the observation was reached: a within-session statistic, or a
    # heuristic threshold that still needs validation by a coach.
    basis: Literal["within_session", "heuristic_threshold", "measurement_quality"]


@dataclass(frozen=True)
class Contribution:
    source: str
    wrote: tuple[str, ...]
    duration_ms: float


@dataclass
class Blackboard:
    """Each data field starts as None and is filled by exactly one source.

    Input modes:
    - raw video: `video_path` is set and `PoseEstimator` fills `pose_frames`;
    - precomputed landmarks: `pose_frames` is set from the start (for example
      by a future on-device MediaPipe client) and pose estimation is skipped;
    - reference comparison: `stroke_curves` of a stored session and
      `reference_curves` of a reference session are set from the start, and
      only the ReferenceComparator can contribute.
    """

    config: AnalysisConfig = field(default_factory=AnalysisConfig)

    # Inputs
    video_path: Path | None = None
    reference_curves: list[StrokeCurve] | None = None
    pose_origin: PoseOrigin | None = None

    # Data written by knowledge sources
    video_metadata: VideoMetadata | None = None
    pose_frames: LandmarkSeries | None = None
    smoothed_pose: LandmarkSeries | None = None
    stroke_candidates: list[Swing] | None = None  # impact at peak wrist speed
    strokes: list[Swing] | None = None  # impact moved to the sound of the hit when it was clear
    contacts: list[StrokeContact] | None = None
    stroke_turns: list[StrokeTurn] | None = None  # forehand / backhand / unclassified
    peak_threshold_mps: float | None = None
    camera_view: CameraView | None = None
    stroke_curves: list[StrokeCurve] | None = None
    key_frames: list[StrokeKeyFrames] | None = None
    racket: list[StrokeRacket] | None = None
    stroke_checks: list[StrokeCheck] | None = None
    stroke_confidence: list[StrokeConfidence] | None = None
    metrics: list[SwingMetrics] | None = None
    feedback: list[FeedbackItem] | None = None
    reference_comparison: dict[str, Any] | None = None

    # Execution trace kept for explainability and per-stage timing
    history: list[Contribution] = field(default_factory=list)

    _NON_DATA = frozenset({"config", "history", "pose_origin"})

    @classmethod
    def from_video(cls, video_path: Path, config: AnalysisConfig) -> Blackboard:
        return cls(config=config, video_path=video_path, pose_origin="server_video")

    @classmethod
    def from_landmarks(
        cls,
        pose_frames: LandmarkSeries,
        config: AnalysisConfig,
        video_metadata: VideoMetadata | None = None,
    ) -> Blackboard:
        board = cls(config=config, pose_frames=for_racket_hand(pose_frames, config.dominant_hand),
                    pose_origin="precomputed")
        board.video_metadata = video_metadata or metadata_from_landmarks(pose_frames)
        return board

    @classmethod
    def from_curves(
        cls,
        stroke_curves: list[StrokeCurve],
        reference_curves: list[StrokeCurve],
        config: AnalysisConfig,
    ) -> Blackboard:
        return cls(config=config, stroke_curves=stroke_curves, reference_curves=reference_curves)

    def available(self) -> frozenset[str]:
        return frozenset(
            item.name for item in fields(self)
            if item.name not in self._NON_DATA and not item.name.startswith("_")
            and getattr(self, item.name) is not None
        )

    def write(self, source: str, updates: dict[str, Any], duration_ms: float) -> None:
        for key, value in updates.items():
            if key in self._NON_DATA or not hasattr(self, key):
                raise KeyError(f"{source} tried to write unknown field '{key}'")
            if getattr(self, key) is not None:
                raise ValueError(f"{source} tried to overwrite '{key}'")
            setattr(self, key, value)
        self.history.append(Contribution(source, tuple(updates), duration_ms))


def metadata_from_landmarks(series: LandmarkSeries) -> VideoMetadata:
    """Metadata derivable from landmarks alone; resolution is unknown."""
    import numpy as np

    detected = int(np.any(series.visibility > 0, axis=1).sum())
    if series.frame_count > 1:
        fps = 1000.0 / float(np.median(np.diff(series.timestamps_ms)))
    else:
        fps = 0.0
    return VideoMetadata(
        width=None,
        height=None,
        fps=fps,
        frames=series.frame_count,
        frames_with_pose=detected,
        duration_ms=float(series.timestamps_ms[-1]) if series.frame_count else 0.0,
    )
