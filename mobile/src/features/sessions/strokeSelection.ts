import type { AnalysisResult, KeyMoment, StrokeKeyFrames } from '../analysis/types';
import { formatSessionDate } from './formatSession';
import type { StrokeSelection } from './types';

export const MAX_SELECTED_STROKES = 3;
// Letters and colours that identify the selected strokes on every screen.
export const SELECTION_LETTERS = ['A', 'B', 'C'] as const;

export function sameStroke(a: StrokeSelection, sessionId: string, strokeNumber: number): boolean {
  return a.sessionId === sessionId && a.keyFrames.number === strokeNumber;
}

export function toSelection(session: AnalysisResult, keyFrames: StrokeKeyFrames): StrokeSelection | null {
  if (!session.sessionId) {
    return null;
  }
  return {
    sessionId: session.sessionId,
    sessionLabel: session.referenceLabel ?? (session.createdAt ? formatSessionDate(session.createdAt) : 'Session'),
    isReference: session.referenceLabel !== null,
    swing: session.swings.find((swing) => swing.number === keyFrames.number) ?? null,
    racket: session.racket.find((item) => item.number === keyFrames.number) ?? null,
    check: session.strokeChecks.find((item) => item.number === keyFrames.number) ?? null,
    keyFrames,
  };
}

// Adds or removes a stroke; when the list is full a new stroke is not added.
export function toggleStroke(current: StrokeSelection[], stroke: StrokeSelection): StrokeSelection[] {
  const exists = current.some((item) => sameStroke(item, stroke.sessionId, stroke.keyFrames.number));
  if (exists) {
    return current.filter((item) => !sameStroke(item, stroke.sessionId, stroke.keyFrames.number));
  }
  return current.length >= MAX_SELECTED_STROKES ? current : [...current, stroke];
}

// The image used to recognise a stroke in the picker.
export function thumbnailMoment(keyFrames: StrokeKeyFrames): KeyMoment | null {
  return (
    keyFrames.moments.find((m) => m.moment === 'contact' && m.hasImage) ??
    keyFrames.moments.find((m) => m.hasImage) ??
    null
  );
}

// "−100 ms", "Contact", "+233 ms".
export function formatOffset(offsetMs: number): string {
  const rounded = Math.round(offsetMs);
  if (rounded === 0) {
    return 'at contact';
  }
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)} ms`;
}
