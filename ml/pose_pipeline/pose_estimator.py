"""MediaPipe Pose Landmarker (Tasks API) in VIDEO running mode."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import BaseOptions
from mediapipe.tasks.python import vision

LANDMARK_NAMES: list[str] = [landmark.name.lower() for landmark in vision.PoseLandmark]


@dataclass(frozen=True)
class Landmark:
    id: int
    name: str
    # Normalized image coordinates (0..1); z is relative depth to the hips.
    x: float
    y: float
    z: float
    visibility: float | None
    presence: float | None
    # Metric 3D coordinates centred on the hips.
    world_x: float | None
    world_y: float | None
    world_z: float | None


@dataclass(frozen=True)
class FramePose:
    frame_index: int
    timestamp_ms: float
    landmarks: list[Landmark]  # empty when no person was detected

    @property
    def detected(self) -> bool:
        return bool(self.landmarks)


class PoseEstimator:
    """Wraps PoseLandmarker; one instance processes one video in order."""

    def __init__(self, model_path: Path, min_confidence: float = 0.5) -> None:
        if not model_path.is_file():
            raise FileNotFoundError(f"Pose model not found: {model_path}")
        options = vision.PoseLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=str(model_path)),
            running_mode=vision.RunningMode.VIDEO,
            num_poses=1,
            min_pose_detection_confidence=min_confidence,
            min_pose_presence_confidence=min_confidence,
            min_tracking_confidence=min_confidence,
        )
        self._landmarker = vision.PoseLandmarker.create_from_options(options)
        self._last_timestamp_ms = -1

    def detect(self, frame_index: int, timestamp_ms: float, image_bgr: np.ndarray) -> FramePose:
        # VIDEO mode requires strictly increasing integer timestamps.
        mp_timestamp = max(int(round(timestamp_ms)), self._last_timestamp_ms + 1)
        self._last_timestamp_ms = mp_timestamp

        image_rgb = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2RGB)
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=image_rgb)
        result = self._landmarker.detect_for_video(mp_image, mp_timestamp)

        if not result.pose_landmarks:
            return FramePose(frame_index, timestamp_ms, [])

        image_landmarks = result.pose_landmarks[0]
        world_landmarks = result.pose_world_landmarks[0] if result.pose_world_landmarks else []
        landmarks = []
        for landmark_id, point in enumerate(image_landmarks):
            world = world_landmarks[landmark_id] if landmark_id < len(world_landmarks) else None
            landmarks.append(
                Landmark(
                    id=landmark_id,
                    name=LANDMARK_NAMES[landmark_id],
                    x=point.x,
                    y=point.y,
                    z=point.z,
                    visibility=point.visibility,
                    presence=point.presence,
                    world_x=world.x if world else None,
                    world_y=world.y if world else None,
                    world_z=world.z if world else None,
                )
            )
        return FramePose(frame_index, timestamp_ms, landmarks)

    def close(self) -> None:
        self._landmarker.close()

    def __enter__(self) -> PoseEstimator:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()
