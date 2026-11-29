"""Session history: local storage of analyses and comparison over time."""

from .comparison import compare_results, reference_warnings
from .store import SessionStore, StoredSession

__all__ = ["SessionStore", "StoredSession", "compare_results", "reference_warnings"]
