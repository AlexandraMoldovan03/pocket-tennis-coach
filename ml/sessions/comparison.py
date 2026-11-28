"""Comparison of two stored analyses of the same player over time.

The comparison is descriptive: it reports how each metric's median and spread
changed, and which feedback items appear in only one session. It does not say
whether a change is better or worse, because the thresholds behind such a
judgement are not validated. Warnings flag differences in recording conditions
that can explain a change on their own (2D measurements depend on the camera).
"""

from __future__ import annotations

import statistics
from typing import Any

# (field in the stored swing, label, unit)
METRICS: tuple[tuple[str, str, str], ...] = (
    ("peak_wrist_speed_mps_est", "Peak wrist speed", "m/s"),
    ("elbow_angle_at_impact_deg", "Elbow at impact", "deg"),
    ("min_right_knee_angle_deg", "Min knee angle", "deg"),
    ("max_shoulder_hip_separation_deg", "Max shoulder–hip separation", "deg"),
    ("shoulder_hip_separation_at_impact_deg", "Shoulder–hip separation at impact", "deg"),
)

MIN_STROKES = 3
FPS_RELATIVE_TOLERANCE = 0.2


def _stats(swings: list[dict[str, Any]], key: str) -> dict[str, Any]:
    values = [float(swing[key]) for swing in swings if swing.get(key) is not None]
    if not values:
        return {"strokes": 0, "median": None, "std": None}
    return {
        "strokes": len(values),
        "median": round(statistics.median(values), 2),
        "std": round(statistics.pstdev(values), 2) if len(values) > 1 else None,
    }


def _difference(current: float | None, baseline: float | None) -> float | None:
    if current is None or baseline is None:
        return None
    return round(current - baseline, 2)


def _warnings(baseline: dict[str, Any], current: dict[str, Any]) -> list[dict[str, str]]:
    warnings: list[dict[str, str]] = []
    if baseline["stroke_type"] != current["stroke_type"]:
        warnings.append({
            "id": "different_stroke_type",
            "message": "The sessions analyse different stroke types, so the metrics are not directly comparable.",
        })
    counts = (len(baseline["swings"]), len(current["swings"]))
    if min(counts) < MIN_STROKES:
        warnings.append({
            "id": "few_strokes",
            "message": f"One session has fewer than {MIN_STROKES} strokes; medians may not be representative.",
        })
    old_video, new_video = baseline["video"], current["video"]
    if (old_video.get("width"), old_video.get("height")) != (new_video.get("width"), new_video.get("height")):
        warnings.append({
            "id": "different_resolution",
            "message": "The videos have different resolutions; landmark precision may differ.",
        })
    old_fps, new_fps = float(old_video.get("fps") or 0), float(new_video.get("fps") or 0)
    if old_fps > 0 and new_fps > 0 and abs(new_fps - old_fps) / old_fps > FPS_RELATIVE_TOLERANCE:
        warnings.append({
            "id": "different_frame_rate",
            "message": "The videos have different frame rates, which affects speed estimates.",
        })
    warnings.append({
        "id": "camera_angle",
        "message": "Angles are measured in 2D. Film both sessions from a similar position for a fair comparison.",
    })
    return warnings


def _feedback_titles(result: dict[str, Any]) -> dict[str, str]:
    return {item["id"]: item["title"] for item in result.get("feedback", [])}


def compare_results(baseline: dict[str, Any], current: dict[str, Any]) -> dict[str, Any]:
    """Compare two analysis results in the API format (`current` is the newer one)."""
    metrics = []
    for key, label, unit in METRICS:
        old = _stats(baseline["swings"], key)
        new = _stats(current["swings"], key)
        metrics.append({
            "metric": key,
            "label": label,
            "unit": unit,
            "baseline": old,
            "current": new,
            "median_change": _difference(new["median"], old["median"]),
            "std_change": _difference(new["std"], old["std"]),
        })

    old_feedback, new_feedback = _feedback_titles(baseline), _feedback_titles(current)
    return {
        "metrics": metrics,
        "feedback_only_in_baseline": [
            {"id": key, "title": title} for key, title in old_feedback.items() if key not in new_feedback
        ],
        "feedback_only_in_current": [
            {"id": key, "title": title} for key, title in new_feedback.items() if key not in old_feedback
        ],
        "warnings": _warnings(baseline, current),
    }
