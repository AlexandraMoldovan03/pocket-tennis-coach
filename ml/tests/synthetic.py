"""Synthetic pose data shared by tests. It exercises the code paths only and
says nothing about real tennis strokes."""

from __future__ import annotations

import numpy as np

from pose_pipeline.pose_estimator import LANDMARK_NAMES, FramePose, Landmark
from stroke_analysis.swings import RIGHT_WRIST


def synthetic_frame_poses(
    frames: int = 300,
    fps: float = 30.0,
    swing_frames: tuple[int, ...] = (60, 150, 240),
    seed: int = 0,
) -> list[FramePose]:
    rng = np.random.default_rng(seed)
    base = rng.uniform(-0.5, 0.5, size=(33, 3))
    wrist_x = np.cumsum(rng.normal(0, 0.003, frames))
    for start in swing_frames:
        wrist_x[start:] += np.clip(np.arange(frames - start) / 6, 0, 1) * 0.6

    poses = []
    for index in range(frames):
        world = base + rng.normal(0, 0.002, size=(33, 3))
        world[RIGHT_WRIST, 0] = wrist_x[index]
        landmarks = [
            Landmark(
                id=i,
                name=LANDMARK_NAMES[i],
                x=0.5 + world[i, 0] / 4,
                y=0.5 + world[i, 1] / 4,
                z=world[i, 2],
                visibility=0.95,
                presence=0.95,
                world_x=float(world[i, 0]),
                world_y=float(world[i, 1]),
                world_z=float(world[i, 2]),
            )
            for i in range(33)
        ]
        poses.append(FramePose(index, index * 1000.0 / fps, landmarks))
    return poses
