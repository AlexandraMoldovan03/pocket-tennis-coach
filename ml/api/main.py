"""Local analysis API for the mobile app.

Run from ml/:  .venv/bin/uvicorn api.main:app --host 0.0.0.0 --port 8000

The uploaded video is written to a temporary directory, analysed by the
blackboard pipeline (`blackboard.analyze_video`), and deleted when the request ends.
The result (metrics and feedback, never the video) is saved to a local SQLite
session history in `PTC_DATA_DIR` (default `ml/data/`).
There is no authentication: run it only on a trusted local network.
"""

from __future__ import annotations

import logging
import os
import shutil
import statistics
import tempfile
import time
from dataclasses import asdict
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, Response, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from blackboard import AnalysisConfig, Blackboard, ControllerError, analyze_video, compare_with_reference
from pose_pipeline import InvalidVideoError
from pose_pipeline.video_io import SUPPORTED_EXTENSIONS
from sessions import FrameStore, SessionStore, StoredSession, compare_results, reference_warnings
from stroke_analysis.camera_view import CameraView
from stroke_analysis.confidence import confidence_from_result
from stroke_analysis.curves import StrokeCurve
from stroke_analysis.drills import drill_for
from stroke_analysis.pose_track import build_pose_track
from stroke_analysis.stroke_type import StrokeKind, forehand_swings

logger = logging.getLogger(__name__)

ML_DIR = Path(__file__).resolve().parent.parent
MODEL_PATH = ML_DIR / "models" / "pose_landmarker_full.task"
# Optional: EfficientDet-Lite2 (COCO); without it the racket is not tracked.
RACKET_MODEL_PATH = ML_DIR / "models" / "efficientdet_lite2.tflite"
DATA_DIR = Path(os.environ.get("PTC_DATA_DIR", ML_DIR / "data"))
MAX_UPLOAD_BYTES = 1024 * 1024 * 1024  # 1 GB
CHUNK_BYTES = 1024 * 1024

StrokeType = Literal["forehand", "backhand", "serve"]
Hand = Literal["right", "left"]

app = FastAPI(title="PocketTennisCoach local analysis")


@app.middleware("http")
async def no_store(request: Request, call_next):  # type: ignore[no-untyped-def]
    """Session data changes with every analysis; stop clients (iOS URL cache)
    from showing an older list."""
    response = await call_next(request)
    # Key-frame images set their own (cacheable) header: they never change.
    response.headers.setdefault("Cache-Control", "no-store")
    return response


class VideoInfo(BaseModel):
    width: int
    height: int
    fps: float
    frames: int
    frames_with_pose: int
    duration_ms: float


class SwingResult(BaseModel):
    number: int
    impact_ms: float
    # None when the start / end of the stroke fell in missing pose data.
    forward_swing_ms: float | None
    follow_through_ms: float | None
    peak_wrist_speed_mps_est: float
    elbow_angle_at_impact_deg: float | None
    min_right_knee_angle_deg: float | None
    shoulder_hip_separation_at_impact_deg: float | None
    max_shoulder_hip_separation_deg: float | None
    # Added with contact detection; None for older sessions. The ranges are
    # (lowest, highest) within the time the contact may really have been.
    contact_source: Literal["sound_and_motion", "motion"] | None = None
    elbow_angle_range_deg: tuple[float, float] | None = None
    shoulder_hip_separation_range_deg: tuple[float, float] | None = None
    # Added with stroke classification; None for older sessions. Backhand has
    # not been checked on real backhands (see stroke_analysis.stroke_type).
    stroke_kind: StrokeKind | None = None
    arm_turn_deg: float | None = None


class DrillResult(BaseModel):
    title: str
    purpose: str
    steps: list[str]
    dose: str
    cue: str
    check: str


