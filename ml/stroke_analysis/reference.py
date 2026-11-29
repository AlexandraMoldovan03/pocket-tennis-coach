"""Comparison of a player's strokes with a reference player's strokes.

1. A template is chosen among the reference strokes: the one closest to the
   reference player's median movement (a medoid), so one unusual stroke does
   not become the model.
2. Each of the player's strokes is aligned with the template by DTW on the
   shape of the body-angle curves (each centred on its mean), separately
   before and after impact, so impact always matches impact (impact itself is
   approximated by peak wrist speed).
3. Along the alignment, the angle differences are averaged into a deviation in
   degrees; key values (elbow at impact, deepest knee bend, largest
   separation, peak wrist speed) are compared directly.

The output describes differences; it does not claim that the reference is
correct for this player. Both players must hit with the same hand, and the
reference comparison inherits all limits of single-camera pose estimation.
"""

from __future__ import annotations

import statistics
from typing import Any

import numpy as np

from .curves import ANGLE_CHANNELS, CHANNELS, StrokeCurve
from .dtw import dtw

MIN_VALID_FRACTION = 0.5  # a channel with fewer valid frames is not used
TEMPLATE_POINTS = 25  # resampling per phase when choosing the template
SIMILAR_DEG = 5.0  # key-value differences below this are described as close

# Channel → (moment description, phrase when the player's value is higher,
# phrase when it is lower).
KEY_MOMENTS: dict[str, tuple[str, str, str]] = {
    "elbow_deg": ("at impact", "straighter arm", "more bent arm"),
    "knee_deg": ("at the deepest knee bend before impact", "less knee bend", "more knee bend"),
    "separation_deg": ("at its largest", "more shoulder–hip separation", "less shoulder–hip separation"),
    "wrist_speed_mps": ("at its peak", "faster wrist", "slower wrist"),
}


def _filled(values: list[float | None]) -> np.ndarray | None:
    """Interpolates missing values; None when too few are valid."""
    array = np.array([np.nan if value is None else value for value in values], dtype=float)
    valid = ~np.isnan(array)
    if valid.sum() < max(2, MIN_VALID_FRACTION * len(array)):
        return None
    indices = np.arange(len(array))
    return np.interp(indices, indices[valid], array[valid])


def _channels(curve: StrokeCurve, names: tuple[str, ...]) -> dict[str, np.ndarray]:
    filled = {name: _filled(curve.channels.get(name, [])) for name in names}
    return {name: values for name, values in filled.items() if values is not None}


def _key_value(curve: StrokeCurve, channel: str) -> float | None:
    values = curve.channels.get(channel, [])
    if channel == "elbow_deg":
        return values[curve.impact_index] if curve.impact_index < len(values) else None
    if channel == "knee_deg":
        present = [v for v in values[:curve.impact_index + 1] if v is not None]
        return min(present) if present else None
    present = [v for v in values if v is not None]
    return max(present) if present else None


def _resampled(values: np.ndarray, impact: int) -> np.ndarray:
    """Both phases resampled to TEMPLATE_POINTS so strokes of different
    duration can be averaged point by point."""
    phases = []
    for segment in (values[:impact + 1], values[impact:]):
        source = np.linspace(0, 1, len(segment))
        phases.append(np.interp(np.linspace(0, 1, TEMPLATE_POINTS), source, segment)
                      if len(segment) > 1 else np.repeat(segment, TEMPLATE_POINTS))
    return np.concatenate(phases)


def choose_template(curves: list[StrokeCurve]) -> StrokeCurve:
    """The stroke whose angle curves are closest to the median stroke."""
    if len(curves) <= 2:
        return curves[0]
    stacks: list[np.ndarray] = []
    for curve in curves:
        channels = _channels(curve, ANGLE_CHANNELS)
        stacks.append(np.stack([
            _resampled(channels[name], curve.impact_index) if name in channels
            else np.full(2 * TEMPLATE_POINTS, np.nan)
            for name in ANGLE_CHANNELS
        ]))
    data = np.stack(stacks)  # (strokes, channels, points)
    with np.errstate(all="ignore"):
        median = np.nanmedian(data, axis=0)
        deviation = np.nanmean(np.abs(data - median), axis=(1, 2))
    deviation = np.where(np.isnan(deviation), np.inf, deviation)
    return curves[int(np.argmin(deviation))]


def align(user: StrokeCurve, reference: StrokeCurve, names: tuple[str, ...]) -> list[tuple[int, int]]:
    """DTW path (user index, reference index) anchored at impact."""
    user_channels, ref_channels = _channels(user, names), _channels(reference, names)
    used = [name for name in names if name in user_channels and name in ref_channels]
    if not used:
        raise ValueError("No angle channel is measured in both strokes")
    # Each channel is centred on its own mean before alignment, so the path
    # follows the shape of the movement. Without this, DTW would shift the
    # timing to hide a constant offset (e.g. an arm that is 20° straighter
    # throughout) and the offset would be underestimated afterwards.
    a = np.stack([user_channels[name] - user_channels[name].mean() for name in used], axis=1)
    b = np.stack([ref_channels[name] - ref_channels[name].mean() for name in used], axis=1)
    ui, ri = user.impact_index, reference.impact_index

    _, before = dtw(a[:ui + 1], b[:ri + 1])
    _, after = dtw(a[ui:], b[ri:])
    return before + [(i + ui, j + ri) for i, j in after[1:]]


