import type { CameraViewKind } from '../analysis/types';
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