class FeedbackResult(BaseModel):
    id: str
    category: str
    title: str
    message: str
    evidence: dict[str, Any]
    basis: str
    # A practice drill for improvement items. Picked when the result is sent
    # and never stored, so old sessions show the current catalogue too.
    drill: DrillResult | None = None


def _feedback_results(items: list[dict[str, Any]]) -> list[FeedbackResult]:
    results = []
    for item in items:
        fields = {key: value for key, value in item.items() if key != "drill"}
        drill = drill_for(fields["id"], fields.get("evidence") or {})
        results.append(FeedbackResult(**fields, drill=None if drill is None else DrillResult(**drill.to_dict())))
    return results


class CameraViewResult(BaseModel):
    view: Literal["front", "front_oblique", "side", "back_oblique", "back", "unknown"]
    torso_yaw_deg: float | None
    yaw_spread_deg: float | None
    near_side: Literal["left", "right"] | None
    body_height_fraction: float | None
    feet_visible_fraction: float | None
    frames_used: int


class KeyMomentResult(BaseModel):
    moment: Literal["racket_back", "forward_start", "pre_contact", "contact", "finish"]
    label: str
    frame_index: int
    offset_ms: float
    has_image: bool


class StrokeKeyFramesResult(BaseModel):
    number: int
    moments: list[KeyMomentResult]


class StrokeRacketResult(BaseModel):
    """Racket box measurements around the estimated contact (image plane,
    body heights). None when too few frames had a detected racket."""

    number: int
    frames_checked: int
    frames_found: int
    tip_drop_bh: float | None  # positive = tip below the wrist at its lowest point
    lowest_tip_offset_ms: float | None
    rise_bh: float | None  # positive = tip higher after contact than at its lowest


class StrokeCheckResult(BaseModel):
    """Whether the stroke looks like a real, well-timed forehand (heuristic,
    see stroke_analysis.stroke_check)."""

    number: int
    status: Literal["confirmed", "wrist_hidden", "not_confirmed", "unknown"]
    rise_bh: float | None
    longest_hidden_ms: float


class StrokeConfidenceResult(BaseModel):
    """How clearly the stroke was recorded, 0-100 (heuristic, see
    stroke_analysis.confidence). The three factors are fractions."""

    number: int
    score: int
    level: Literal["high", "medium", "low"]
    wrist_visibility: float
    racket_detection: float
    camera_clarity: float


class PoseTrackResult(BaseModel):
    landmarks: list[int]
    t_ms: list[float]
    points: list[list[float | None]]


class AnalysisResponse(BaseModel):
    stroke_type: StrokeType
    video: VideoInfo
    swings: list[SwingResult]
    processing_ms: float
    # Added in Checkpoint 8; older clients ignore it.
    feedback: list[FeedbackResult] = []
    # Added with the session history; None if the result could not be saved.
    session_id: str | None = None
    created_at: str | None = None
    # Added with camera-view estimation; None for sessions saved before it.
    camera_view: CameraViewResult | None = None
    # Set on sessions loaded from the history that were marked as a reference.
    reference_label: str | None = None
    # Added with key-frame images; empty for sessions analysed before them.
    key_frames: list[StrokeKeyFramesResult] = []
    # Added with racket tracking; empty when the model is missing or for older sessions.
    racket: list[StrokeRacketResult] = []
    # Added with stroke checks; empty for older sessions.
    stroke_checks: list[StrokeCheckResult] = []
    # Worked out when the result is sent and never stored, so saved sessions get
    # it too; empty for sessions without stroke checks.
    stroke_confidence: list[StrokeConfidenceResult] = []
    # The racket hand. For "left", the arm and knee values describe the left side.
    dominant_hand: Hand = "right"
    # The skeleton for the video overlay. Only in the fresh analysis response:
    # the video stays on the phone, so history sessions have nothing to draw on.
    pose_track: PoseTrackResult | None = None


