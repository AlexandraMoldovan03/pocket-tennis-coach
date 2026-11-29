"""Dynamic Time Warping for multichannel curves (numpy only).

Two executions of the same stroke rarely last the same time: one player may
take longer over the backswing and accelerate later. DTW finds the frame-to-
frame matching that minimises the summed distance, so curves are compared
movement phase to movement phase instead of millisecond to millisecond.
A Sakoe–Chiba band keeps the matching from drifting implausibly far.
"""

from __future__ import annotations

import numpy as np

DEFAULT_BAND = 0.3  # fraction of the longer curve


def dtw(a: np.ndarray, b: np.ndarray, band: float = DEFAULT_BAND) -> tuple[float, list[tuple[int, int]]]:
    """Aligns `a` (n, d) with `b` (m, d); neither may contain NaN.

    Returns the total cost along the path (sum of Euclidean distances) and the
    path as (index in a, index in b) pairs from (0, 0) to (n - 1, m - 1).
    """
    n, m = len(a), len(b)
    if n == 0 or m == 0:
        raise ValueError("DTW needs two non-empty curves")
    if np.isnan(a).any() or np.isnan(b).any():
        raise ValueError("DTW inputs must not contain NaN")

    cost = np.linalg.norm(a[:, None, :] - b[None, :, :], axis=2)
    window = max(int(np.ceil(band * max(n, m))), abs(n - m))

    total = np.full((n + 1, m + 1), np.inf)
    total[0, 0] = 0.0
    for i in range(1, n + 1):
        low, high = max(1, i - window), min(m, i + window)
        for j in range(low, high + 1):
            total[i, j] = cost[i - 1, j - 1] + min(total[i - 1, j], total[i, j - 1], total[i - 1, j - 1])

    path = [(n - 1, m - 1)]
    i, j = n, m
    while (i, j) != (1, 1):
        steps = ((i - 1, j - 1), (i - 1, j), (i, j - 1))
        i, j = min(steps, key=lambda step: total[step])
        path.append((i - 1, j - 1))
    path.reverse()
    return float(total[n, m]), path
