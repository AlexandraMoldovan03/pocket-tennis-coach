"""Where the camera stands relative to the player, estimated from landmarks.

MediaPipe world landmarks are hip-centred but keep the camera's orientation:
x points to the image right and z away from the camera. The direction of the
player's shoulder and hip lines in the x–z plane (seen from above) therefore
tells how far the body is turned away from the camera:

- torso yaw 0°: chest faces the camera (front view);
- torso yaw 90°: one side faces the camera (side view);
- torso yaw 180°: back faces the camera (back view).

The estimate uses frames outside the detected swings, where the player is in a
ready or recovery position, because the body rotates strongly during a stroke.
Depth (z) is the least precise MediaPipe output, so the result is an estimate,
and the class boundaries below are heuristics, not validated values.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Literal

import numpy as np

from .landmarks import LandmarkSeries
from .swings import Swing

NOSE = 0
LEFT_SHOULDER, RIGHT_SHOULDER = 11, 12
LEFT_HIP, RIGHT_HIP = 23, 24
LEFT_ANKLE, RIGHT_ANKLE = 27, 28

MIN_FRAMES = 15  # fewer usable frames than this → view is "unknown"
VISIBILITY_THRESHOLD = 0.5
# Yaw class boundaries in degrees (0 = facing the camera, 180 = back to it).
FRONT_MAX_DEG = 30.0
FRONT_OBLIQUE_MAX_DEG = 60.0
SIDE_MAX_DEG = 120.0
BACK_OBLIQUE_MAX_DEG = 150.0

View = Literal["front", "front_oblique", "side", "back_oblique", "back", "unknown"]


@dataclass(frozen=True)
class CameraView:
    view: View
    torso_yaw_deg: float | None  # 0 = facing the camera, 90 = side, 180 = back
    # Circular standard deviation over the frames used. It mixes camera changes
    # with the player turning between shots, so it is reported, not judged.
    yaw_spread_deg: float | None
    # Side of the body nearer the camera in side and oblique views.
    near_side: Literal["left", "right"] | None
    # Median share of the image height between nose and lowest ankle.
    body_height_fraction: float | None
    # Share of detected frames in which both ankles are visible inside the image.
    feet_visible_fraction: float | None
    frames_used: int


def _classify(yaw: float) -> View:
    if yaw <= FRONT_MAX_DEG:
        return "front"
    if yaw <= FRONT_OBLIQUE_MAX_DEG:
        return "front_oblique"
    if yaw <= SIDE_MAX_DEG:
        return "side"
    if yaw <= BACK_OBLIQUE_MAX_DEG:
        return "back_oblique"
    return "back"


def _outside_swings(frame_count: int, swings: list[Swing]) -> np.ndarray:
    mask = np.ones(frame_count, dtype=bool)
    for swing in swings:
        mask[swing.start_frame:swing.end_frame + 1] = False
    return mask


def _torso_directions(world: np.ndarray) -> np.ndarray:
    """Per-frame angle (radians) of the right-minus-left torso line in the x–z
    plane, averaging the shoulder and hip lines. NaN where a point is missing."""
    lines = []
    for right, left in ((RIGHT_SHOULDER, LEFT_SHOULDER), (RIGHT_HIP, LEFT_HIP)):
        vector = world[:, right, [0, 2]] - world[:, left, [0, 2]]
        length = np.linalg.norm(vector, axis=1, keepdims=True)
        with np.errstate(invalid="ignore", divide="ignore"):
            lines.append(vector / length)
    combined = lines[0] + lines[1]
    return np.arctan2(combined[:, 1], combined[:, 0])


def _body_framing(series: LandmarkSeries) -> tuple[float | None, float | None]:
    visible = series.visibility >= VISIBILITY_THRESHOLD
    detected = np.any(series.visibility > 0, axis=1)
    if not detected.any():
        return None, None

    ankles_y = series.image[:, [LEFT_ANKLE, RIGHT_ANKLE], 1]
    ankles_x = series.image[:, [LEFT_ANKLE, RIGHT_ANKLE], 0]
    inside = (ankles_y >= 0) & (ankles_y <= 1) & (ankles_x >= 0) & (ankles_x <= 1)
    feet_visible = np.all(visible[:, [LEFT_ANKLE, RIGHT_ANKLE]] & inside, axis=1)
    feet_fraction = float(feet_visible[detected].mean())

    usable = feet_visible & visible[:, NOSE]
    if not usable.any():
        return None, feet_fraction
    heights = np.max(ankles_y[usable], axis=1) - series.image[usable, NOSE, 1]
    return float(np.median(heights)), feet_fraction


def estimate_camera_view(
    raw: LandmarkSeries, smoothed: LandmarkSeries, swings: list[Swing]
) -> CameraView:
    """`raw` supplies image coordinates and visibility, `smoothed` the cleaned
    world landmarks (low-visibility points are already NaN there)."""
    body_height, feet_fraction = _body_framing(raw)
    directions = _torso_directions(smoothed.world)
    valid = ~np.isnan(directions)

    chosen = valid & _outside_swings(smoothed.frame_count, swings)
    if chosen.sum() < MIN_FRAMES:
        chosen = valid  # e.g. a clip that is almost all swings
    frames_used = int(chosen.sum())
    if frames_used < MIN_FRAMES:
        return CameraView("unknown", None, None, None, body_height, feet_fraction, frames_used)

    angles = directions[chosen]
    mean_x, mean_z = float(np.cos(angles).mean()), float(np.sin(angles).mean())
    # Clamped: floating-point rounding can push identical angles just above 1.
    resultant = min(math.hypot(mean_x, mean_z), 1.0)
    spread = math.degrees(math.sqrt(-2.0 * math.log(resultant))) if resultant > 0 else 180.0
    mean_angle = math.degrees(math.atan2(mean_z, mean_x))

    # Facing the camera puts the right shoulder on the image left (angle ±180°);
    # back to the camera puts it on the right (angle 0°).
    yaw = 180.0 - abs(mean_angle)
    view = _classify(yaw)
    near_side: Literal["left", "right"] | None = None
    if view not in ("front", "back"):
        # Negative z is nearer the camera, so a negative angle means the right
        # side is the nearer one.
        near_side = "right" if mean_angle < 0 else "left"

    return CameraView(
        view=view,
        torso_yaw_deg=yaw,
        yaw_spread_deg=spread,
        near_side=near_side,
        body_height_fraction=body_height,
        feet_visible_fraction=feet_fraction,
        frames_used=frames_used,
    )