class SessionSummary(BaseModel):
    id: str
    created_at: str
    stroke_type: StrokeType
    swing_count: int
    duration_ms: float
    median_peak_wrist_speed_mps: float | None
    camera_view: str | None = None
    reference_label: str | None = None
    # False for sessions saved before stroke curves were stored; they cannot
    # take part in a reference comparison.
    has_curves: bool = False
    # False for sessions analysed before key-frame images were stored.
    has_frames: bool = False


class ReferenceLabel(BaseModel):
    label: str = Field(min_length=1, max_length=40)


class ReferenceChannel(BaseModel):
    channel: str
    label: str
    unit: str
    moment: str
    user_value: float | None
    reference_value: float | None
    difference: float | None
    mean_abs_difference: float | None


class ReferenceDifference(BaseModel):
    channel: str
    difference: float
    message: str


class ReferenceStroke(BaseModel):
    number: int
    deviation_deg: float
    forward_swing_ms: float
    follow_through_ms: float


class ReferenceTiming(BaseModel):
    user_forward_swing_ms: float | None
    reference_forward_swing_ms: float
    user_follow_through_ms: float | None
    reference_follow_through_ms: float


class AlignedChannel(BaseModel):
    reference: list[float]
    user: list[float]


class AlignedCurve(BaseModel):
    user_stroke: int
    t_ms: list[float]
    impact_index: int
    channels: dict[str, AlignedChannel]


class ReferenceComparisonResponse(BaseModel):
    session: SessionSummary
    reference: SessionSummary
    reference_stroke: int
    closest_stroke: int
    deviation_deg_median: float | None
    strokes: list[ReferenceStroke]
    channels: list[ReferenceChannel]
    differences: list[ReferenceDifference]
    timing: ReferenceTiming
    aligned_curve: AlignedCurve
    warnings: list["ComparisonWarning"]


class MetricStats(BaseModel):
    strokes: int
    median: float | None
    std: float | None


class MetricComparison(BaseModel):
    metric: str
    label: str
    unit: str
    baseline: MetricStats
    current: MetricStats
    median_change: float | None
    std_change: float | None


class FeedbackReference(BaseModel):
    id: str
    title: str


class ComparisonWarning(BaseModel):
    id: str
    message: str


class ComparisonResponse(BaseModel):
    baseline: SessionSummary  # the older session
    current: SessionSummary  # the newer session
    metrics: list[MetricComparison]
    feedback_only_in_baseline: list[FeedbackReference]
    feedback_only_in_current: list[FeedbackReference]
    warnings: list[ComparisonWarning]


@lru_cache(maxsize=1)
def get_store() -> SessionStore:
    return SessionStore(DATA_DIR / "sessions.sqlite3")


@lru_cache(maxsize=1)
def get_frame_store() -> FrameStore:
    return FrameStore(DATA_DIR / "frames")


@app.get("/health")
def health() -> dict[str, bool]:
    return {"ok": True, "model_available": MODEL_PATH.is_file(),
            "racket_model_available": RACKET_MODEL_PATH.is_file()}


def _save_upload(upload: UploadFile, destination: Path) -> None:
    written = 0
    with destination.open("wb") as file:
        while chunk := upload.file.read(CHUNK_BYTES):
            written += len(chunk)
            if written > MAX_UPLOAD_BYTES:
                raise HTTPException(413, "The video is larger than 1 GB.")
            file.write(chunk)
    if written == 0:
        raise HTTPException(400, "The uploaded file is empty.")


