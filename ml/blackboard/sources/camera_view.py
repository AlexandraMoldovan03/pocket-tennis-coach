"""Pose + strokes → where the camera stands relative to the player."""

from __future__ import annotations

from typing import Any

from stroke_analysis.camera_view import estimate_camera_view

from ..blackboard import Blackboard
from ..knowledge_source import KnowledgeSource


class CameraViewEstimator(KnowledgeSource):
    """Needs the strokes so it can look at the frames between them, where the
    player is not rotating through a swing."""

    name = "CameraViewEstimator"
    requires = frozenset({"pose_frames", "smoothed_pose", "strokes"})
    produces = frozenset({"camera_view"})

    def contribute(self, board: Blackboard) -> dict[str, Any]:
        assert board.pose_frames is not None and board.smoothed_pose is not None
        assert board.strokes is not None
        return {"camera_view": estimate_camera_view(board.pose_frames, board.smoothed_pose, board.strokes)}
