"""Reads the sound track of a video. OpenCV decodes images only, so PyAV does this."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path

import av
import numpy as np

logger = logging.getLogger(__name__)

SAMPLE_RATE = 44_100


@dataclass(frozen=True)
class AudioTrack:
    samples: np.ndarray  # mono, float32
    sample_rate: int
    start_ms: float  # time of the first sample, on the clock of the video frames


def read_audio(path: Path) -> AudioTrack | None:
    """The sound as one mono track, or None when there is none or it cannot be
    decoded: a clip without sound must still be analysed."""
    try:
        with av.open(str(path)) as container:
            if not container.streams.audio:
                return None
            stream = container.streams.audio[0]
            video_start = 0.0
            if container.streams.video:
                video = container.streams.video[0]
                video_start = float((video.start_time or 0) * video.time_base)
            resampler = av.AudioResampler(format="flt", layout="mono", rate=SAMPLE_RATE)
            blocks: list[np.ndarray] = []
            start: float | None = None
            for frame in container.decode(stream):
                if start is None:
                    start = float((frame.pts or 0) * frame.time_base)
                blocks += [part.to_ndarray().ravel() for part in resampler.resample(frame)]
            blocks += [part.to_ndarray().ravel() for part in resampler.resample(None)]
    except (av.FFmpegError, ValueError, OSError) as error:
        logger.warning("The sound could not be read, continuing without it: %s", error)
        return None
    if start is None or not blocks:
        return None
    return AudioTrack(np.concatenate(blocks), SAMPLE_RATE, (start - video_start) * 1000.0)
