"""The .ptcw reader, on files built by hand."""

from __future__ import annotations

import json
import struct
import tempfile
import unittest
from pathlib import Path

import numpy as np

from watch import read_recording


def _file(blocks: list[tuple[int, np.ndarray]], version: int = 1) -> bytes:
    header = json.dumps({"version": version, "drill": "serve"}).encode()
    data = b"PTCW" + struct.pack("<I", len(header)) + header
    for kind, values in blocks:
        data += struct.pack("<BI", kind, len(values)) + values.astype("<f4").tobytes()
    return data


class ReadRecordingTest(unittest.TestCase):
    def _read(self, data: bytes):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "a.ptcw"
            path.write_bytes(data)
            return read_recording(path)

    def test_blocks_of_both_kinds_are_joined_in_order(self) -> None:
        motion, raw = np.arange(50.0).reshape(5, 10), np.arange(12.0).reshape(3, 4)
        result = self._read(_file([(1, motion[:2]), (2, raw), (1, motion[2:])]))
        np.testing.assert_array_equal(result.motion, motion)
        np.testing.assert_array_equal(result.accelerometer, raw)
        self.assertEqual((result.header["drill"], result.truncated), ("serve", False))

    def test_file_cut_short_keeps_the_complete_blocks(self) -> None:
        motion = np.ones((4, 10))
        whole = _file([(1, motion), (1, motion)])
        for cut in (3, 160, 163):  # inside the values, and inside the block header
            result = self._read(whole[:-cut])
            self.assertEqual((len(result.motion), result.truncated), (4, True))

    def test_header_only_is_empty(self) -> None:
        result = self._read(_file([]))
        self.assertEqual((result.motion.shape, result.accelerometer.shape), ((0, 10), (0, 4)))

    def test_other_files_are_refused(self) -> None:
        for data in (b"", b"not a recording", _file([], version=2), _file([])[:12], _file([(9, np.ones((1, 4)))])):
            with self.assertRaises(ValueError):
                self._read(data)


if __name__ == "__main__":
    unittest.main()
