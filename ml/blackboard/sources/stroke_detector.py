"""Pose sequence → stroke candidates, timed by peak wrist speed (reuses stroke_analysis)."""

from __future__ import annotations

from typing import Any

from stroke_analysis.landmarks import clean
from stroke_analysis.swings import detect_swings

from ..blackboard import Blackboard
from ..knowledge_source import KnowledgeSource


class StrokeDetector(KnowledgeSource):
    name = "StrokeDetector"
    requires = frozenset({"pose_frames"})
    produces = frozenset({"smoothed_pose", "stroke_candidates", "peak_threshold_mps"})

    def contribute(self, board: Blackboard) -> dict[str, Any]:
        assert board.pose_frames is not None
        smoothed = clean(board.pose_frames)
        strokes, threshold = detect_swings(smoothed, board.config.racket_wrist)
        return {"smoothed_pose": smoothed, "stroke_candidates": strokes, "peak_threshold_mps": threshold}
