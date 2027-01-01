"""Strokes + smoothed pose → per-stroke metrics (reuses stroke_analysis)."""

from __future__ import annotations

from typing import Any

from stroke_analysis.contact import UNCERTAINTY_MS
from stroke_analysis.metrics import compute_metrics

from ..blackboard import Blackboard
from ..knowledge_source import KnowledgeSource


class BiomechanicsAnalyzer(KnowledgeSource):
    name = "BiomechanicsAnalyzer"
    requires = frozenset({"smoothed_pose", "strokes", "contacts"})
    produces = frozenset({"metrics"})

    def contribute(self, board: Blackboard) -> dict[str, Any]:
        assert board.smoothed_pose is not None and board.strokes is not None and board.contacts is not None
        return {"metrics": [
            compute_metrics(board.smoothed_pose, stroke, UNCERTAINTY_MS[contact.source])
            for stroke, contact in zip(board.strokes, board.contacts, strict=True)
        ]}
