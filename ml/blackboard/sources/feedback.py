"""Metrics → evidence-based feedback.

Every item cites the metric values and stroke numbers it is based on, and says
whether it comes from within-session statistics, a heuristic threshold or
measurement quality. Thresholds are heuristics chosen for this prototype; they
are not validated norms and are kept in one place so they can be reviewed.
"""

from __future__ import annotations

import statistics
from dataclasses import dataclass
from typing import Any

import numpy as np

from stroke_analysis.metrics import SwingMetrics

from ..blackboard import Blackboard, FeedbackItem
from ..knowledge_source import KnowledgeSource


@dataclass(frozen=True)
class FeedbackThresholds:
    min_strokes_for_consistency: int = 3
    speed_cv_inconsistent: float = 0.15  # std / mean of peak wrist speed
    elbow_std_inconsistent_deg: float = 15.0
    knee_limited_bend_deg: float = 150.0  # median minimum knee angle above this
    rotation_limited_deg: float = 20.0  # median max shoulder–hip separation below this
    straight_arm_deg: float = 150.0
    bent_arm_deg: float = 120.0
    min_pose_coverage: float = 0.9
    max_low_visibility_wrist: float = 0.05
    min_short_side_px: int = 720
    visibility_threshold: float = 0.5


def _values(metrics: list[SwingMetrics], attribute: str) -> list[tuple[int, float]]:
    pairs = []
    for item in metrics:
        value = getattr(item, attribute)
        if value is not None:
            pairs.append((item.swing.number, float(value)))
    return pairs


def _summary(pairs: list[tuple[int, float]]) -> dict[str, Any]:
    values = [value for _, value in pairs]
    return {
        "strokes": [number for number, _ in pairs],
        "median": round(statistics.median(values), 1),
        "min": round(min(values), 1),
        "max": round(max(values), 1),
    }


