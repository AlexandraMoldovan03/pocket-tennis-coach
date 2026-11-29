"""Strokes + smoothed pose → per-stroke angle curves (reuses stroke_analysis)."""

from __future__ import annotations

from typing import Any

from stroke_analysis.curves import stroke_curve

from ..blackboard import Blackboard
from ..knowledge_source import KnowledgeSource


class StrokeKinematics(KnowledgeSource):
    name = "StrokeKinematics"
    requires = frozenset({"smoothed_pose", "strokes"})
    produces = frozenset({"stroke_curves"})

    def contribute(self, board: Blackboard) -> dict[str, Any]:
        assert board.smoothed_pose is not None and board.strokes is not None
        wrist = board.config.racket_wrist
        return {"stroke_curves": [stroke_curve(board.smoothed_pose, s, wrist) for s in board.strokes]}
