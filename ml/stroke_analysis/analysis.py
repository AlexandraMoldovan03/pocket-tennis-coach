"""Entry point used by the CLI and, later, by a backend."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

from .export import write_swings_csv
from .landmarks import clean, load_landmarks
from .metrics import SwingMetrics, compute_metrics
from .overlay import render_overlay
from .swings import RIGHT_WRIST, detect_swings


@dataclass(frozen=True)
class AnalysisSummary:
    landmarks_csv: str
    swings_csv: str
    overlay_video: str | None
    frames: int
    peak_threshold_mps: float
    swing_count: int
    swing_impact_times_s: list[float] = field(default_factory=list)


def analyze_landmarks(
    landmarks_csv: Path,
    output_dir: Path,
    pose_video: Path | None = None,
    wrist: int = RIGHT_WRIST,
) -> tuple[AnalysisSummary, list[SwingMetrics]]:
    series = clean(load_landmarks(landmarks_csv))
    swings, threshold = detect_swings(series, wrist)
    metrics = [compute_metrics(series, swing) for swing in swings]

    stem = landmarks_csv.stem.removesuffix("_landmarks")
    swings_csv = output_dir / f"{stem}_swings.csv"
    write_swings_csv(swings_csv, metrics)

    overlay_video = None
    if pose_video is not None:
        overlay_video = output_dir / f"{stem}_swings.mp4"
        render_overlay(pose_video, overlay_video, swings)

    summary = AnalysisSummary(
        landmarks_csv=str(landmarks_csv),
        swings_csv=str(swings_csv),
        overlay_video=str(overlay_video) if overlay_video else None,
        frames=series.frame_count,
        peak_threshold_mps=round(threshold, 2),
        swing_count=len(swings),
        swing_impact_times_s=[round(m.impact_ms / 1000, 2) for m in metrics],
    )
    return summary, metrics
