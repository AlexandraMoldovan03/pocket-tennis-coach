"""Adds swing number and phase labels to the pose video from pose_pipeline."""

from __future__ import annotations

from pathlib import Path

import cv2

from .swings import Swing, phase_at

PHASE_COLORS = {  # BGR
    "forward swing": (0, 200, 255),
    "impact": (0, 0, 255),
    "follow-through": (53, 230, 163),
}


def render_overlay(pose_video: Path, output_path: Path, swings: list[Swing]) -> None:
    capture = cv2.VideoCapture(str(pose_video), cv2.CAP_FFMPEG)
    if not capture.isOpened():
        raise OSError(f"Could not open pose video: {pose_video}")
    fps = capture.get(cv2.CAP_PROP_FPS)
    width = int(capture.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT))
    writer = cv2.VideoWriter(str(output_path), cv2.VideoWriter_fourcc(*"mp4v"), fps, (width, height))

    frame_index = 0
    swing_index = 0
    try:
        while True:
            ok, image = capture.read()
            if not ok:
                break
            while swing_index < len(swings) and frame_index > swings[swing_index].end_frame:
                swing_index += 1
            if swing_index < len(swings):
                swing = swings[swing_index]
                phase = phase_at(swing, frame_index)
                if phase is not None:
                    label = f"Swing {swing.number}: {phase}"
                    cv2.rectangle(image, (0, height - 44), (width, height), (0, 0, 0), -1)
                    cv2.putText(image, label, (12, height - 14), cv2.FONT_HERSHEY_SIMPLEX,
                                0.7, PHASE_COLORS[phase], 2, cv2.LINE_AA)
            writer.write(image)
            frame_index += 1
    finally:
        capture.release()
        writer.release()
