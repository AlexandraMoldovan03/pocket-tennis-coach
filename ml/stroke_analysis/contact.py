"""The moment the ball meets the strings, from the sound of the hit.

Peak wrist speed alone comes too early: on 24 hand-labelled strokes it was a
median 58 ms before the true contact, and up to 100 ms. The hit itself is a
short, sharp sound, so a sudden rise in the 2-8 kHz band close to the wrist
peak marks the contact far better.

A sound is only trusted when it stands out from the other onsets of the same
recording and has no rival nearby; otherwise the wrist peak is kept and the
stroke says so ("motion"). Other players' hits remain the main risk: in the two
labelled clips 3-5% of random moments away from a contact would also have
passed. The limits below were chosen on those same two clips (one indoor
court), so they still need checking on other recordings.

Sound takes about 3 ms per metre to reach the phone. That is not corrected: at
normal filming distance it is less than one frame at 60 fps.
"""

from __future__ import annotations

from dataclasses import dataclass, replace
from typing import Literal

import numpy as np

from .swings import Swing

ContactSource = Literal["sound_and_motion", "motion"]

BAND_HZ = (2000.0, 8000.0)
WINDOW_SAMPLES = 1024
HOP_SAMPLES = 220
PEAK_NEIGHBOURS = 5  # an onset is the highest value within this many hops

# Where the hit may be, relative to the peak wrist speed.
SEARCH_BEFORE_MS = 60.0
SEARCH_AFTER_MS = 160.0
# Strength above the recording's typical onset, in MADs. Labelled hits: 20 or more.
MIN_STRENGTH = 12.0
# A second onset this close in strength makes the choice ambiguous.
MAX_RIVAL_RATIO = 0.8

# How far the true contact may be from the reported one (before, after). For
# motion, the spread seen on the labelled strokes; for sound, the 19 ms seen there.
UNCERTAINTY_MS: dict[ContactSource, tuple[float, float]] = {
    "sound_and_motion": (20.0, 20.0),
    "motion": (25.0, 100.0),
}


@dataclass(frozen=True)
class Onsets:
    times_ms: np.ndarray
    strength: np.ndarray  # MADs above the median onset of the recording


@dataclass(frozen=True)
class StrokeContact:
    number: int
    source: ContactSource
    motion_ms: float  # peak wrist speed
    contact_ms: float


def find_onsets(samples: np.ndarray, sample_rate: int, start_ms: float = 0.0) -> Onsets:
    """Sudden rises of energy in BAND_HZ."""
    nothing = Onsets(np.empty(0), np.empty(0))
    if len(samples) < WINDOW_SAMPLES + 20 * HOP_SAMPLES:
        return nothing
    frequencies = np.fft.rfftfreq(WINDOW_SAMPLES, 1 / sample_rate)
    band = (frequencies >= BAND_HZ[0]) & (frequencies < BAND_HZ[1])
    window = np.hanning(WINDOW_SAMPLES)
    starts = np.arange(0, len(samples) - WINDOW_SAMPLES, HOP_SAMPLES)
    spectrum = np.array([np.abs(np.fft.rfft(samples[s:s + WINDOW_SAMPLES] * window))[band] for s in starts])
    floor = float(np.median(spectrum))
    if floor <= 0:  # mostly digital silence: nothing to compare with
        return nothing
    level = np.log(spectrum + floor)
    rise = np.maximum(level[2:] - level[:-2], 0).mean(axis=1)
    times = start_ms + (starts[2:] + WINDOW_SAMPLES / 2) / sample_rate * 1000.0

    n = PEAK_NEIGHBOURS
    peaks = np.array([i for i in range(n, len(rise) - n) if rise[i] > 0 and rise[i] == rise[i - n:i + n + 1].max()],
                     dtype=int)
    if len(peaks) == 0:
        return nothing
    typical = float(np.median(rise[peaks]))
    spread = float(np.median(np.abs(rise[peaks] - typical)))
    if spread <= 0:
        return nothing
    return Onsets(times[peaks], (rise[peaks] - typical) / spread)


def hit_time_ms(onsets: Onsets, motion_ms: float) -> float | None:
    """The hit near a wrist-speed peak, or None when no sound is clear enough."""
    near = (onsets.times_ms >= motion_ms - SEARCH_BEFORE_MS) & (onsets.times_ms <= motion_ms + SEARCH_AFTER_MS)
    order = np.argsort(onsets.strength[near])[::-1]
    times, strength = onsets.times_ms[near][order], onsets.strength[near][order]
    if len(times) == 0 or strength[0] < MIN_STRENGTH:
        return None
    if len(times) > 1 and strength[1] > MAX_RIVAL_RATIO * strength[0]:
        return None
    return float(times[0])


def locate_contacts(
    swings: list[Swing], times_ms: np.ndarray, onsets: Onsets | None
) -> tuple[list[Swing], list[StrokeContact]]:
    """Moves each swing's impact frame to the frame nearest the sound of the hit."""
    moved, contacts = [], []
    for swing in swings:
        motion_ms = float(times_ms[swing.impact_frame])
        hit = hit_time_ms(onsets, motion_ms) if onsets is not None else None
        if hit is None:
            moved.append(swing)
            contacts.append(StrokeContact(swing.number, "motion", motion_ms, motion_ms))
            continue
        frame = int(np.argmin(np.abs(times_ms - hit)))
        moved.append(replace(swing, impact_frame=frame, start_frame=min(swing.start_frame, frame),
                             end_frame=max(swing.end_frame, frame)))
        contacts.append(StrokeContact(swing.number, "sound_and_motion", motion_ms, float(times_ms[frame])))
    return moved, contacts
