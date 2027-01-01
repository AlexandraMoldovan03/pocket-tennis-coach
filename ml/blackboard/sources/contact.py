"""Stroke candidates + sound of the video → strokes with a located contact."""

from __future__ import annotations

from typing import Any

from pose_pipeline.audio_io import read_audio
from stroke_analysis.contact import find_onsets, locate_contacts

from ..blackboard import Blackboard
from ..knowledge_source import KnowledgeSource


class ContactEstimator(KnowledgeSource):
    """Without a video, or without usable sound, the contact stays at peak wrist speed."""

    name = "ContactEstimator"
    requires = frozenset({"stroke_candidates", "smoothed_pose"})
    produces = frozenset({"strokes", "contacts"})

    def contribute(self, board: Blackboard) -> dict[str, Any]:
        assert board.stroke_candidates is not None and board.smoothed_pose is not None
        audio = None
        if board.config.use_audio and board.video_path is not None and board.stroke_candidates:
            audio = read_audio(board.video_path)
        onsets = None if audio is None else find_onsets(audio.samples, audio.sample_rate, audio.start_ms)
        strokes, contacts = locate_contacts(board.stroke_candidates, board.smoothed_pose.timestamps_ms, onsets)
        return {"strokes": strokes, "contacts": contacts}
