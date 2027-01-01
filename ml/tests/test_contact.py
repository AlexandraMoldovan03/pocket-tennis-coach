"""Contact from the sound of the hit, on generated sound."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

import av
import numpy as np

from pose_pipeline.audio_io import SAMPLE_RATE, read_audio
from stroke_analysis.contact import SEARCH_AFTER_MS, find_onsets, hit_time_ms, locate_contacts
from stroke_analysis.landmarks import LandmarkSeries
from stroke_analysis.metrics import compute_metrics
from stroke_analysis.swings import Swing

TIMES = np.arange(300) * 1000 / 30


def _sound(hits_ms: tuple[float, ...] = (), gains: tuple[float, ...] | None = None, seconds: float = 10.0) -> np.ndarray:
    rng = np.random.default_rng(0)
    samples = rng.normal(0, 0.01, int(seconds * SAMPLE_RATE))
    for hit, gain in zip(hits_ms, gains or (1.0,) * len(hits_ms)):
        start = int(hit / 1000 * SAMPLE_RATE)
        length = int(0.02 * SAMPLE_RATE)
        samples[start:start + length] += gain * rng.normal(0, 1, length) * np.exp(-np.arange(length) / 200)
    return samples.astype(np.float32)


def _swing(frame: int, number: int = 1) -> Swing:
    return Swing(number, frame - 10, frame, frame + 2, 5.0)


class ContactTest(unittest.TestCase):
    def test_hit_after_the_wrist_peak_is_found(self) -> None:
        onsets = find_onsets(_sound((5070.0,)), SAMPLE_RATE)
        self.assertAlmostEqual(hit_time_ms(onsets, 5000.0), 5070.0, delta=12)

    def test_track_that_starts_late_is_shifted(self) -> None:
        onsets = find_onsets(_sound((4970.0,)), SAMPLE_RATE, start_ms=100.0)
        self.assertAlmostEqual(hit_time_ms(onsets, 5000.0), 5070.0, delta=12)

    def test_noise_silence_and_short_tracks_give_no_hit(self) -> None:
        for samples in (_sound(), np.zeros(SAMPLE_RATE * 5, dtype=np.float32), np.zeros(100, dtype=np.float32)):
            onsets = find_onsets(samples, SAMPLE_RATE)
            self.assertTrue(all(hit_time_ms(onsets, t) is None for t in range(500, 9500, 250)))

    def test_hit_outside_the_window_is_ignored(self) -> None:
        onsets = find_onsets(_sound((5000.0 + SEARCH_AFTER_MS + 60,)), SAMPLE_RATE)
        self.assertIsNone(hit_time_ms(onsets, 5000.0))

    def test_two_similar_hits_are_ambiguous(self) -> None:
        onsets = find_onsets(_sound((4990.0, 5100.0)), SAMPLE_RATE)
        self.assertIsNone(hit_time_ms(onsets, 5000.0))

    def test_impact_frame_moves_and_stays_inside_the_swing(self) -> None:
        onsets = find_onsets(_sound((5100.0,)), SAMPLE_RATE)
        swings, contacts = locate_contacts([_swing(150), _swing(240, 2)], TIMES, onsets)
        self.assertEqual((swings[0].impact_frame, swings[0].end_frame), (153, 153))
        self.assertEqual((contacts[0].source, contacts[0].motion_ms), ("sound_and_motion", TIMES[150]))
        self.assertEqual((swings[1], contacts[1].source), (_swing(240, 2), "motion"))

    def test_without_sound_nothing_moves(self) -> None:
        swings, contacts = locate_contacts([_swing(150)], TIMES, None)
        self.assertEqual((swings, contacts[0].source), ([_swing(150)], "motion"))


class RangeTest(unittest.TestCase):
    def test_range_holds_the_value_and_grows_with_uncertainty(self) -> None:
        world = np.random.default_rng(0).normal(size=(300, 33, 3))
        series = LandmarkSeries(TIMES, world, world[..., :2], np.ones((300, 33)))
        narrow = compute_metrics(series, _swing(150), (20, 20))
        wide = compute_metrics(series, _swing(150), (25, 100))
        low, high = narrow.elbow_angle_range_deg
        self.assertTrue(low <= narrow.elbow_angle_at_impact_deg <= high)
        self.assertTrue(wide.elbow_angle_range_deg[0] <= low and high <= wide.elbow_angle_range_deg[1])

        world[150, 14] = np.nan
        self.assertIsNone(compute_metrics(series, _swing(150)).elbow_angle_range_deg)


class ReadAudioTest(unittest.TestCase):
    def _write(self, path: Path, sound: np.ndarray | None) -> None:
        with av.open(str(path), "w") as container:
            video = container.add_stream("mpeg4", rate=30)
            context = video.codec_context
            context.width, context.height, context.pix_fmt = 64, 64, "yuv420p"
            # PCM: a lossy codec would add its own start delay to the generated file.
            audio = container.add_stream("pcm_s16le", rate=SAMPLE_RATE, layout="mono") if sound is not None else None
            for _ in range(30):
                container.mux(video.encode(av.VideoFrame.from_ndarray(np.zeros((64, 64, 3), np.uint8), format="rgb24")))
            container.mux(video.encode())
            if audio is not None:
                frame = av.AudioFrame.from_ndarray((sound[None] * 32767).astype(np.int16), format="s16", layout="mono")
                frame.sample_rate = SAMPLE_RATE
                container.mux(audio.encode(frame))
                container.mux(audio.encode())

    def test_reads_sound_in_time_with_the_video(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "clip.mov"
            self._write(path, _sound((500.0,), seconds=1.0) * 0.3)
            track = read_audio(path)
        assert track is not None
        loudest = np.argmax(np.abs(track.samples)) / track.sample_rate * 1000 + track.start_ms
        self.assertAlmostEqual(loudest, 500.0, delta=15)

    def test_missing_or_broken_sound_is_none(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            silent, broken = Path(directory) / "silent.mov", Path(directory) / "broken.mp4"
            self._write(silent, None)
            broken.write_bytes(b"not a video")
            self.assertIsNone(read_audio(silent))
            self.assertIsNone(read_audio(broken))


if __name__ == "__main__":
    unittest.main()
