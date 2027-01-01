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

from stroke_analysis.camera_view import CameraView
from stroke_analysis.confidence import MEDIUM_MIN_SCORE
from stroke_analysis.metrics import SwingMetrics
from stroke_analysis.racket import StrokeRacket
from stroke_analysis.stroke_check import MIN_HIDDEN_RUN_MS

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
    min_feet_visible_fraction: float = 0.8
    # Below this the person fills less of MediaPipe's pose crop than the model
    # expects, so landmarks get coarser.
    min_body_height_px: int = 300
    # Racket path, in body heights (see stroke_analysis.racket). A topspin
    # forehand brushes up the ball: the tip ends far above its lowest point.
    flat_path_rise_bh: float = 0.5  # median rise below this = fairly flat path
    # Below 0 the tip never dropped below the hand before contact.
    no_racket_drop_bh: float = 0.0
    min_racket_strokes: int = 2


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


def _low_confidence(board: Blackboard) -> set[int]:
    return {c.number for c in board.stroke_confidence or [] if c.level == "low"}


def _not_forehands(board: Blackboard) -> dict[int, str]:
    """Number → kind of the strokes the forehand rules do not apply to."""
    return {t.number: t.kind for t in board.stroke_turns or [] if t.kind != "forehand"}


def _strokes_label(numbers: list[int]) -> str:
    joined = ", ".join(f"#{n}" for n in numbers)
    return f"Stroke {joined}" if len(numbers) == 1 else f"Strokes {joined}"