def _median(values: list[float]) -> float | None:
    return round(statistics.median(values), 2) if values else None


def _difference_text(channel: str, difference: float) -> str:
    label, unit = CHANNELS[channel]
    moment, higher, lower = KEY_MOMENTS[channel]
    if unit == "deg":
        if abs(difference) < SIMILAR_DEG:
            return f"{label} {moment} is close to the reference (within {SIMILAR_DEG:.0f}°)."
        amount = f"{abs(difference):.0f}°"
    else:
        amount = f"{abs(difference):.1f} {unit}"
    return f"{label} {moment}: {higher if difference > 0 else lower} than the reference by about {amount}."


def compare_to_reference(user_curves: list[StrokeCurve], reference_curves: list[StrokeCurve]) -> dict[str, Any]:
    if not user_curves or not reference_curves:
        raise ValueError("Both sessions need at least one stroke")
    template = choose_template(reference_curves)
    template_channels = _channels(template, tuple(CHANNELS))

    strokes: list[dict[str, Any]] = []
    path_differences: dict[str, list[float]] = {name: [] for name in CHANNELS}
    paths: dict[int, list[tuple[int, int]]] = {}
    for curve in user_curves:
        try:
            path = align(curve, template, ANGLE_CHANNELS)
        except ValueError:
            continue  # stroke without usable angles
        paths[curve.number] = path
        user_channels = _channels(curve, tuple(CHANNELS))
        per_channel: dict[str, float] = {}
        for name in CHANNELS:
            if name in user_channels and name in template_channels:
                diffs = [abs(user_channels[name][i] - template_channels[name][j]) for i, j in path]
                per_channel[name] = float(np.mean(diffs))
                path_differences[name].append(per_channel[name])
        angles = [per_channel[name] for name in ANGLE_CHANNELS if name in per_channel]
        strokes.append({
            "number": curve.number,
            "deviation_deg": round(float(np.mean(angles)), 1),
            "forward_swing_ms": round(-curve.t_ms[0], 1),
            "follow_through_ms": round(curve.t_ms[-1], 1),
        })
    if not strokes:
        raise ValueError("None of the strokes has angles measured in both sessions")

    channels = []
    differences = []
    for name, (label, unit) in CHANNELS.items():
        reference_value = _key_value(template, name)
        user_values = [v for v in (_key_value(c, name) for c in user_curves if c.number in paths) if v is not None]
        user_value = _median(user_values)
        difference = None if user_value is None or reference_value is None else round(user_value - reference_value, 2)
        channels.append({
            "channel": name,
            "label": label,
            "unit": unit,
            "moment": KEY_MOMENTS[name][0],
            "user_value": user_value,
            "reference_value": None if reference_value is None else round(reference_value, 2),
            "difference": difference,
            "mean_abs_difference": _median(path_differences[name]),
        })
        if difference is not None:
            differences.append({"channel": name, "difference": difference,
                                "message": _difference_text(name, difference)})
    # Largest angle differences first; wrist speed (different unit) last.
    differences.sort(key=lambda item: (item["channel"] not in ANGLE_CHANNELS, -abs(item["difference"])))

    closest = min(strokes, key=lambda item: item["deviation_deg"])
    closest_curve = next(c for c in user_curves if c.number == closest["number"])
    return {
        "reference_stroke": template.number,
        "closest_stroke": closest["number"],
        "deviation_deg_median": _median([item["deviation_deg"] for item in strokes]),
        "strokes": strokes,
        "channels": channels,
        "differences": differences,
        "timing": {
            "user_forward_swing_ms": _median([item["forward_swing_ms"] for item in strokes]),
            "reference_forward_swing_ms": round(-template.t_ms[0], 1),
            "user_follow_through_ms": _median([item["follow_through_ms"] for item in strokes]),
            "reference_follow_through_ms": round(template.t_ms[-1], 1),
        },
        "aligned_curve": _aligned_curve(closest_curve, template, paths[closest["number"]]),
    }


def _aligned_curve(user: StrokeCurve, reference: StrokeCurve, path: list[tuple[int, int]]) -> dict[str, Any]:
    """The player's stroke warped onto the reference timeline, for plotting:
    each reference frame gets the mean of the user frames matched to it."""
    user_channels = _channels(user, tuple(CHANNELS))
    ref_channels = _channels(reference, tuple(CHANNELS))
    matched: dict[int, list[int]] = {}
    for i, j in path:
        matched.setdefault(j, []).append(i)
    channels = {}
    for name in CHANNELS:
        if name not in user_channels or name not in ref_channels:
            continue
        digits = 2 if CHANNELS[name][1] == "m/s" else 1
        channels[name] = {
            "reference": [round(float(v), digits) for v in ref_channels[name]],
            "user": [round(float(np.mean(user_channels[name][matched[j]])), digits)
                     for j in range(reference.length)],
        }
    return {"user_stroke": user.number, "t_ms": reference.t_ms,
            "impact_index": reference.impact_index, "channels": channels}
