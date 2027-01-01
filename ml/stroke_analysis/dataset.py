"""Per-stroke rows for training a model later (one row = one detected stroke).

`coach_label` is always exported empty and filled in by hand. Missing
measurements stay empty cells: a 0 would look like a measured value.

Every row carries a `video_id`. Strokes of one recording are far more alike
than strokes of different ones, so training and test data must be split by
`video_id`, never by row.
"""

from __future__ import annotations

import csv
import os
from pathlib import Path
from typing import Any

from .confidence import confidence_from_result

COACH_LABELS = ("good", "needs_work", "not_a_stroke")

FIELDNAMES = [
    # Where the stroke is, so a coach can find it in the video.
    "video_id", "source", "stroke_number", "contact_ms", "contact_source", "stroke_type", "stroke_kind", "dominant_hand", "video_fps",
    # Features.
    "elbow_angle_at_impact_deg", "elbow_angle_min_deg", "elbow_angle_max_deg",
    "shoulder_hip_separation_at_impact_deg", "max_shoulder_hip_separation_deg",
    "min_knee_angle_deg", "peak_wrist_speed_mps_est", "forward_swing_ms", "follow_through_ms",
    "racket_tip_drop_bh", "racket_rise_bh", "arm_turn_deg",
    "camera_view", "camera_yaw_deg",
    # How reliable they are.
    "verification_status", "racket_detection_rate", "wrist_hidden_ms",
    "confidence_score", "confidence_level",
    # Filled in by hand.
    "coach_label",
]

# Labels move to a new export when the contact is at most this far from the
# labelled one: a re-analysis can shift it, by up to 160 ms when the sound of the
# hit replaces the wrist peak. Strokes are at least 1 s apart, so 200 is safe.
LABEL_MATCH_MS = 200.0


def stroke_rows(result: dict[str, Any], video_id: str, source: str, stroke_type: str) -> list[dict[str, Any]]:
    """Rows for one analysis, in the shape stored by the API."""
    racket = {item["number"]: item for item in result.get("racket") or []}
    checks = {item["number"]: item for item in result.get("stroke_checks") or []}
    confidence = {item.number: item for item in confidence_from_result(result)}
    view = result.get("camera_view") or {}
    rows = []
    for swing in result["swings"]:
        number = swing["number"]
        tracked, check, score = racket.get(number, {}), checks.get(number, {}), confidence.get(number)
        elbow_low, elbow_high = swing.get("elbow_angle_range_deg") or (None, None)
        checked = tracked.get("frames_checked")
        rows.append({
            "video_id": video_id,
            "source": source,
            "stroke_number": number,
            "contact_ms": swing["impact_ms"],
            "contact_source": swing.get("contact_source"),
            "stroke_type": stroke_type,
            "stroke_kind": swing.get("stroke_kind"),
            "dominant_hand": result.get("dominant_hand", "right"),
            "video_fps": result["video"]["fps"],
            "elbow_angle_at_impact_deg": swing["elbow_angle_at_impact_deg"],
            "elbow_angle_min_deg": elbow_low,
            "elbow_angle_max_deg": elbow_high,
            "shoulder_hip_separation_at_impact_deg": swing["shoulder_hip_separation_at_impact_deg"],
            "max_shoulder_hip_separation_deg": swing["max_shoulder_hip_separation_deg"],
            "min_knee_angle_deg": swing["min_right_knee_angle_deg"],
            "peak_wrist_speed_mps_est": swing["peak_wrist_speed_mps_est"],
            "forward_swing_ms": swing["forward_swing_ms"],
            "follow_through_ms": swing["follow_through_ms"],
            "racket_tip_drop_bh": tracked.get("tip_drop_bh"),
            "racket_rise_bh": tracked.get("rise_bh"),
            "arm_turn_deg": swing.get("arm_turn_deg"),
            "camera_view": view.get("view"),
            "camera_yaw_deg": view.get("torso_yaw_deg"),
            "verification_status": check.get("status"),
            "racket_detection_rate": round(tracked["frames_found"] / checked, 3) if checked else None,
            "wrist_hidden_ms": check.get("longest_hidden_ms"),
            "confidence_score": score.score if score else None,
            "confidence_level": score.level if score else None,
            "coach_label": None,
        })
    return rows


def read_rows(path: Path) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8-sig") as file:
        return list(csv.DictReader(file))


def carry_labels(rows: list[dict[str, Any]], previous: list[dict[str, str]]) -> list[dict[str, str]]:
    """Copies the labels of an earlier export into `rows`, matching strokes by
    video and contact time. Returns the labelled rows that found no match."""
    free = list(rows)
    unmatched = []
    for old in previous:
        label = (old.get("coach_label") or "").strip()
        if not label:
            continue
        candidates = [row for row in free if row["video_id"] == old["video_id"]
                      and abs(float(row["contact_ms"]) - float(old["contact_ms"])) <= LABEL_MATCH_MS]
        if not candidates:
            unmatched.append(old)
            continue
        best = min(candidates, key=lambda row: abs(float(row["contact_ms"]) - float(old["contact_ms"])))
        best["coach_label"] = label
        free.remove(best)
    return unmatched


def write_rows(path: Path, rows: list[dict[str, Any]]) -> None:
    """Replaces the file in one step, so an interrupted export cannot lose labels."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    with temporary.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, FIELDNAMES, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)
    os.replace(temporary, path)
