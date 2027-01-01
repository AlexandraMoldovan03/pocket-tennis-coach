"""Strokes + pose → forehand, backhand or unclassified for each stroke."""

from __future__ import annotations

from typing import Any

from stroke_analysis.stroke_type import classify_strokes

from ..blackboard import Blackboard
from ..knowledge_source import KnowledgeSource


class StrokeClassifier(KnowledgeSource):
    name = "StrokeClassifier"
    requires = frozenset({"smoothed_pose", "strokes"})
    produces = frozenset({"stroke_turns"})

    def contribute(self, board: Blackboard) -> dict[str, Any]:
        assert board.smoothed_pose is not None and board.strokes is not None
        return {"stroke_turns": classify_strokes(board.strokes, board.smoothed_pose, board.config.racket_wrist)}
