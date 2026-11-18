"""Swing detection and basic biomechanical metrics from a landmark CSV.

Works on the output of `pose_pipeline`, so pose estimation does not need to run
again. Framework-free, like `pose_pipeline`, for reuse in a future backend.
"""

from .analysis import AnalysisSummary, analyze_landmarks

__all__ = ["AnalysisSummary", "analyze_landmarks"]
