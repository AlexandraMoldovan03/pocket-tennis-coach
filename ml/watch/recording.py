"""Reads .ptcw files. The layout is described in mobile/targets/watch/RecordingFile.swift."""

from __future__ import annotations

import json
import struct
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np

MAGIC = b"PTCW"
VERSION = 1
MOTION, ACCELEROMETER = 1, 2
COLUMNS = {MOTION: 10, ACCELEROMETER: 4}


@dataclass(frozen=True)
class WatchRecording:
    header: dict[str, Any]
    # t (s from header["started_at_ms"]), rotation x y z (rad/s), acceleration
    # without gravity x y z (g), gravity x y z (g)
    motion: np.ndarray
    accelerometer: np.ndarray  # t (s), x y z (g); empty without the fast sensors
    truncated: bool  # the last block was cut short, for example by a crash


def read_recording(path: Path) -> WatchRecording:
    data = path.read_bytes()
    if len(data) < 8 or data[:4] != MAGIC:
        raise ValueError(f"{path.name} is not a watch recording")
    offset = 8 + struct.unpack_from("<I", data, 4)[0]
    if offset > len(data):
        raise ValueError(f"{path.name} ends inside its header")
    header = json.loads(data[8:offset])
    if header.get("version") != VERSION:
        raise ValueError(f"{path.name} has version {header.get('version')}, expected {VERSION}")

    blocks: dict[int, list[np.ndarray]] = {MOTION: [], ACCELEROMETER: []}
    truncated = False
    while offset < len(data):
        if offset + 5 > len(data):
            truncated = True
            break
        kind, count = struct.unpack_from("<BI", data, offset)
        if kind not in COLUMNS:
            raise ValueError(f"{path.name} has an unknown block {kind} at byte {offset}")
        values = count * COLUMNS[kind]
        if offset + 5 + values * 4 > len(data):
            truncated = True
            break
        blocks[kind].append(np.frombuffer(data, "<f4", values, offset + 5).reshape(count, -1))
        offset += 5 + values * 4

    def joined(kind: int) -> np.ndarray:
        return np.concatenate(blocks[kind]) if blocks[kind] else np.empty((0, COLUMNS[kind]), np.float32)

    return WatchRecording(header, joined(MOTION), joined(ACCELEROMETER), truncated)