class FeedbackGenerator(KnowledgeSource):
    name = "FeedbackGenerator"
    requires = frozenset({"metrics", "video_metadata", "pose_frames"})
    produces = frozenset({"feedback"})

    def __init__(self, thresholds: FeedbackThresholds | None = None) -> None:
        self.thresholds = thresholds or FeedbackThresholds()

    def contribute(self, board: Blackboard) -> dict[str, Any]:
        assert board.metrics is not None
        items: list[FeedbackItem] = []
        items += self._technique(board.metrics)
        items += self._consistency(board.metrics)
        items += self._data_quality(board)
        return {"feedback": items}

    def _technique(self, metrics: list[SwingMetrics]) -> list[FeedbackItem]:
        t = self.thresholds
        items: list[FeedbackItem] = []

        knee = _values(metrics, "min_right_knee_angle_deg")
        if knee:
            summary = _summary(knee)
            if summary["median"] > t.knee_limited_bend_deg:
                items.append(FeedbackItem(
                    id="knee_bend_limited",
                    category="technique",
                    title="Limited knee bend",
                    message=(
                        f"Your right knee stays fairly straight during the forward swing "
                        f"(median minimum angle {summary['median']}°). Bending the knees more "
                        f"before the swing can help you use your legs to generate power."
                    ),
                    evidence={"metric": "min_right_knee_angle_deg", **summary,
                              "threshold_deg": t.knee_limited_bend_deg},
                    basis="heuristic_threshold",
                ))
            else:
                items.append(FeedbackItem(
                    id="knee_bend_present",
                    category="technique",
                    title="Knees are bending",
                    message=(
                        f"Your right knee bends during the forward swing (median minimum "
                        f"angle {summary['median']}°), which supports leg drive."
                    ),
                    evidence={"metric": "min_right_knee_angle_deg", **summary,
                              "threshold_deg": t.knee_limited_bend_deg},
                    basis="heuristic_threshold",
                ))

        rotation = _values(metrics, "max_shoulder_hip_separation_deg")
        if rotation:
            summary = _summary(rotation)
            if summary["median"] < t.rotation_limited_deg:
                items.append(FeedbackItem(
                    id="rotation_limited",
                    category="technique",
                    title="Limited shoulder turn",
                    message=(
                        f"Your shoulders rotate only slightly relative to your hips "
                        f"(median maximum separation {summary['median']}°). A fuller unit turn "
                        f"can add racket speed. This angle is estimated from a single camera, "
                        f"so treat it as indicative."
                    ),
                    evidence={"metric": "max_shoulder_hip_separation_deg", **summary,
                              "threshold_deg": t.rotation_limited_deg},
                    basis="heuristic_threshold",
                ))

        elbow = _values(metrics, "elbow_angle_at_impact_deg")
        if elbow:
            summary = _summary(elbow)
            if summary["median"] >= t.straight_arm_deg:
                style = "a mostly straight hitting arm"
            elif summary["median"] <= t.bent_arm_deg:
                style = "a clearly bent hitting arm"
            else:
                style = "a moderately bent hitting arm"
            items.append(FeedbackItem(
                id="contact_arm_style",
                category="technique",
                title="Hitting arm at impact",
                message=(
                    f"You hit with {style} (median elbow angle {summary['median']}°). "
                    f"Both straight-arm and bent-arm forehands are valid styles; the key is "
                    f"keeping it consistent."
                ),
                evidence={"metric": "elbow_angle_at_impact_deg", **summary},
                basis="heuristic_threshold",
            ))
        return items

    def _consistency(self, metrics: list[SwingMetrics]) -> list[FeedbackItem]:
        t = self.thresholds
        if len(metrics) < t.min_strokes_for_consistency:
            return []
        items: list[FeedbackItem] = []

        speeds = [(m.swing.number, m.swing.peak_speed_mps) for m in metrics]
        values = np.array([value for _, value in speeds])
        cv = float(values.std() / values.mean()) if values.mean() > 0 else 0.0
        fastest = max(speeds, key=lambda pair: pair[1])
        consistent = cv <= t.speed_cv_inconsistent
        items.append(FeedbackItem(
            id="speed_consistency",
            category="consistency",
            title="Consistent swing speed" if consistent else "Swing speed varies",
            message=(
                f"Peak wrist speed ranged from {values.min():.1f} to {values.max():.1f} m/s "
                f"(variation {cv * 100:.0f}%). "
                + ("Your racket-arm speed is repeatable across strokes."
                   if consistent else
                   f"Stroke {fastest[0]} was the fastest; use it as your reference swing.")
            ),
            evidence={"metric": "peak_wrist_speed_mps_est", "coefficient_of_variation": round(cv, 3),
                      "fastest_stroke": fastest[0], "threshold_cv": t.speed_cv_inconsistent,
                      "strokes": [number for number, _ in speeds]},
            basis="within_session",
        ))

        elbow = _values(metrics, "elbow_angle_at_impact_deg")
        if len(elbow) >= t.min_strokes_for_consistency:
            std = float(np.std([value for _, value in elbow]))
            if std > t.elbow_std_inconsistent_deg:
                summary = _summary(elbow)
                items.append(FeedbackItem(
                    id="elbow_consistency",
                    category="consistency",
                    title="Arm position at impact varies",
                    message=(
                        f"Your elbow angle at impact ranged from {summary['min']}° to "
                        f"{summary['max']}°. A more repeatable arm structure at contact usually "
                        f"means more reliable shots."
                    ),
                    evidence={"metric": "elbow_angle_at_impact_deg", **summary,
                              "std_deg": round(std, 1), "threshold_std_deg": t.elbow_std_inconsistent_deg},
                    basis="within_session",
                ))
        return items

    def _data_quality(self, board: Blackboard) -> list[FeedbackItem]:
        t = self.thresholds
        metadata = board.video_metadata
        pose = board.pose_frames
        assert metadata is not None and pose is not None and board.metrics is not None
        items: list[FeedbackItem] = []

        if not board.metrics:
            items.append(FeedbackItem(
                id="no_strokes",
                category="data_quality",
                title="No strokes detected",
                message="Film your whole body from the side, with the racket arm visible.",
                evidence={"frames": metadata.frames, "frames_with_pose": metadata.frames_with_pose},
                basis="measurement_quality",
            ))

        coverage = metadata.frames_with_pose / metadata.frames if metadata.frames else 0.0
        if coverage < t.min_pose_coverage:
            items.append(FeedbackItem(
                id="pose_coverage_low",
                category="data_quality",
                title="Body not always detected",
                message=(
                    f"A body was detected in {coverage * 100:.0f}% of frames. "
                    f"Keep your whole body in the frame for more reliable results."
                ),
                evidence={"pose_coverage": round(coverage, 3), "threshold": t.min_pose_coverage},
                basis="measurement_quality",
            ))

        wrist_visibility = pose.visibility[:, board.config.racket_wrist]
        detected = np.any(pose.visibility > 0, axis=1)
        if detected.any():
            low = float(np.mean(wrist_visibility[detected] < t.visibility_threshold))
            if low > t.max_low_visibility_wrist:
                items.append(FeedbackItem(
                    id="wrist_visibility_low",
                    category="data_quality",
                    title="Racket wrist sometimes unclear",
                    message=(
                        f"The racket wrist was hard to see in {low * 100:.0f}% of frames "
                        f"(usually motion blur). Speeds and angles near those moments are less "
                        f"reliable; brighter light or a higher frame rate helps."
                    ),
                    evidence={"low_visibility_fraction": round(low, 3),
                              "threshold": t.max_low_visibility_wrist},
                    basis="measurement_quality",
                ))

        if metadata.width and metadata.height:
            short_side = min(metadata.width, metadata.height)
            if short_side < t.min_short_side_px:
                items.append(FeedbackItem(
                    id="resolution_low",
                    category="data_quality",
                    title="Low video resolution",
                    message=(
                        f"The video is {metadata.width}×{metadata.height}. Recording in at least "
                        f"720p gives more precise body landmarks."
                    ),
                    evidence={"width": metadata.width, "height": metadata.height,
                              "min_short_side_px": t.min_short_side_px},
                    basis="measurement_quality",
                ))
        return items