def analysis_response(board: Blackboard, processing_ms: float) -> AnalysisResponse:
    """The finished blackboard as the JSON the app receives."""
    video_metadata = board.video_metadata
    assert video_metadata is not None and board.metrics is not None and board.feedback is not None
    sources = {contact.number: contact.source for contact in board.contacts or []}
    turns = {turn.number: turn for turn in board.stroke_turns or []}
    return AnalysisResponse(
        stroke_type=board.config.stroke_type,
        video=VideoInfo(
            width=video_metadata.width or 0,
            height=video_metadata.height or 0,
            fps=round(video_metadata.fps, 3),
            frames=video_metadata.frames,
            frames_with_pose=video_metadata.frames_with_pose,
            duration_ms=round(video_metadata.duration_ms, 1),
        ),
        swings=[
            SwingResult(
                number=m.swing.number,
                impact_ms=round(m.impact_ms, 1),
                forward_swing_ms=_round(m.forward_swing_ms),
                follow_through_ms=_round(m.follow_through_ms),
                peak_wrist_speed_mps_est=round(m.swing.peak_speed_mps, 2),
                elbow_angle_at_impact_deg=_round(m.elbow_angle_at_impact_deg),
                min_right_knee_angle_deg=_round(m.min_right_knee_angle_deg),
                shoulder_hip_separation_at_impact_deg=_round(m.shoulder_hip_separation_at_impact_deg),
                max_shoulder_hip_separation_deg=_round(m.max_shoulder_hip_separation_deg),
                contact_source=sources.get(m.swing.number),
                elbow_angle_range_deg=_round_range(m.elbow_angle_range_deg),
                shoulder_hip_separation_range_deg=_round_range(m.shoulder_hip_separation_range_deg),
                stroke_kind=turns[m.swing.number].kind if m.swing.number in turns else None,
                arm_turn_deg=_round(turns[m.swing.number].arm_turn_deg) if m.swing.number in turns else None,
            )
            for m in board.metrics
        ],
        processing_ms=processing_ms,
        feedback=_feedback_results([asdict(item) for item in board.feedback]),
        camera_view=_camera_view_result(board.camera_view),
        key_frames=[StrokeKeyFramesResult(**item.to_dict()) for item in board.key_frames or []],
        racket=[StrokeRacketResult(**item.to_dict()) for item in board.racket or []],
        stroke_checks=[StrokeCheckResult(**item.to_dict()) for item in board.stroke_checks or []],
        stroke_confidence=[StrokeConfidenceResult(**item.to_dict()) for item in board.stroke_confidence or []],
        dominant_hand=board.config.dominant_hand,
        pose_track=PoseTrackResult(**build_pose_track(board.pose_frames).to_dict())
        if board.pose_frames is not None else None,
    )


def stored_result(response: AnalysisResponse) -> dict[str, Any]:
    """The part of a response that is saved; the rest is worked out when it is read."""
    return response.model_dump(exclude={
        "session_id": True, "created_at": True, "reference_label": True, "pose_track": True,
        "stroke_confidence": True, "feedback": {"__all__": {"drill"}},
    })


# A plain `def` endpoint runs in FastAPI's thread pool, so the CPU-bound
# analysis does not block the event loop.
@app.post("/analyses", response_model=AnalysisResponse)
def create_analysis(
    video: UploadFile = File(...),
    stroke_type: StrokeType = Form(...),
    dominant_hand: Hand = Form("right"),
    store: SessionStore = Depends(get_store),
    frame_store: FrameStore = Depends(get_frame_store),
) -> AnalysisResponse:
    suffix = Path(video.filename or "").suffix.lower()
    if suffix not in SUPPORTED_EXTENSIONS:
        raise HTTPException(415, "Unsupported file type. Use MP4 or MOV.")

    started = time.perf_counter()
    work_dir = Path(tempfile.mkdtemp(prefix="ptc-analysis-"))
    try:
        input_path = work_dir / f"input{suffix}"
        _save_upload(video, input_path)

        config = AnalysisConfig(model_path=MODEL_PATH, stroke_type=stroke_type, dominant_hand=dominant_hand,
                                racket_model_path=RACKET_MODEL_PATH)
        try:
            board = analyze_video(input_path, config)
        except ControllerError as error:
            if isinstance(error.__cause__, InvalidVideoError):
                logger.warning("Invalid video: %s", error.__cause__)
                raise HTTPException(
                    422, "The video could not be read. It may be corrupted or use an unsupported codec."
                ) from error
            raise
    except HTTPException:
        raise
    except Exception as error:  # noqa: BLE001 - report a clean error to the app
        logger.exception("Analysis failed")
        raise HTTPException(500, "The analysis failed on the server.") from error
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)

    response = analysis_response(board, round((time.perf_counter() - started) * 1000, 0))
    stored = stored_result(response)
    # Curves are kept for reference comparisons but not sent to the app.
    stored["stroke_curves"] = [curve.to_dict() for curve in board.stroke_curves or []]
    try:
        session = store.add(stroke_type, stored)
    except Exception:  # noqa: BLE001 - the analysis is still valid without history
        logger.exception("Could not save the session")
        return response.model_copy(update={"key_frames": []})
    try:
        frame_store.save(session.id, board.key_frames or [])
    except Exception:  # noqa: BLE001 - the images are optional; the app shows placeholders
        logger.exception("Could not save the key-frame images")
    return response.model_copy(update={"session_id": session.id, "created_at": session.created_at})


