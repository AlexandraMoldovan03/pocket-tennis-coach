"""Base class for independent analysis components."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any, ClassVar

from .blackboard import Blackboard


class KnowledgeSource(ABC):
    """Reads `requires` from the blackboard and returns values for `produces`.

    Sources never call each other; the Controller decides when each one runs.
    """

    name: ClassVar[str]
    requires: ClassVar[frozenset[str]]
    produces: ClassVar[frozenset[str]]

    def can_contribute(self, board: Blackboard) -> bool:
        available = board.available()
        return self.requires <= available and not self.produces <= available

    @abstractmethod
    def contribute(self, board: Blackboard) -> dict[str, Any]:
        """Returns the new blackboard values; must not mutate the board."""
