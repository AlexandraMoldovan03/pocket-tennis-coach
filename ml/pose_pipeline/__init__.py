"""Local pose-estimation pipeline for tennis stroke videos.

The modules are framework-free so a future FastAPI backend can call
`process_video` directly.
"""

from .pipeline import ProcessingSummary, process_video
from .video_io import InvalidVideoError

__all__ = ["InvalidVideoError", "ProcessingSummary", "process_video"]
