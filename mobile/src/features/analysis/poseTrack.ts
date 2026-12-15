import type { PoseTrack, SwingResult } from './types';

// Bones drawn between MediaPipe landmark ids. A bone is skipped when either
// end is missing in the current frame.
export const SKELETON_BONES: readonly [number, number][] = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
];

export const WRIST_IDS: readonly number[] = [15, 16];
export const NOSE_ID = 0;

// Points further apart in time than this are not blended, and the skeleton is
// hidden this far beyond the first / last frame.
const MAX_BLEND_GAP_MS = 100;

export type PosePoint = { x: number; y: number };
// Landmark id → point (fractions of the frame) for the visible landmarks.
export type PoseFrame = Map<number, PosePoint>;

// Index of the last frame at or before `tMs`, or -1.
function frameBefore(times: number[], tMs: number): number {
  let low = 0;
  let high = times.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (times[middle] <= tMs) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return found;
}

// How far outside the frame a landmark may lie and still be drawn. MediaPipe
// extrapolates joints it cannot see past the image edge; those guesses are
// left out instead of being drawn off the body.
const FRAME_MARGIN = 0.02;

function pointAt(row: (number | null)[], slot: number): PosePoint | null {
  const x = row[slot * 2];
  const y = row[slot * 2 + 1];
  if (x === null || y === null || x === undefined || y === undefined) {
    return null;
  }
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  const outside = x < -FRAME_MARGIN || x > 1 + FRAME_MARGIN || y < -FRAME_MARGIN || y > 1 + FRAME_MARGIN;
  return outside ? null : { x, y };
}

// The skeleton at `tMs`, blended linearly between the two nearest sampled frames
// so it moves smoothly in slow motion.
export function poseAt(track: PoseTrack, tMs: number): PoseFrame | null {
  const { tMs: times, points, landmarks } = track;
  if (times.length === 0 || points.length !== times.length) {
    return null;
  }
  const before = frameBefore(times, tMs);
  const after = Math.min(before + 1, times.length - 1);
  if (before < 0) {
    return times[0] - tMs <= MAX_BLEND_GAP_MS ? frameFromRow(landmarks, points[0]) : null;
  }
  if (before === after) {
    return tMs - times[before] <= MAX_BLEND_GAP_MS ? frameFromRow(landmarks, points[before]) : null;
  }

  const gap = times[after] - times[before];
  const weight = gap > 0 ? (tMs - times[before]) / gap : 0;
  const nearest = weight < 0.5 ? before : after;
  const frame: PoseFrame = new Map();
  landmarks.forEach((id, slot) => {
    const a = pointAt(points[before], slot);
    const b = pointAt(points[after], slot);
    if (a && b && gap <= MAX_BLEND_GAP_MS) {
      frame.set(id, { x: a.x + (b.x - a.x) * weight, y: a.y + (b.y - a.y) * weight });
    } else {
      const point = pointAt(points[nearest], slot);
      if (point) {
        frame.set(id, point);
      }
    }
  });
  return frame;
}

function frameFromRow(landmarks: number[], row: (number | null)[]): PoseFrame {
  const frame: PoseFrame = new Map();
  landmarks.forEach((id, slot) => {
    const point = pointAt(row, slot);
    if (point) {
      frame.set(id, point);
    }
  });
  return frame;
}

// The window around contact in which a stroke counts as the one on screen.
export const STROKE_LEAD_MS = 1000;
export const STROKE_TAIL_MS = 600;
// How close to the estimated contact the "Contact" label shows.
export const CONTACT_LABEL_MS = 60;

// The stroke whose window contains `tMs` (the one with the closer contact when
// windows overlap), or null.
export function activeSwing(swings: SwingResult[], tMs: number): SwingResult | null {
  let best: SwingResult | null = null;
  for (const swing of swings) {
    const offset = tMs - swing.impactMs;
    if (offset < -STROKE_LEAD_MS || offset > STROKE_TAIL_MS) {
      continue;
    }
    if (!best || Math.abs(offset) < Math.abs(tMs - best.impactMs)) {
      best = swing;
    }
  }
  return best;
}

// Where "jump to stroke" lands: STROKE_LEAD_MS before contact, but never before
// the midpoint with the previous stroke, so the chosen stroke is the one shown.
export function jumpTargetMs(swings: SwingResult[], number: number): number {
  const swing = swings.find((item) => item.number === number);
  if (!swing) {
    return 0;
  }
  const previous = swings
    .filter((item) => item.impactMs < swing.impactMs)
    .reduce<number | null>((latest, item) => (latest === null ? item.impactMs : Math.max(latest, item.impactMs)), null);
  const lead = previous === null ? STROKE_LEAD_MS : Math.min(STROKE_LEAD_MS, (swing.impactMs - previous) / 2 - 1);
  return Math.max(swing.impactMs - lead, 0);
}

// The stroke to go to from `current` (or, with no stroke selected, from the
// time `tMs`) in the given direction, in order of contact time; null at the ends.
export function neighbourStroke(
  swings: SwingResult[],
  current: number | null,
  tMs: number,
  direction: -1 | 1,
): SwingResult | null {
  const ordered = [...swings].sort((a, b) => a.impactMs - b.impactMs);
  const index = current === null ? -1 : ordered.findIndex((swing) => swing.number === current);
  if (index >= 0) {
    return ordered[index + direction] ?? null;
  }
  if (direction === 1) {
    return ordered.find((swing) => swing.impactMs > tMs) ?? null;
  }
  return [...ordered].reverse().find((swing) => swing.impactMs < tMs) ?? null;
}
