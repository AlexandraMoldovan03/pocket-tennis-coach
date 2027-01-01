"""Labels saved by the coach's page → a table a model can learn from.

One row per stroke and coach. Each fault has its own column:
- 0 = the coach saw the area and did not mark the fault, 1 = a little, 2 = a lot;
- empty = not known: the area was not visible, or the fault does not belong to
  this stroke type. An empty cell must never be read as "no fault".
"""

from __future__ import annotations

import json
from collections import Counter, defaultdict
from itertools import combinations
from pathlib import Path
from typing import Any

from .coach_faults import FAULT_BY_ID, FAULTS, STROKE_TYPES
from .dataset import LABEL_MATCH_MS

VERDICTS = ("good", "needs_work", "not_a_stroke", "unclear")
LABEL_COLUMNS = ["coach", "player", "player_level", "verdict", "labelled_type", "backhand_hands", "main_fault",
                 "other_faults", "not_visible", "advice"]
FAULT_COLUMNS = [f"fault_{fault.id}" for fault in FAULTS]

# Rules of thumb for a first experiment, not statistical guarantees.
MIN_STROKES_EACH_WAY = 30
MIN_PLAYERS_EACH_WAY = 5


def read_labels(path: Path) -> list[dict[str, Any]]:
    """The labels of one file, each with its coach. Raises ValueError when wrong."""
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        raise ValueError(f"{path.name} is not a label file") from error
    if not isinstance(data, dict) or data.get("version") != 1 or not data.get("coach"):
        raise ValueError(f"{path.name} is not a label file, or has no coach")
    labels = []
    for item in data["labels"]:
        where = f"{path.name}, {item.get('source')} stroke {item.get('stroke_number')}"
        if item.get("verdict") not in VERDICTS:
            raise ValueError(f"{where}: unknown verdict {item.get('verdict')!r}")
        if not item.get("player"):
            raise ValueError(f"{where}: no player code")
        if item["verdict"] in ("good", "needs_work") and item.get("stroke_type") not in STROKE_TYPES:
            raise ValueError(f"{where}: unknown stroke type {item.get('stroke_type')!r}")
        unknown = [fault for fault in item.get("faults", {}) if fault not in FAULT_BY_ID]
        if unknown:
            raise ValueError(f"{where}: unknown faults {unknown}")
        labels.append({**item, "coach": data["coach"]})
    return labels


def _fault_values(label: dict[str, Any]) -> dict[str, int | None]:
    if label["verdict"] not in ("good", "needs_work"):
        return dict.fromkeys(FAULT_COLUMNS)
    unseen = set(label.get("unseen", []))
    values: dict[str, int | None] = {}
    for fault in FAULTS:
        known = label["stroke_type"] in fault.strokes and fault.group not in unseen
        values[f"fault_{fault.id}"] = label["faults"].get(fault.id, 0) if known else None
    return values


def labelled_rows(labels: list[dict[str, Any]], strokes: list[dict[str, str]]
                  ) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Joins labels to the exported strokes by video and contact time. Returns
    the rows and the labels whose stroke was not found."""
    by_video: dict[str, list[dict[str, str]]] = defaultdict(list)
    for stroke in strokes:
        by_video[stroke["video_id"]].append(stroke)
    rows, unmatched = [], []
    for label in labels:
        def distance(stroke: dict[str, str]) -> float:
            return abs(float(stroke["contact_ms"]) - float(label["contact_ms"]))

        stroke = min(by_video[label["video_id"]], key=distance, default=None)
        if stroke is None or distance(stroke) > LABEL_MATCH_MS:
            unmatched.append(label)
            continue
        verdict = label["verdict"]
        rows.append({
            **stroke,
            "coach_label": "" if verdict == "unclear" else verdict,
            "coach": label["coach"], "player": label["player"], "player_level": label.get("level", ""),
            "verdict": verdict, "labelled_type": label.get("stroke_type", ""),
            "backhand_hands": label.get("hands", ""), "main_fault": label.get("main", ""),
            "other_faults": "; ".join(label.get("custom", {})),
            "not_visible": "; ".join(label.get("unseen", [])), "advice": label.get("comment", ""),
            **_fault_values(label),
        })
    return rows, unmatched


def fault_counts(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """For every fault marked at least once: strokes and players with and without it."""
    counts = []
    for fault in FAULTS:
        column = f"fault_{fault.id}"
        marked = [row for row in rows if row[column]]
        clear = [row for row in rows if row[column] == 0]
        if not marked:
            continue
        # A stroke labelled by two coaches is still one stroke.
        sizes = {name: (len({(r["video_id"], r["contact_ms"]) for r in group}), len({r["player"] for r in group}))
                 for name, group in (("with", marked), ("without", clear))}
        counts.append({
            "fault": fault, "with": sizes["with"], "without": sizes["without"],
            "enough": all(n >= MIN_STROKES_EACH_WAY and players >= MIN_PLAYERS_EACH_WAY
                          for n, players in sizes.values()),
        })
    return sorted(counts, key=lambda item: -item["with"][0])


def other_faults(rows: list[dict[str, Any]]) -> Counter[str]:
    return Counter(text for row in rows for text in row["other_faults"].split("; ") if text)


def kappa(pairs: list[tuple[Any, Any]]) -> float | None:
    """Cohen's kappa: agreement beyond chance. None when it is not defined,
    which includes two coaches who always gave the same single answer."""
    if not pairs:
        return None
    observed = sum(a == b for a, b in pairs) / len(pairs)
    first, second = Counter(a for a, _ in pairs), Counter(b for _, b in pairs)
    expected = sum(first[value] * second[value] for value in first) / len(pairs) ** 2
    return None if expected == 1 else (observed - expected) / (1 - expected)


def agreement(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """For each pair of coaches: how alike they judged the strokes both labelled."""
    by_stroke: dict[tuple[str, str], dict[str, dict[str, Any]]] = defaultdict(dict)
    for row in rows:
        by_stroke[row["video_id"], row["contact_ms"]][row["coach"]] = row
    results = []
    for one, two in combinations(sorted({row["coach"] for row in rows}), 2):
        both = [(c[one], c[two]) for c in by_stroke.values() if one in c and two in c]
        verdicts = [(a["verdict"], b["verdict"]) for a, b in both]
        faults = [(bool(a[column]), bool(b[column])) for a, b in both for column in FAULT_COLUMNS
                  if a[column] is not None and b[column] is not None]
        results.append({"coaches": (one, two), "strokes": len(both),
                        "verdict_kappa": kappa(verdicts), "fault_kappa": kappa(faults)})
    return results