def _summary(session: StoredSession) -> SessionSummary:
    swings = session.result["swings"]
    speeds = [swing["peak_wrist_speed_mps_est"] for swing in forehand_swings(session.result)]
    median_speed = statistics.median(speeds) if speeds else None
    return SessionSummary(
        id=session.id,
        created_at=session.created_at,
        stroke_type=session.stroke_type,
        swing_count=len(swings),
        duration_ms=session.result["video"]["duration_ms"],
        median_peak_wrist_speed_mps=None if median_speed is None else round(median_speed, 2),
        camera_view=(session.result.get("camera_view") or {}).get("view"),
        reference_label=session.reference_label,
        has_curves=bool(session.result.get("stroke_curves")),
        has_frames=any(m.get("has_image") for stroke in session.result.get("key_frames") or []
                       for m in stroke.get("moments", [])),
    )


def _get_session(store: SessionStore, session_id: str) -> StoredSession:
    session = store.get(session_id)
    if session is None:
        raise HTTPException(404, "Session not found.")
    return session


@app.get("/sessions", response_model=list[SessionSummary])
def list_sessions(store: SessionStore = Depends(get_store)) -> list[SessionSummary]:
    return [_summary(session) for session in store.list()]


@app.get("/sessions/{session_id}", response_model=AnalysisResponse)
def get_session(session_id: str, store: SessionStore = Depends(get_store)) -> AnalysisResponse:
    session = _get_session(store, session_id)
    # The stored values for these keys (if any) are replaced by the store's own.
    return AnalysisResponse(**{**session.result, "session_id": session.id, "created_at": session.created_at,
                               "reference_label": session.reference_label,
                               "stroke_confidence": [item.to_dict() for item in confidence_from_result(session.result)],
                               "feedback": _feedback_results(session.result.get("feedback") or [])})


@app.put("/sessions/{session_id}/reference", response_model=SessionSummary)
def mark_reference(session_id: str, body: ReferenceLabel,
                   store: SessionStore = Depends(get_store)) -> SessionSummary:
    """Marks a session as a reference, e.g. a coach's or a professional's strokes."""
    session = store.set_reference_label(session_id, body.label.strip())
    if session is None:
        raise HTTPException(404, "Session not found.")
    return _summary(session)


@app.delete("/sessions/{session_id}/reference", response_model=SessionSummary)
def unmark_reference(session_id: str, store: SessionStore = Depends(get_store)) -> SessionSummary:
    session = store.set_reference_label(session_id, None)
    if session is None:
        raise HTTPException(404, "Session not found.")
    return _summary(session)


@app.delete("/sessions/{session_id}", status_code=204)
def delete_session(session_id: str, store: SessionStore = Depends(get_store),
                   frame_store: FrameStore = Depends(get_frame_store)) -> Response:
    if not store.delete(session_id):
        raise HTTPException(404, "Session not found.")
    frame_store.delete(session_id)
    return Response(status_code=204)


