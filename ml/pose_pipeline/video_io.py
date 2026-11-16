"""Video reading and writing with OpenCV."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Iterator

import cv2
import numpy as np

SUPPORTED_EXTENSIONS = {".mp4", ".mov", ".m4v"}


class InvalidVideoError(Exception):
    """The file is missing, unsupported or cannot be decoded."""


@dataclass(frozen=True)
class VideoInfo:
    width: int
    height: int
    fps: float
    frame_count: int


@dataclass(frozen=True)
class Frame:
    index: int
    timestamp_ms: float
    image_bgr: np.ndarray


class VideoReader:
    """Iterates decoded frames with their presentation timestamps.

    OpenCV's FFmpeg backend applies the rotation stored by iPhones, so frames
    come out upright and `width`/`height` describe the decoded frame.
    """

    def __init__(self, path: Path) -> None:
        if not path.is_file():
            raise InvalidVideoError(f"File not found: {path}")
        if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
            raise InvalidVideoError(f"Unsupported file type '{path.suffix}'. Use MP4 or MOV.")

        self._capture = cv2.VideoCapture(str(path), cv2.CAP_FFMPEG)
        if not self._capture.isOpened():
            raise InvalidVideoError(f"OpenCV could not open the video: {path}")

        ok, first = self._capture.read()
        if not ok or first is None:
            self._capture.release()
            raise InvalidVideoError(f"The video contains no decodable frames: {path}")
        self._first_frame = first
        self._first_timestamp_ms = self._capture.get(cv2.CAP_PROP_POS_MSEC)

        fps = self._capture.get(cv2.CAP_PROP_FPS)
        if not fps or fps <= 0 or np.isnan(fps):
            self._capture.release()
            raise InvalidVideoError("The video does not report a valid frame rate.")

        self.info = VideoInfo(
            width=first.shape[1],
            height=first.shape[0],
            fps=fps,
            frame_count=int(self._capture.get(cv2.CAP_PROP_FRAME_COUNT)),
        )

    def frames(self) -> Iterator[Frame]:
        index = 0
        image, timestamp = self._first_frame, self._first_timestamp_ms
        while image is not None:
            yield Frame(index, self._timestamp_for(index, timestamp), image)
            index += 1
            ok, image = self._capture.read()
            if not ok:
                break
            timestamp = self._capture.get(cv2.CAP_PROP_POS_MSEC)

    def _timestamp_for(self, index: int, reported_ms: float) -> float:
        # Prefer the container timestamp (correct for variable frame rate);
        # fall back to index / fps if the backend reports nothing useful.
        if index == 0 or reported_ms > 0:
            return max(reported_ms, 0.0)
        return index * 1000.0 / self.info.fps

    def close(self) -> None:
        self._capture.release()

    def __enter__(self) -> VideoReader:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()


class VideoWriter:
    """Writes annotated frames to an MP4 file."""

    def __init__(self, path: Path, info: VideoInfo) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        fourcc = cv2.VideoWriter_fourcc(*"mp4v")
        self._writer = cv2.VideoWriter(str(path), fourcc, info.fps, (info.width, info.height))
        if not self._writer.isOpened():
            raise OSError(f"Could not create output video: {path}")

    def write(self, image_bgr: np.ndarray) -> None:
        self._writer.write(image_bgr)

    def close(self) -> None:
        self._writer.release()

    def __enter__(self) -> VideoWriter:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()
