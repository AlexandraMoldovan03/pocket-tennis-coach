"""Strokes + video → racket tip drop and low-to-high path per stroke."""

from __future__ import annotations

from typing import Any

from stroke_analysis.racket import track_racket

from ..blackboard import Blackboard
from ..knowledge_source import KnowledgeSource


class RacketTracker(KnowledgeSource):
    """Needs the video and the racket detection model. Without either it writes
    an empty list, so the rest of the analysis does not depend on it."""

    name = "RacketTracker"
    requires = frozenset({"pose_frames", "strokes"})
    produces = frozenset({"racket"})

    def contribute(self, board: Blackboard) -> dict[str, Any]:
        assert board.pose_frames is not None and board.strokes is not None
        model = board.config.racket_model_path
        if board.video_path is None or model is None or not model.is_file():
            return {"racket": []}
        return {"racket": track_racket(
            board.video_path, board.pose_frames, board.strokes, model, board.config.racket_wrist)}