@app.get("/sessions/{session_id}/frames/{number}/{moment}")
def get_key_frame(session_id: str, number: int, moment: str,
                  frame_store: FrameStore = Depends(get_frame_store)) -> FileResponse:
    """One key-moment image (JPEG) of one stroke."""
    path = frame_store.path(session_id, number, moment)
    if path is None:
        raise HTTPException(404, "Image not found.")
    # An analysis never changes after it is saved, so the image can be cached.
    return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=86400"})


@app.get("/comparisons", response_model=ComparisonResponse)
def compare_sessions(
    a: str = Query(..., description="Session id"),
    b: str = Query(..., description="Session id"),
    store: SessionStore = Depends(get_store),
) -> ComparisonResponse:
    """Compares two sessions; the older one is always the baseline."""
    if a == b:
        raise HTTPException(400, "Choose two different sessions.")
    baseline, current = sorted((_get_session(store, a), _get_session(store, b)), key=lambda s: s.created_at)
    comparison = compare_results(
        {**baseline.result, "stroke_type": baseline.stroke_type},
        {**current.result, "stroke_type": current.stroke_type},
    )
    return ComparisonResponse(baseline=_summary(baseline), current=_summary(current), **comparison)


@app.get("/reference-comparisons", response_model=ReferenceComparisonResponse)
def compare_with_reference_session(
    session: str = Query(..., description="Session id of the player"),
    reference: str = Query(..., description="Session id of the reference"),
    store: SessionStore = Depends(get_store),
) -> ReferenceComparisonResponse:
    """Aligns the player's strokes with the reference template (DTW) on the blackboard."""
    if session == reference:
        raise HTTPException(400, "Choose a reference different from the session.")
    player, model = _get_session(store, session), _get_session(store, reference)
    curves, reference_curves = _forehand_curves(player), _forehand_curves(model)
    if not curves or not reference_curves:
        raise HTTPException(
            409, "One of the sessions has no stroke curves (no forehands, or analysed before this feature). "
                 "Analyse that video again.")
    try:
        board = compare_with_reference(curves, reference_curves)
    except ControllerError as error:
        logger.warning("Reference comparison failed: %s", error)
        raise HTTPException(422, "The strokes could not be compared: too few body angles were measured.") from error
    assert board.reference_comparison is not None
    warnings = reference_warnings(
        {**player.result, "stroke_type": player.stroke_type},
        {**model.result, "stroke_type": model.stroke_type},
    )
    return ReferenceComparisonResponse(
        session=_summary(player), reference=_summary(model), warnings=warnings, **board.reference_comparison)


def _forehand_curves(session: StoredSession) -> list[StrokeCurve]:
    numbers = {swing["number"] for swing in forehand_swings(session.result)}
    curves = [StrokeCurve.from_dict(item) for item in session.result.get("stroke_curves") or []]
    return [curve for curve in curves if curve.number in numbers]


def _round_range(value: tuple[float, float] | None) -> tuple[float, float] | None:
    return None if value is None else (round(value[0], 1), round(value[1], 1))


def _round(value: float | None, digits: int = 1) -> float | None:
    return None if value is None else round(value, digits)


def _camera_view_result(view: CameraView | None) -> CameraViewResult | None:
    if view is None:
        return None
    return CameraViewResult(
        view=view.view,
        # Whole degrees, like the feedback message, so both show the same number.
        torso_yaw_deg=_round(view.torso_yaw_deg, 0),
        yaw_spread_deg=_round(view.yaw_spread_deg),
        near_side=view.near_side,
        body_height_fraction=_round(view.body_height_fraction, 3),
        feet_visible_fraction=_round(view.feet_visible_fraction, 3),
        frames_used=view.frames_used,
    )
