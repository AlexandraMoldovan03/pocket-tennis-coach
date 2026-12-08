import type { CameraViewKind, StrokeCheck, StrokeKeyFrames, StrokeRacket, SwingResult } from '../analysis/types';
import type { StrokeType } from '../video/types';

// Saved analyses on the local analysis server, and comparisons between them.

export type SessionSummary = {
  id: string;
  createdAt: string;
  strokeType: StrokeType;
  swingCount: number;
  durationMs: number;
  medianPeakWristSpeedMps: number | null;
  cameraView: CameraViewKind | null;
  referenceLabel: string | null;
  // False for sessions analysed before stroke curves were stored.
  hasCurves: boolean;
  // False for sessions analysed before key-frame images were stored.
  hasFrames: boolean;
};

// One stroke chosen for the side-by-side key-moment comparison. It carries
// everything the comparison screen shows, so that screen needs no requests.
export type StrokeSelection = {
  sessionId: string;
  // A reference name, or the session date.
  sessionLabel: string;
  isReference: boolean;
  swing: SwingResult | null;
  racket: StrokeRacket | null;
  check: StrokeCheck | null;
  keyFrames: StrokeKeyFrames;
};

export type MetricStats = {
  strokes: number;
  median: number | null;
  std: number | null;
};

export type MetricComparison = {
  metric: string;
  label: string;
  unit: string;
  baseline: MetricStats;
  current: MetricStats;
  medianChange: number | null;
  stdChange: number | null;
};

export type FeedbackReference = { id: string; title: string };

export type SessionComparison = {
  // The older session is always the baseline.
  baseline: SessionSummary;
  current: SessionSummary;
  metrics: MetricComparison[];
  feedbackOnlyInBaseline: FeedbackReference[];
  feedbackOnlyInCurrent: FeedbackReference[];
  warnings: { id: string; message: string }[];
};

export type ReferenceChannel = {
  channel: string;
  label: string;
  unit: string;
  moment: string;
  userValue: number | null;
  referenceValue: number | null;
  difference: number | null;
  meanAbsDifference: number | null;
};

export type ReferenceStroke = {
  number: number;
  deviationDeg: number;
  forwardSwingMs: number;
  followThroughMs: number;
};

export type AlignedCurve = {
  userStroke: number;
  tMs: number[];
  impactIndex: number;
  channels: Record<string, { reference: number[]; user: number[] }>;
};

// The player's strokes aligned with a reference template by DTW (server side).
export type ReferenceComparison = {
  session: SessionSummary;
  reference: SessionSummary;
  referenceStroke: number;
  closestStroke: number;
  deviationDegMedian: number | null;
  strokes: ReferenceStroke[];
  channels: ReferenceChannel[];
  differences: { channel: string; difference: number; message: string }[];
  timing: {
    userForwardSwingMs: number | null;
    referenceForwardSwingMs: number;
    userFollowThroughMs: number | null;
    referenceFollowThroughMs: number;
  };
  alignedCurve: AlignedCurve;
  warnings: { id: string; message: string }[];
};
