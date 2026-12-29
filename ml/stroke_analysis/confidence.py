"""How far the measurements of one stroke can be relied on (0-100).

The score describes the recording, not the technique: it says whether the
inputs of the analysis were seen clearly, not how likely a feedback item is to
be right. It combines three factors, each from 0 to 1:

- wrist visibility (45%): how long the racket wrist was hidden just before the
  estimated contact. MIN_HIDDEN_RUN_MS, the limit used by `stroke_check`, gives
  0.5 and twice that gives 0;
- racket detection (35%): share of the checked frames with a racket found;
- camera clarity (20%): side views rely least on MediaPipe's estimated depth.

A plain weighted sum would let a clear racket make up for a hidden wrist, so
two caps apply:

- wrist hidden before contact: at most "low", because the contact moment
  itself (and so every value read at it) is probably wrong;
- racket path not confirmed: at most "medium". A low rise is not evidence
  against a stroke, but "high" needs positive evidence that it was one.

The weights, caps and level limits are heuristics chosen on three recordings.
They have not been validated.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal

from .camera_view import CameraView
from .racket import StrokeRacket
from .stroke_check import MIN_HIDDEN_RUN_MS, StrokeCheck

ConfidenceLevel = Literal["high", "medium", "low"]

WRIST_WEIGHT, RACKET_WEIGHT, CAMERA_WEIGHT = 0.45, 0.35, 0.20
HIGH_MIN_SCORE = 75
MEDIUM_MIN_SCORE = 50
WRIST_HIDDEN_MAX_SCORE = 39
UNCONFIRMED_MAX_SCORE = HIGH_MIN_SCORE - 1
CAMERA_CLARITY: dict[str, float] = {
    "side": 1.0,
    "front_oblique": 0.85,
    "back_oblique": 0.85,
    "front": 0.5,
    "back": 0.5,
    "unknown": 0.0,
}


@dataclass(frozen=True)
class StrokeConfidence:
    number: int
    score: int
    level: ConfidenceLevel
    wrist_visibility: float
    racket_detection: float
    camera_clarity: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "number": self.number,
            "score": self.score,
            "level": self.level,
            "wrist_visibility": round(self.wrist_visibility, 3),
            "racket_detection": round(self.racket_detection, 3),
            "camera_clarity": self.camera_clarity,
        }


def confidence_level(score: int) -> ConfidenceLevel:
    if score >= HIGH_MIN_SCORE:
        return "high"
    return "medium" if score >= MEDIUM_MIN_SCORE else "low"


def stroke_confidence(
    number: int, status: str, longest_hidden_ms: float, frames_checked: int, frames_found: int, view: str
) -> StrokeConfidence:
    wrist = min(max(1.0 - longest_hidden_ms / (2 * MIN_HIDDEN_RUN_MS), 0.0), 1.0)
    racket = min(frames_found / frames_checked, 1.0) if frames_checked > 0 else 0.0
    camera = CAMERA_CLARITY.get(view, 0.0)
    score = round(100 * (WRIST_WEIGHT * wrist + RACKET_WEIGHT * racket + CAMERA_WEIGHT * camera))
    if status == "wrist_hidden":
        score = min(score, WRIST_HIDDEN_MAX_SCORE)
    elif status != "confirmed":
        score = min(score, UNCONFIRMED_MAX_SCORE)
    return StrokeConfidence(number, score, confidence_level(score), wrist, racket, camera)


def score_strokes(
    checks: list[StrokeCheck], racket: list[StrokeRacket], view: CameraView
) -> list[StrokeConfidence]:
    by_number = {item.number: item for item in racket}
    scores = []
    for check in checks:
        found = by_number.get(check.number)
        scores.append(stroke_confidence(
            check.number, check.status, check.longest_hidden_ms,
            found.frames_checked if found else 0, found.frames_found if found else 0, view.view))
    return scores


def confidence_from_result(result: dict[str, Any]) -> list[StrokeConfidence]:
    """The same scores from a stored analysis. Empty for sessions analysed
    before the stroke checks or the camera view existed: their confidence is
    unknown, which is not the same as low."""
    view = (result.get("camera_view") or {}).get("view")
    if view is None:
        return []
    racket = {item["number"]: item for item in result.get("racket") or []}
    scores = []
    for check in result.get("stroke_checks") or []:
        found = racket.get(check["number"], {})
        scores.append(stroke_confidence(
            check["number"], check["status"], check["longest_hidden_ms"],
            found.get("frames_checked", 0), found.get("frames_found", 0), view))
    return scores
