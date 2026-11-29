"""Player's stroke curves + reference curves → DTW-based comparison."""

from __future__ import annotations

from typing import Any

from stroke_analysis.reference import compare_to_reference

from ..blackboard import Blackboard
from ..knowledge_source import KnowledgeSource


class ReferenceComparator(KnowledgeSource):
    """Runs only when a reference was put on the board; a normal analysis
    leaves `reference_curves` empty and this source never becomes ready."""

    name = "ReferenceComparator"
    requires = frozenset({"stroke_curves", "reference_curves"})
    produces = frozenset({"reference_comparison"})

    def contribute(self, board: Blackboard) -> dict[str, Any]:
        assert board.stroke_curves is not None and board.reference_curves is not None
        return {"reference_comparison": compare_to_reference(board.stroke_curves, board.reference_curves)}
