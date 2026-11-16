"""Skeleton overlay drawn with OpenCV."""

from __future__ import annotations

import cv2
import numpy as np
from mediapipe.tasks.python import vision

from .pose_estimator import FramePose

CONNECTIONS = [(c.start, c.end) for c in vision.PoseLandmarksConnections.POSE_LANDMARKS]
LINE_COLOR = (53, 230, 163)  # BGR of the app accent #A3E635
POINT_COLOR = (255, 255, 255)
# Points the model itself considers unlikely to be visible are not drawn.
MIN_VISIBILITY = 0.5


def draw_pose(image_bgr: np.ndarray, pose: FramePose) -> np.ndarray:
    annotated = image_bgr.copy()
    height, width = annotated.shape[:2]
    thickness = max(2, round(min(width, height) / 300))

    if not pose.detected:
        cv2.putText(annotated, "No pose detected", (20, 40), cv2.FONT_HERSHEY_SIMPLEX,
                    1.0, (0, 0, 255), 2, cv2.LINE_AA)
        return annotated

    points: dict[int, tuple[int, int]] = {}
    for landmark in pose.landmarks:
        if landmark.visibility is not None and landmark.visibility < MIN_VISIBILITY:
            continue
        points[landmark.id] = (round(landmark.x * width), round(landmark.y * height))

    for start, end in CONNECTIONS:
        if start in points and end in points:
            cv2.line(annotated, points[start], points[end], LINE_COLOR, thickness, cv2.LINE_AA)
    for point in points.values():
        cv2.circle(annotated, point, thickness + 2, POINT_COLOR, -1, cv2.LINE_AA)
    return annotated
