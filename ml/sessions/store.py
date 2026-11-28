"""Local storage of finished analyses (the central session history).

Only the analysis result is stored: metrics, swings and feedback as JSON. The
video itself is never kept. SQLite from the standard library is enough for a
single trusted machine; the store is the piece a future cloud service would
replace.
"""

from __future__ import annotations

import json
import sqlite3
import threading
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SCHEMA = """
CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    stroke_type TEXT NOT NULL,
    result_json TEXT NOT NULL
)
"""


@dataclass(frozen=True)
class StoredSession:
    id: str
    created_at: str  # ISO 8601, UTC
    stroke_type: str
    result: dict[str, Any]


class SessionStore:
    def __init__(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        # FastAPI runs sync endpoints in a thread pool, so one connection is
        # shared across threads behind a lock.
        self._connection = sqlite3.connect(path, check_same_thread=False)
        self._lock = threading.Lock()
        with self._lock, self._connection:
            self._connection.execute(SCHEMA)

    def add(self, stroke_type: str, result: dict[str, Any]) -> StoredSession:
        session = StoredSession(
            id=uuid.uuid4().hex,
            created_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
            stroke_type=stroke_type,
            result=result,
        )
        with self._lock, self._connection:
            self._connection.execute(
                "INSERT INTO sessions (id, created_at, stroke_type, result_json) VALUES (?, ?, ?, ?)",
                (session.id, session.created_at, stroke_type, json.dumps(result)),
            )
        return session

    def get(self, session_id: str) -> StoredSession | None:
        with self._lock:
            row = self._connection.execute(
                "SELECT id, created_at, stroke_type, result_json FROM sessions WHERE id = ?",
                (session_id,),
            ).fetchone()
        return None if row is None else _to_session(row)

    def list(self) -> list[StoredSession]:
        """Newest first."""
        with self._lock:
            rows = self._connection.execute(
                "SELECT id, created_at, stroke_type, result_json FROM sessions "
                "ORDER BY created_at DESC, rowid DESC"
            ).fetchall()
        return [_to_session(row) for row in rows]

    def delete(self, session_id: str) -> bool:
        with self._lock, self._connection:
            cursor = self._connection.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
        return cursor.rowcount > 0

    def close(self) -> None:
        self._connection.close()


def _to_session(row: tuple[str, str, str, str]) -> StoredSession:
    return StoredSession(id=row[0], created_at=row[1], stroke_type=row[2], result=json.loads(row[3]))
