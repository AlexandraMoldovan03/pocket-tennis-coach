"""Comparison of two stored analyses of the same player over time.

The comparison is descriptive: it reports how each metric's median and spread
changed, and which feedback items appear in only one session. It does not say
whether a change is better or worse, because the thresholds behind such a
judgement are not validated. Warnings flag differences in recording conditions
that can explain a change on their own, including a different camera position
(estimated by the CameraViewEstimator when the session was analysed).
"""

from __future__ import annotations

import statistics
from typing import Any

from stroke_analysis.stroke_type import forehand_swings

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
# Heuristic tolerances for "filmed from a similar position".
YAW_TOLERANCE_DEG = 30.0
BODY_SIZE_RATIO_TOLERANCE = 1.5
# Difference in the share of strokes whose contact came from sound.
CONTACT_SHARE_TOLERANCE = 0.3

VIEW_LABELS = {
    "front": "front",
    "front_oblique": "front at an angle",
    "side": "side",
    "back_oblique": "behind at an angle",
    "back": "behind",
}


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
            "message": f"One session has fewer than {MIN_STROKES} forehands; medians may not be representative.",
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
    warnings += _contact_warnings(baseline, current)
    warnings += _camera_warnings(baseline.get("camera_view"), current.get("camera_view"))
    return warnings


def reference_warnings(session: dict[str, Any], reference: dict[str, Any]) -> list[dict[str, str]]:
    """Recording differences that matter when comparing with a reference."""
    session = {**session, "swings": forehand_swings(session)}
    reference = {**reference, "swings": forehand_swings(reference)}
    warnings: list[dict[str, str]] = [{
        "id": "same_hand",
        "message": "The comparison assumes both players hit with the same hand.",
    }]
    if session["stroke_type"] != reference["stroke_type"]:
        warnings.append({
            "id": "different_stroke_type",
            "message": "The reference is a different stroke type, so the movements are not comparable.",
        })
    if len(reference["swings"]) < MIN_STROKES:
        warnings.append({
            "id": "few_reference_strokes",
            "message": f"The reference has fewer than {MIN_STROKES} forehands, so its template may not be typical.",
        })
    old_fps, new_fps = float(reference["video"].get("fps") or 0), float(session["video"].get("fps") or 0)
    if old_fps > 0 and new_fps > 0 and abs(new_fps - old_fps) / old_fps > FPS_RELATIVE_TOLERANCE:
        warnings.append({
            "id": "different_frame_rate",
            "message": "The videos have different frame rates, which affects speed estimates.",
        })
    warnings += _contact_warnings(reference, session)
    warnings += _camera_warnings(reference.get("camera_view"), session.get("camera_view"))
    return warnings


def _contact_warnings(old: dict[str, Any], new: dict[str, Any]) -> list[dict[str, str]]:
    """The two ways of finding the contact differ by about 60 ms, enough to
    change the angles read at it. Sessions saved earlier used movement only."""
    def by_sound(result: dict[str, Any]) -> float:
        swings = result["swings"]
        return sum(s.get("contact_source") == "sound_and_motion" for s in swings) / len(swings) if swings else 0.0

    if abs(by_sound(old) - by_sound(new)) < CONTACT_SHARE_TOLERANCE:
        return []
    return [{
        "id": "different_contact_method",
        "message": "The contact was found from the sound of the hit more often in one session than in the other. "
                   "Angles at contact and swing times may differ for that reason alone.",
    }]


def _known_view(view: dict[str, Any] | None) -> bool:
    return bool(view) and view.get("view") in VIEW_LABELS and view.get("torso_yaw_deg") is not None


def _camera_warnings(old: dict[str, Any] | None, new: dict[str, Any] | None) -> list[dict[str, str]]:
    if not (_known_view(old) and _known_view(new)):
        return [{
            "id": "camera_angle",
            "message": "The camera position is unknown for at least one session. "
                       "Film both sessions from a similar position for a fair comparison.",
        }]
    assert old is not None and new is not None
    warnings: list[dict[str, str]] = []
    yaw_difference = abs(float(new["torso_yaw_deg"]) - float(old["torso_yaw_deg"]))
    sides_differ = None not in (old.get("near_side"), new.get("near_side")) and old["near_side"] != new["near_side"]
    if yaw_difference > YAW_TOLERANCE_DEG or sides_differ:
        detail = f"about {yaw_difference:.0f}° apart" if not sides_differ else "from opposite sides"
        warnings.append({
            "id": "different_camera_view",
            "message": f"The sessions were filmed from different positions "
                       f"({VIEW_LABELS[old['view']]} vs {VIEW_LABELS[new['view']]}, {detail}). "
                       f"Some changes may come from the camera rather than your stroke.",
        })
    old_size, new_size = old.get("body_height_fraction"), new.get("body_height_fraction")
    if old_size and new_size and max(old_size, new_size) / min(old_size, new_size) > BODY_SIZE_RATIO_TOLERANCE:
        warnings.append({
            "id": "different_distance",
            "message": "You appear at clearly different sizes in the two videos, so the camera distance "
                       "changed; landmark precision may differ.",
        })
    return warnings


def _feedback_titles(result: dict[str, Any]) -> dict[str, str]:
    return {item["id"]: item["title"] for item in result.get("feedback", [])}


def compare_results(baseline: dict[str, Any], current: dict[str, Any]) -> dict[str, Any]:
    """Compare two analysis results in the API format (`current` is the newer one).
    Only forehands are compared; see `forehand_swings` for older sessions."""
    baseline = {**baseline, "swings": forehand_swings(baseline)}
    current = {**current, "swings": forehand_swings(current)}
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
