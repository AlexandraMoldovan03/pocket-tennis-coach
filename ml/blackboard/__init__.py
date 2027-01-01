"""Blackboard architecture for stroke analysis.

Knowledge sources (PoseEstimator, StrokeDetector, ContactEstimator,
CameraViewEstimator, StrokeKinematics, BiomechanicsAnalyzer, FeedbackGenerator, ReferenceComparator)
read and write a shared Blackboard; the Controller runs whichever source has
its inputs available. Framework-free: no FastAPI, Expo or
networking here.
"""

from .blackboard import AnalysisConfig, Blackboard, Contribution, FeedbackItem, VideoMetadata
from .controller import Controller, ControllerError
from .knowledge_source import KnowledgeSource
from .pipeline import analyze_pose_frames, analyze_video, build_controller, compare_with_reference

__all__ = [
    "AnalysisConfig",
    "Blackboard",
    "Contribution",
    "Controller",
    "ControllerError",
    "FeedbackItem",
    "KnowledgeSource",
    "VideoMetadata",
    "analyze_pose_frames",
    "analyze_video",
    "build_controller",
    "compare_with_reference",
]
