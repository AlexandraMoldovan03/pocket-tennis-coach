"""Reads the coaches' label files: what was marked, and is it enough to learn from?

Run from ml/:
  .venv/bin/python scripts/coach_report.py ~/Downloads/coach_labels_*.json

Writes output/coach/dataset.csv: measurements, labels and one column per fault.
"""

from __future__ import annotations

import argparse
import csv
import sys
from collections import Counter
from pathlib import Path
from typing import Any

ML_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ML_DIR))

from stroke_analysis.coach_labels import (
    FAULT_COLUMNS,
    LABEL_COLUMNS,
    MIN_PLAYERS_EACH_WAY,
    MIN_STROKES_EACH_WAY,
    agreement,
    fault_counts,
    labelled_rows,
    other_faults,
    read_labels,
)
from stroke_analysis.dataset import FIELDNAMES, read_rows


def report(rows: list[dict[str, Any]]) -> str:
    strokes = {(row["video_id"], row["contact_ms"]) for row in rows}
    verdicts = Counter(row["verdict"] for row in rows)
    lines = [f"{len(strokes)} strokes, {len({r['player'] for r in rows})} players, "
             f"{len({r['coach'] for r in rows})} coaches",
             "Verdicts: " + ", ".join(f"{name} {n}" for name, n in verdicts.most_common())]
    types = Counter(row["labelled_type"] for row in rows if row["labelled_type"])
    lines.append("Types: " + (", ".join(f"{name} {n}" for name, n in types.most_common()) or "none"))
    lines += ["", f"{'Fault':<28}{'with':>12}{'without':>12}   needs     enough to try a model?",
              f"{'':<28}{'str./players':>12}{'str./players':>12}"]
    for item in fault_counts(rows):
        marked, clear = ("/".join(map(str, item[key])) for key in ("with", "without"))
        lines.append(f"{item['fault'].id:<28}{marked:>12}{clear:>12}   {item['fault'].sees:<10}"
                     f"{'yes' if item['enough'] else 'not yet'}")
    lines.append(f"Enough = at least {MIN_STROKES_EACH_WAY} strokes from {MIN_PLAYERS_EACH_WAY} players both with and "
                 "without the fault. A rule of thumb for a first try, not a guarantee.")
    lines.append("Faults that need racket, ball or hand cannot be learned from the body movement alone.")
    if others := other_faults(rows):
        lines += ["", "Written by the coach, not in the list: "
                  + ", ".join(f"{text} ({n})" for text, n in others.most_common())]
    for pair in agreement(rows):
        def shown(value: float | None) -> str:
            return "not defined" if value is None else f"{value:.2f}"

        lines += ["", f"Agreement {' / '.join(pair['coaches'])} on {pair['strokes']} shared strokes (Cohen's kappa, "
                  f"1 = always, 0 = by chance): verdict {shown(pair['verdict_kappa'])}, "
                  f"faults {shown(pair['fault_kappa'])}"]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Join coach labels with the strokes and report readiness.")
    parser.add_argument("labels", type=Path, nargs="+", help="JSON files saved by the coach's page")
    parser.add_argument("--coach-folder", type=Path, default=ML_DIR / "output" / "coach")
    args = parser.parse_args(argv)
    strokes = [row for table in sorted(args.coach_folder.glob("videos/file-*/strokes.csv")) for row in read_rows(table)]
    if not strokes:
        parser.error(f"no prepared strokes in {args.coach_folder}: run prepare_coaching.py first")
    latest: dict[tuple[Any, ...], dict[str, Any]] = {}
    try:
        # Oldest file first, so a newer download of the same coach replaces it.
        for path in sorted(args.labels, key=lambda p: p.stat().st_mtime):
            for label in read_labels(path):
                latest[label["coach"], label["video_id"], label["contact_ms"]] = label
    except (OSError, ValueError) as error:
        parser.error(str(error))
    rows, unmatched = labelled_rows(list(latest.values()), strokes)
    if unmatched:
        print(f"{len(unmatched)} labels have no stroke here and were left out.", file=sys.stderr)
    if not rows:
        print("No labels to use.", file=sys.stderr)
        return 1
    output = args.coach_folder / "dataset.csv"
    with output.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, [*FIELDNAMES, *LABEL_COLUMNS, *FAULT_COLUMNS])
        writer.writeheader()
        writer.writerows(rows)
    print(report(rows))
    print(f"\nWritten: {output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
