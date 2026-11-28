import type { StrokeType } from '../video/types';

// Results computed by the local analysis server (pose estimation + swing
// metrics). All body measurements are model estimates from a 2D video.

export type SwingResult = {
  number: number;
  impactMs: number;
  forwardSwingMs: number;
  followThroughMs: number;
  peakWristSpeedMpsEst: number;
  elbowAngleAtImpactDeg: number | null;
  minRightKneeAngleDeg: number | null;
  shoulderHipSeparationAtImpactDeg: number | null;
  maxShoulderHipSeparationDeg: number | null;
};

export type FeedbackBasis = 'within_session' | 'heuristic_threshold' | 'measurement_quality';

// One observation from the server's FeedbackGenerator, with the metric values
// it is based on in `evidence`.
export type FeedbackItem = {
  id: string;
  category: string;
  title: string;
  message: string;
  evidence: Record<string, unknown>;
  basis: FeedbackBasis;
};

export type AnalysisResult = {
  strokeType: StrokeType;
  video: {
    width: number;
    height: number;
    fps: number;
    frames: number;
    framesWithPose: number;
    durationMs: number;
  };
  swings: SwingResult[];
  processingMs: number;
  // Empty when the server sent no feedback (e.g. an older server version).
  feedback: FeedbackItem[];
  // Set when the server saved the result to its session history.
  sessionId: string | null;
  createdAt: string | null;
};