class FeedbackGenerator(KnowledgeSource):
    name = "FeedbackGenerator"
    requires = frozenset({"metrics", "video_metadata", "pose_frames", "camera_view", "stroke_checks",
                          "stroke_confidence", "racket", "stroke_turns"})
    produces = frozenset({"feedback"})

    def __init__(self, thresholds: FeedbackThresholds | None = None) -> None:
        self.thresholds = thresholds or FeedbackThresholds()

    def contribute(self, board: Blackboard) -> dict[str, Any]:
        assert board.metrics is not None
        items: list[FeedbackItem] = []
        # Strokes with low confidence are left out of every technique rule: their
        # values would change the medians without being reliable themselves. The
        # rules are written for forehands, so other strokes are left out too.
        excluded = _low_confidence(board) | _not_forehands(board).keys()
        reliable = [m for m in board.metrics if m.swing.number not in excluded]
        items += self._technique(reliable, board.config.dominant_hand)
        items += self._racket_path(board)
        items += self._consistency(reliable)
        items += self._data_quality(board)
        items += self._recording_setup(board)
        return {"feedback": items}

    def _technique(self, metrics: list[SwingMetrics], side: str) -> list[FeedbackItem]:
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
                        f"Your {side} knee stays fairly straight during the forward swing "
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
                        f"Your {side} knee bends during the forward swing (median minimum "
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

    def _racket_values(self, board: Blackboard, attribute: str) -> list[tuple[int, float]]:
        """One racket value per stroke, leaving out strokes whose wrist was
        hidden before contact (their contact, and so the window, may be wrong),
        any other stroke with low confidence and strokes that are not forehands."""
        hidden = {c.number for c in board.stroke_checks or [] if c.status == "wrist_hidden"}
        hidden |= _low_confidence(board) | _not_forehands(board).keys()
        racket: list[StrokeRacket] = board.racket or []
        return [(r.number, float(getattr(r, attribute))) for r in racket
                if r.number not in hidden and getattr(r, attribute) is not None]

    def _racket_path(self, board: Blackboard) -> list[FeedbackItem]:
        t = self.thresholds
        items: list[FeedbackItem] = []
        caveat = ("The racket is found by a general object detector and measured in the image, "
                  "so treat this as indicative.")

        rise = self._racket_values(board, "rise_bh")
        if len(rise) >= t.min_racket_strokes:
            summary = _summary([(n, v * 100) for n, v in rise])
            evidence = {"metric": "racket_rise_percent_body_height", **summary,
                        "threshold_percent": round(t.flat_path_rise_bh * 100)}
            if summary["median"] < t.flat_path_rise_bh * 100:
                items.append(FeedbackItem(
                    id="swing_path_flat",
                    category="technique",
                    title="Fairly flat swing path",
                    message=(
                        f"After contact your racket tip rises a median {summary['median']:.0f}% of your "
                        f"height above its lowest point. Swinging more from low to high brushes up the "
                        f"back of the ball, which adds topspin and margin over the net. {caveat}"
                    ),
                    evidence=evidence,
                    basis="heuristic_threshold",
                ))
            else:
                items.append(FeedbackItem(
                    id="swing_path_low_to_high",
                    category="technique",
                    title="Low-to-high swing path",
                    message=(
                        f"After contact your racket tip rises a median {summary['median']:.0f}% of your "
                        f"height above its lowest point, a clear low-to-high path that supports topspin. "
                        f"{caveat}"
                    ),
                    evidence=evidence,
                    basis="heuristic_threshold",
                ))

        drop = self._racket_values(board, "tip_drop_bh")
        if len(drop) >= t.min_racket_strokes:
            summary = _summary([(n, v * 100) for n, v in drop])
            if summary["median"] < t.no_racket_drop_bh * 100:
                above = [n for n, v in drop if v < t.no_racket_drop_bh]
                items.append(FeedbackItem(
                    id="racket_drop_missing",
                    category="technique",
                    title="Racket tip stays above your hand",
                    message=(
                        f"Before contact the racket tip stayed above your hand on {_strokes_label(above)}. "
                        f"Letting the tip drop below the hand before swinging up makes a low-to-high path "
                        f"easier. {caveat}"
                    ),
                    evidence={"metric": "racket_tip_drop_percent_body_height", **summary,
                              "strokes_tip_above_hand": above,
                              "threshold_percent": round(t.no_racket_drop_bh * 100)},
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

        items += self._other_strokes(board)
        items += self._stroke_checks(board)
        items += self._low_confidence_strokes(board)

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

    def _other_strokes(self, board: Blackboard) -> list[FeedbackItem]:
        others = _not_forehands(board)
        if not others:
            return []
        backhands = [n for n, kind in others.items() if kind == "backhand"]
        unclear = [n for n, kind in others.items() if kind == "unclassified"]
        parts = []
        if backhands:
            parts.append(f"{_strokes_label(backhands)}: recognised as "
                         f"{'a backhand' if len(backhands) == 1 else 'backhands'}.")
        if unclear:
            parts.append(f"{_strokes_label(unclear)}: not recognised as a forehand or a backhand. This can be "
                         f"a serve, a movement without a hit, or an arm that was hard to see.")
        return [FeedbackItem(
            id="strokes_not_forehand",
            category="data_quality",
            title="Only forehands get technique feedback",
            message=" ".join(parts) + " The technique rules are written for forehands, so "
                    + ("this stroke is" if len(others) == 1 else "these strokes are") + " left out of them.",
            evidence={"strokes": list(others), "backhand": backhands, "unclassified": unclear},
            basis="heuristic_threshold",
        )]

    def _stroke_checks(self, board: Blackboard) -> list[FeedbackItem]:
        checks = board.stroke_checks or []
        # Only a hidden wrist is reported: a racket that did not visibly rise is
        # not evidence against a stroke (see stroke_analysis.stroke_check).
        hidden = [c for c in checks if c.status == "wrist_hidden"]
        if not hidden:
            return []
        numbers = [c.number for c in hidden]
        return [FeedbackItem(
            id="wrist_hidden_before_contact",
            category="data_quality",
            title="Racket wrist hidden before contact",
            message=(
                f"{_strokes_label(numbers)}: the racket wrist was hidden just before the estimated "
                f"contact, so the real swing may have been missed and the contact estimated too late. "
                f"{'It is' if len(numbers) == 1 else 'They are'} left out of the technique feedback; "
                f"filming from the side keeps the racket arm visible."
            ),
            evidence={
                "strokes": numbers,
                "longest_hidden_ms": {c.number: round(c.longest_hidden_ms, 1) for c in hidden},
                "min_hidden_run_ms": MIN_HIDDEN_RUN_MS,
            },
            basis="heuristic_threshold",
        )]

    def _low_confidence_strokes(self, board: Blackboard) -> list[FeedbackItem]:
        low = sorted(_low_confidence(board))
        if not low:
            return []
        scores = {c.number: c.score for c in board.stroke_confidence or []}
        evidence = {"strokes": low, "confidence_score": {n: scores[n] for n in low},
                    "min_score": MEDIUM_MIN_SCORE}
        if len(low) == len(board.metrics or []):
            return [FeedbackItem(
                id="insufficient_data",
                category="data_quality",
                title="Not enough data for a reliable assessment",
                message=(
                    "None of the strokes was seen clearly enough for technique feedback. "
                    "Check the camera angle or racket visibility."
                ),
                evidence=evidence,
                basis="measurement_quality",
            )]
        # A hidden wrist already has its own, more specific note.
        hidden = {c.number for c in board.stroke_checks or [] if c.status == "wrist_hidden"}
        others = [n for n in low if n not in hidden]
        if not others:
            return []
        return [FeedbackItem(
            id="strokes_low_confidence",
            category="data_quality",
            title="Some strokes left out",
            message=(
                f"{_strokes_label(others)}: not enough data for a reliable assessment, so "
                f"{'it is' if len(others) == 1 else 'they are'} left out of the technique feedback. "
                f"Check the camera angle or racket visibility."
            ),
            evidence={**evidence, "strokes": others},
            basis="measurement_quality",
        )]

    # What each view means for the measurements. Rotation and knee bend are
    # measured from 3D landmarks; the part of a movement that happens towards
    # the camera comes from MediaPipe's depth estimate, its least precise output.
    _VIEW_NOTES = {
        "front": (
            "Filmed from the front",
            "Knee bend and shoulder turn happen mostly towards the camera from here, so they rely "
            "on estimated depth. Filming from the side or at an angle measures them more directly.",
        ),
        "back": (
            "Filmed from behind",
            "Knee bend and shoulder turn happen mostly towards the camera from here, so they rely "
            "on estimated depth. Filming from the side or at an angle measures them more directly.",
        ),
        "front_oblique": (
            "Filmed at an angle from the front",
            "Knee bend and shoulder turn are both partly visible in the image, a reasonable setup "
            "for this analysis.",
        ),
        "back_oblique": (
            "Filmed at an angle from behind",
            "Knee bend and shoulder turn are both partly visible in the image, a reasonable setup "
            "for this analysis.",
        ),
        "side": (
            "Filmed from the side",
            "Knee bend and shoulder turn move mostly across the image from here, so they are "
            "measured with the least reliance on estimated depth.",
        ),
    }

    def _recording_setup(self, board: Blackboard) -> list[FeedbackItem]:
        t = self.thresholds
        view: CameraView | None = board.camera_view
        metadata = board.video_metadata
        assert view is not None and metadata is not None
        items: list[FeedbackItem] = []

        if view.view != "unknown" and view.torso_yaw_deg is not None:
            title, note = self._VIEW_NOTES[view.view]
            message = f"You face about {view.torso_yaw_deg:.0f}° away from the camera between strokes. {note}"
            racket_side = board.config.dominant_hand
            if view.near_side is not None and view.near_side != racket_side:
                message += " Your racket arm is on the far side of your body, so it may be hidden at times."
            items.append(FeedbackItem(
                id="camera_view",
                category="data_quality",
                title=title,
                message=message,
                evidence={
                    "view": view.view,
                    "torso_yaw_deg": round(view.torso_yaw_deg, 1),
                    "yaw_spread_deg": None if view.yaw_spread_deg is None else round(view.yaw_spread_deg, 1),
                    "near_side": view.near_side,
                    "frames_used": view.frames_used,
                },
                basis="measurement_quality",
            ))

        if view.feet_visible_fraction is not None and view.feet_visible_fraction < t.min_feet_visible_fraction:
            items.append(FeedbackItem(
                id="feet_out_of_frame",
                category="data_quality",
                title="Feet not always in view",
                message=(
                    f"Both ankles were visible in {view.feet_visible_fraction * 100:.0f}% of frames. "
                    f"Keep your feet in the frame so knee angles can be measured."
                ),
                evidence={"feet_visible_fraction": round(view.feet_visible_fraction, 3),
                          "threshold": t.min_feet_visible_fraction},
                basis="measurement_quality",
            ))

        if view.body_height_fraction is not None and metadata.height:
            body_px = view.body_height_fraction * metadata.height
            if body_px < t.min_body_height_px:
                items.append(FeedbackItem(
                    id="player_small_in_frame",
                    category="data_quality",
                    title="You appear small in the video",
                    message=(
                        f"From nose to ankles you span about {body_px:.0f} pixels of the frame height. "
                        f"Moving the camera closer gives more precise landmarks."
                    ),
                    evidence={"body_height_px": round(body_px), "threshold_px": t.min_body_height_px,
                              "body_height_fraction": round(view.body_height_fraction, 3)},
                    basis="measurement_quality",
                ))
        return items
