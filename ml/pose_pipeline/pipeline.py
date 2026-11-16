"""End-to-end processing of one video: read → detect → draw → export."""

from __future__ import annotations

import logging
from dataclasses import asdict, dataclass
from pathlib import Path

from .drawing import draw_pose
from .export import LandmarkCsvWriter
from .pose_estimator import FramePose, PoseEstimator
from .video_io import VideoReader, VideoWriter

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class ProcessingSummary:
    input_path: str
    output_video_path: str
    output_csv_path: str
    width: int
    height: int
    fps: float
    frames_processed: int
    frames_with_pose: int
    frames_failed: int
    duration_ms: float

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


def process_video(
    input_path: Path,
    output_dir: Path,
    model_path: Path,
    min_confidence: float = 0.5,
) -> ProcessingSummary:
    """Raises InvalidVideoError for unreadable input and FileNotFoundError for a
    missing model. A frame that fails inside MediaPipe is logged, written without
    an overlay, exported as `pose_detected=0` and counted in `frames_failed`."""
    output_video = output_dir / f"{input_path.stem}_pose.mp4"
    output_csv = output_dir / f"{input_path.stem}_landmarks.csv"

    frames_processed = frames_with_pose = frames_failed = 0
    last_timestamp_ms = 0.0

    with VideoReader(input_path) as reader, \
            PoseEstimator(model_path, min_confidence) as estimator, \
            VideoWriter(output_video, reader.info) as writer, \
            LandmarkCsvWriter(output_csv) as csv_writer:
        for frame in reader.frames():
            try:
                pose = estimator.detect(frame.index, frame.timestamp_ms, frame.image_bgr)
            except Exception:  # noqa: BLE001 - one bad frame must not stop the video
                logger.exception("Pose detection failed on frame %d", frame.index)
                frames_failed += 1
                pose = FramePose(frame.index, frame.timestamp_ms, [])

            writer.write(draw_pose(frame.image_bgr, pose))
            csv_writer.write(pose)

            frames_processed += 1
            frames_with_pose += pose.detected
            last_timestamp_ms = frame.timestamp_ms

    return ProcessingSummary(
        input_path=str(input_path),
        output_video_path=str(output_video),
        output_csv_path=str(output_csv),
        width=reader.info.width,
        height=reader.info.height,
        fps=reader.info.fps,
        frames_processed=frames_processed,
        frames_with_pose=frames_with_pose,
        frames_failed=frames_failed,
        duration_ms=last_timestamp_ms,
    )
