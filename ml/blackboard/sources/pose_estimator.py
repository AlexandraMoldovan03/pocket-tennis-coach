"""Server-side pose estimation: raw video → per-frame landmarks."""

from __future__ import annotations

from typing import Any

import numpy as np

from pose_pipeline.pose_estimator import FramePose
from pose_pipeline.pose_estimator import PoseEstimator as MediaPipePoseEstimator
from pose_pipeline.video_io import VideoReader
from stroke_analysis.handedness import for_racket_hand
from stroke_analysis.landmarks import NUM_LANDMARKS, LandmarkSeries

from ..blackboard import Blackboard, VideoMetadata
from ..knowledge_source import KnowledgeSource


def series_from_frame_poses(poses: list[FramePose]) -> LandmarkSeries:
    """Same layout as `stroke_analysis.load_landmarks`, built in memory."""
    count = len(poses)
    timestamps = np.array([pose.timestamp_ms for pose in poses], dtype=float)
    world = np.full((count, NUM_LANDMARKS, 3), np.nan)
    image = np.full((count, NUM_LANDMARKS, 2), np.nan)
    visibility = np.zeros((count, NUM_LANDMARKS))
    for frame, pose in enumerate(poses):
        for landmark in pose.landmarks:
            image[frame, landmark.id] = (landmark.x, landmark.y)
            visibility[frame, landmark.id] = landmark.visibility or 0.0
            if landmark.world_x is not None:
                world[frame, landmark.id] = (landmark.world_x, landmark.world_y, landmark.world_z)
    return LandmarkSeries(timestamps, world, image, visibility)


class PoseEstimator(KnowledgeSource):
    """Runs MediaPipe Pose Landmarker on the server. Skipped automatically when
    landmarks were supplied up front (precomputed / future on-device mode)."""

    name = "PoseEstimator"
    requires = frozenset({"video_path"})
    produces = frozenset({"pose_frames", "video_metadata"})

    def can_contribute(self, board: Blackboard) -> bool:
        return super().can_contribute(board) and board.pose_frames is None

    def contribute(self, board: Blackboard) -> dict[str, Any]:
        config = board.config
        if config.model_path is None:
            raise ValueError("AnalysisConfig.model_path is required to estimate pose")
        assert board.video_path is not None

        poses: list[FramePose] = []
        with VideoReader(board.video_path) as reader, \
                MediaPipePoseEstimator(config.model_path, config.min_pose_confidence) as estimator:
            for frame in reader.frames():
                poses.append(estimator.detect(frame.index, frame.timestamp_ms, frame.image_bgr))
            info = reader.info

        return {
            "pose_frames": for_racket_hand(series_from_frame_poses(poses), config.dominant_hand),
            "video_metadata": VideoMetadata(
                width=info.width,
                height=info.height,
                fps=info.fps,
                frames=len(poses),
                frames_with_pose=sum(pose.detected for pose in poses),
                duration_ms=poses[-1].timestamp_ms if poses else 0.0,
            ),
        }
