"""Strokes + video → still images of each stroke's key moments."""

from __future__ import annotations

from typing import Any

from stroke_analysis.key_frames import extract_key_frames

from ..blackboard import Blackboard
from ..knowledge_source import KnowledgeSource


class KeyFrameExtractor(KnowledgeSource):
    """Needs the video itself, so with precomputed landmarks (no video) it
    writes an empty list: the rest of the analysis does not depend on it."""

    name = "KeyFrameExtractor"
    requires = frozenset({"pose_frames", "smoothed_pose", "strokes"})
    produces = frozenset({"key_frames"})

    def contribute(self, board: Blackboard) -> dict[str, Any]:
        assert board.pose_frames is not None and board.smoothed_pose is not None and board.strokes is not None
        if board.video_path is None:
            return {"key_frames": []}
        return {"key_frames": extract_key_frames(
            board.video_path, board.pose_frames, board.smoothed_pose, board.strokes,
            board.config.racket_wrist)}
