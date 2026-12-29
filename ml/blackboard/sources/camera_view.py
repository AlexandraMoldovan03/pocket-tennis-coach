"""Pose + strokes → where the camera stands relative to the player."""

from __future__ import annotations

from dataclasses import replace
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
        view = estimate_camera_view(board.pose_frames, board.smoothed_pose, board.strokes)
        if board.config.dominant_hand == "left" and view.near_side is not None:
            # The landmarks are relabelled for a left-handed player; report the real side.
            view = replace(view, near_side="left" if view.near_side == "right" else "right")
        return {"camera_view": view}
