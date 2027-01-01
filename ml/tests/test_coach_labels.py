"""Coach labels: vocabulary, joining with strokes, readiness and agreement."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

import numpy as np

from stroke_analysis.coach_faults import FAULTS, GROUPS, STROKE_TYPES, faults_for
from stroke_analysis.coach_labels import agreement, fault_counts, kappa, labelled_rows, read_labels
from stroke_analysis.landmarks import NUM_LANDMARKS, LandmarkSeries
from stroke_analysis.movement import OFFSETS_MS, stroke_movement

STROKES = [{"video_id": "v", "contact_ms": "1000.0", "stroke_number": "1"},
           {"video_id": "v", "contact_ms": "4000.0", "stroke_number": "2"}]


def label(contact: float = 1000.0, coach: str = "AB", **changes) -> dict:
    return {"video_id": "v", "source": "clip.mov", "stroke_number": 1, "contact_ms": contact, "player": "J1",
            "level": "beginner", "verdict": "needs_work", "stroke_type": "forehand_topspin", "hands": "",
            "faults": {"leaning_back": 2}, "custom": {}, "main": "leaning_back", "unseen": [], "comment": "",
            "coach": coach, **changes}


class VocabularyTest(unittest.TestCase):
    def test_ids_are_unique_and_groups_and_strokes_exist(self) -> None:
        self.assertEqual(len({fault.id for fault in FAULTS}), len(FAULTS))
        for fault in FAULTS:
            self.assertIn(fault.group, GROUPS)
            self.assertTrue(set(fault.strokes) <= set(GROUPS[fault.group][1]), fault.id)
            self.assertTrue(set(fault.strokes) <= set(STROKE_TYPES), fault.id)

    def test_faults_follow_the_stroke_type(self) -> None:
        forehand = {fault.id for fault in faults_for("forehand_topspin")}
        self.assertTrue({"leaning_back", "contact_too_late"} <= forehand)
        self.assertFalse({"backhand_free_arm", "toss_misplaced", "slice_chops_down"} & forehand)


class LabelledRowsTest(unittest.TestCase):
    def test_unmarked_is_zero_and_unknown_is_empty(self) -> None:
        row = labelled_rows([label(unseen=["footwork"])], STROKES)[0][0]
        self.assertEqual(row["fault_leaning_back"], 2)
        self.assertEqual(row["fault_contact_too_late"], 0)
        self.assertIsNone(row["fault_knees_straight"])  # feet were not visible
        self.assertIsNone(row["fault_toss_misplaced"])  # belongs to the serve

    def test_strokes_that_were_not_judged_have_no_fault_values(self) -> None:
        for verdict in ("not_a_stroke", "unclear"):
            row = labelled_rows([label(verdict=verdict, stroke_type="", faults={})], STROKES)[0][0]
            self.assertIsNone(row["fault_leaning_back"])
        self.assertEqual(row["coach_label"], "")

    def test_labels_follow_the_contact_time(self) -> None:
        rows, unmatched = labelled_rows([label(4100.0), label(2500.0)], STROKES)
        self.assertEqual([row["stroke_number"] for row in rows], ["2"])
        self.assertEqual(len(unmatched), 1)

    def test_counts_and_agreement(self) -> None:
        same = [label(), label(coach="CD"), label(4000.0, faults={}, verdict="good"),
                label(4000.0, "CD", faults={}, verdict="good")]
        rows = labelled_rows(same, STROKES)[0]
        count = fault_counts(rows)[0]
        self.assertEqual((count["fault"].id, count["with"], count["without"], count["enough"]),
                         ("leaning_back", (1, 1), (1, 1), False))
        pair = agreement(rows)[0]
        self.assertEqual((pair["strokes"], pair["verdict_kappa"], pair["fault_kappa"]), (2, 1.0, 1.0))

    def test_kappa(self) -> None:
        self.assertEqual(kappa([(1, 1), (0, 0), (1, 0), (0, 1)]), 0.0)
        self.assertIsNone(kappa([(1, 1), (1, 1)]))


class ReadLabelsTest(unittest.TestCase):
    def _read(self, data: object) -> list[dict]:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "labels.json"
            path.write_text(data if isinstance(data, str) else json.dumps(data))
            return read_labels(path)

    def test_valid_file(self) -> None:
        self.assertEqual(self._read({"version": 1, "coach": "AB", "labels": [label()]})[0]["coach"], "AB")

    def test_wrong_files_are_refused(self) -> None:
        for data in ("not json", [], {"version": 1, "coach": "", "labels": []},
                     *({"version": 1, "coach": "AB", "labels": [label(**wrong)]} for wrong in (
                         {"verdict": "great"}, {"player": ""}, {"stroke_type": "lob"}, {"faults": {"typo": 1}}))):
            with self.assertRaises(ValueError):
                self._read(data)


class MovementTest(unittest.TestCase):
    def test_grid_keeps_gaps_and_video_edges_empty(self) -> None:
        times = np.arange(0, 2000, 1000 / 30)
        world = np.repeat(times[:, None, None] / 1000, NUM_LANDMARKS, axis=1).repeat(3, axis=2)
        world[(times > 900) & (times < 1000)] = np.nan
        series = LandmarkSeries(times, world, world[:, :, :2] * 0 + 0.5, np.ones((len(times), NUM_LANDMARKS)))
        moved = stroke_movement(series, 1100.0, (1080, 1920), None)
        nose_x = moved["world"][:, 0, 0]
        at = {int(offset): value for offset, value in zip(OFFSETS_MS, nose_x)}
        self.assertAlmostEqual(at[0], 1.1, places=5)
        self.assertTrue(np.isnan(at[-140]))  # no visible body
        self.assertTrue(np.isnan(at[-1200]))  # before the video starts
        self.assertAlmostEqual(moved["image"][60, 0, 0], 0.5 * 1080 / 1920, places=5)
        self.assertTrue(np.isnan(moved["racket_tip"]).all())


    def test_left_handed_image_is_mirrored_with_the_body(self) -> None:
        times = np.arange(0, 3000, 20.0)
        image = np.full((len(times), NUM_LANDMARKS, 2), 0.25)
        series = LandmarkSeries(times, np.zeros((len(times), NUM_LANDMARKS, 3)), image,
                                np.ones((len(times), NUM_LANDMARKS)))
        sample = SimpleNamespace(offset_ms=0.0, tip=(250.0, 100.0))
        moved = stroke_movement(series, 1500.0, (1000, 500), SimpleNamespace(samples=[sample]), left_handed=True)
        np.testing.assert_allclose(moved["image"][60, 0], (0.75 * 2, 0.25), atol=1e-6)
        np.testing.assert_allclose(moved["racket_tip"][60], (0.75 * 2, 0.2), atol=1e-6)


if __name__ == "__main__":
    unittest.main()
