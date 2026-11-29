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
    result_json TEXT NOT NULL,
    reference_label TEXT
)
"""
COLUMNS = "id, created_at, stroke_type, result_json, reference_label"


@dataclass(frozen=True)
class StoredSession:
    id: str
    created_at: str  # ISO 8601, UTC
    stroke_type: str
    result: dict[str, Any]
    # Set when the user marked this session as a reference (e.g. a coach's or
    # a professional's strokes) to compare other sessions against.
    reference_label: str | None = None


class SessionStore:
    def __init__(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        # FastAPI runs sync endpoints in a thread pool, so one connection is
        # shared across threads behind a lock.
        self._connection = sqlite3.connect(path, check_same_thread=False)
        self._lock = threading.Lock()
        with self._lock, self._connection:
            self._connection.execute(SCHEMA)
            # Databases created before references existed lack the column.
            columns = {row[1] for row in self._connection.execute("PRAGMA table_info(sessions)")}
            if "reference_label" not in columns:
                self._connection.execute("ALTER TABLE sessions ADD COLUMN reference_label TEXT")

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
                f"SELECT {COLUMNS} FROM sessions WHERE id = ?",
                (session_id,),
            ).fetchone()
        return None if row is None else _to_session(row)

    def list(self) -> list[StoredSession]:
        """Newest first."""
        with self._lock:
            rows = self._connection.execute(
                f"SELECT {COLUMNS} FROM sessions ORDER BY created_at DESC, rowid DESC"
            ).fetchall()
        return [_to_session(row) for row in rows]

    def set_reference_label(self, session_id: str, label: str | None) -> StoredSession | None:
        """Marks (label) or unmarks (None) a session as a reference."""
        with self._lock, self._connection:
            cursor = self._connection.execute(
                "UPDATE sessions SET reference_label = ? WHERE id = ?", (label, session_id))
        return self.get(session_id) if cursor.rowcount else None

    def delete(self, session_id: str) -> bool:
        with self._lock, self._connection:
            cursor = self._connection.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
        return cursor.rowcount > 0

    def close(self) -> None:
        self._connection.close()


def _to_session(row: tuple[str, str, str, str, str | None]) -> StoredSession:
    return StoredSession(id=row[0], created_at=row[1], stroke_type=row[2],
                         result=json.loads(row[3]), reference_label=row[4])
