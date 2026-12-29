"""Strokes + racket path + wrist visibility + camera view → a status and a
confidence score per stroke."""

from __future__ import annotations

from typing import Any

from stroke_analysis.confidence import score_strokes
from stroke_analysis.stroke_check import check_strokes

from ..blackboard import Blackboard
from ..knowledge_source import KnowledgeSource


class StrokeVerifier(KnowledgeSource):
    """Without racket data (no model or no video) the racket list is empty, so
    strokes are only checked for a hidden wrist and are otherwise "unknown"."""

    name = "StrokeVerifier"
    requires = frozenset({"pose_frames", "strokes", "racket", "camera_view"})
    produces = frozenset({"stroke_checks", "stroke_confidence"})

    def contribute(self, board: Blackboard) -> dict[str, Any]:
        assert board.pose_frames is not None and board.strokes is not None
        assert board.racket is not None and board.camera_view is not None
        checks = check_strokes(board.strokes, board.racket, board.pose_frames, board.config.racket_wrist)
        return {"stroke_checks": checks,
                "stroke_confidence": score_strokes(checks, board.racket, board.camera_view)}
