"""Key-frame images of stored sessions, kept as JPEG files next to the database.

Layout: <root>/<session id>/<stroke number>_<moment>.jpg. These are small crops
of single frames, stored only on this machine (the data folder is git-ignored);
the video itself is still never kept.
"""

from __future__ import annotations

import re
import shutil
from pathlib import Path

from stroke_analysis.key_frames import MOMENTS, StrokeKeyFrames

SESSION_ID = re.compile(r"^[0-9a-f]{32}$")


class FrameStore:
    def __init__(self, root: Path) -> None:
        self._root = root

    def _session_dir(self, session_id: str) -> Path:
        # Ids come from URLs; only the store's own uuid4 hex format is accepted.
        if not SESSION_ID.match(session_id):
            raise ValueError("Invalid session id")
        return self._root / session_id

    def save(self, session_id: str, strokes: list[StrokeKeyFrames]) -> int:
        """Writes every image; returns how many were written."""
        directory = self._session_dir(session_id)
        written = 0
        for stroke in strokes:
            for moment, data in stroke.images.items():
                directory.mkdir(parents=True, exist_ok=True)
                (directory / f"{stroke.number}_{moment}.jpg").write_bytes(data)
                written += 1
        return written

    def path(self, session_id: str, number: int, moment: str) -> Path | None:
        if moment not in MOMENTS or number < 1:
            return None
        try:
            file = self._session_dir(session_id) / f"{number}_{moment}.jpg"
        except ValueError:
            return None
        return file if file.is_file() else None

    def delete(self, session_id: str) -> None:
        try:
            shutil.rmtree(self._session_dir(session_id), ignore_errors=True)
        except ValueError:
            pass
