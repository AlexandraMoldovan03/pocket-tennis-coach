"""Chooses which knowledge source runs next, based on available data."""

from __future__ import annotations

import logging
import time
from collections.abc import Sequence

from .blackboard import Blackboard
from .knowledge_source import KnowledgeSource

logger = logging.getLogger(__name__)


class ControllerError(Exception):
    """A source failed or the goal could not be reached."""

    def __init__(self, message: str, board: Blackboard) -> None:
        super().__init__(message)
        self.board = board  # partial results stay inspectable


class Controller:
    def __init__(self, sources: Sequence[KnowledgeSource], goal: frozenset[str]) -> None:
        names = [source.name for source in sources]
        if len(set(names)) != len(names):
            raise ValueError("Knowledge source names must be unique")
        self._sources = list(sources)
        self._goal = goal

    def run(self, board: Blackboard) -> Blackboard:
        """Runs ready sources (in list order on ties) until none can contribute.

        Each source runs at most once, so the loop always terminates.
        """
        finished: set[str] = set()
        while True:
            ready = [
                source for source in self._sources
                if source.name not in finished and source.can_contribute(board)
            ]
            if not ready:
                break
            source = ready[0]
            started = time.perf_counter()
            try:
                updates = source.contribute(board)
            except Exception as error:
                raise ControllerError(f"{source.name} failed: {error}", board) from error
            missing = source.produces - set(updates)
            if missing:
                raise ControllerError(f"{source.name} did not produce {sorted(missing)}", board)
            board.write(source.name, updates, (time.perf_counter() - started) * 1000)
            finished.add(source.name)
            logger.debug("%s wrote %s", source.name, sorted(updates))

        missing_goal = self._goal - board.available()
        if missing_goal:
            raise ControllerError(f"Analysis incomplete, missing {sorted(missing_goal)}", board)
        return board
