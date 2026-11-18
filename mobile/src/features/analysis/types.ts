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
};
