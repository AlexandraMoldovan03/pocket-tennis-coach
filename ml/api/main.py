"""Local analysis API for the mobile app.

Run from ml/:  .venv/bin/uvicorn api.main:app --host 0.0.0.0 --port 8000

The uploaded video is written to a temporary directory, analysed with
`pose_pipeline` and `stroke_analysis`, and deleted when the request ends.
There is no authentication: run it only on a trusted local network.
"""

from __future__ import annotations

import logging
import shutil
import tempfile
import time
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from pydantic import BaseModel

from pose_pipeline import InvalidVideoError, process_video
from pose_pipeline.video_io import SUPPORTED_EXTENSIONS
from stroke_analysis import analyze_landmarks

logger = logging.getLogger(__name__)

MODEL_PATH = Path(__file__).resolve().parent.parent / "models" / "pose_landmarker_full.task"
MAX_UPLOAD_BYTES = 1024 * 1024 * 1024  # 1 GB
CHUNK_BYTES = 1024 * 1024

StrokeType = Literal["forehand", "backhand", "serve"]

app = FastAPI(title="PocketTennisCoach local analysis")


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
    forward_swing_ms: float
    follow_through_ms: float
    peak_wrist_speed_mps_est: float
    elbow_angle_at_impact_deg: float | None
    min_right_knee_angle_deg: float | None
    shoulder_hip_separation_at_impact_deg: float | None
    max_shoulder_hip_separation_deg: float | None


class AnalysisResponse(BaseModel):
    stroke_type: StrokeType
    video: VideoInfo
    swings: list[SwingResult]
    processing_ms: float


@app.get("/health")
def health() -> dict[str, bool]:
    return {"ok": True, "model_available": MODEL_PATH.is_file()}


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


# A plain `def` endpoint runs in FastAPI's thread pool, so the CPU-bound
# analysis does not block the event loop.
@app.post("/analyses", response_model=AnalysisResponse)
def create_analysis(
    video: UploadFile = File(...),
    stroke_type: StrokeType = Form(...),
) -> AnalysisResponse:
    suffix = Path(video.filename or "").suffix.lower()
    if suffix not in SUPPORTED_EXTENSIONS:
        raise HTTPException(415, "Unsupported file type. Use MP4 or MOV.")

    started = time.perf_counter()
    work_dir = Path(tempfile.mkdtemp(prefix="ptc-analysis-"))
    try:
        input_path = work_dir / f"input{suffix}"
        _save_upload(video, input_path)

        try:
            pose = process_video(input_path, work_dir, MODEL_PATH)
        except InvalidVideoError as error:
            logger.warning("Invalid video: %s", error)
            raise HTTPException(
                422, "The video could not be read. It may be corrupted or use an unsupported codec."
            ) from error

        _, metrics = analyze_landmarks(Path(pose.output_csv_path), work_dir)
    except HTTPException:
        raise
    except Exception as error:  # noqa: BLE001 - report a clean error to the app
        logger.exception("Analysis failed")
        raise HTTPException(500, "The analysis failed on the server.") from error
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)

    return AnalysisResponse(
        stroke_type=stroke_type,
        video=VideoInfo(
            width=pose.width,
            height=pose.height,
            fps=round(pose.fps, 3),
            frames=pose.frames_processed,
            frames_with_pose=pose.frames_with_pose,
            duration_ms=round(pose.duration_ms, 1),
        ),
        swings=[
            SwingResult(
                number=m.swing.number,
                impact_ms=round(m.impact_ms, 1),
                forward_swing_ms=round(m.forward_swing_ms, 1),
                follow_through_ms=round(m.follow_through_ms, 1),
                peak_wrist_speed_mps_est=round(m.swing.peak_speed_mps, 2),
                elbow_angle_at_impact_deg=_round(m.elbow_angle_at_impact_deg),
                min_right_knee_angle_deg=_round(m.min_right_knee_angle_deg),
                shoulder_hip_separation_at_impact_deg=_round(m.shoulder_hip_separation_at_impact_deg),
                max_shoulder_hip_separation_deg=_round(m.max_shoulder_hip_separation_deg),
            )
            for m in metrics
        ],
        processing_ms=round((time.perf_counter() - started) * 1000, 0),
    )


def _round(value: float | None) -> float | None:
    return None if value is None else round(value, 1)
