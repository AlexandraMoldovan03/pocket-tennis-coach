import type { StrokeType } from '../video/types';

// Results computed by the local analysis server (pose estimation + swing
// metrics). All body measurements are model estimates from a 2D video.

// The sound of the hit near the fastest wrist movement, or that movement alone.
export type ContactSource = 'sound_and_motion' | 'motion';

// 'unclassified' covers serves, movements without a hit and arms that were hard to see.
export type StrokeKind = 'forehand' | 'backhand' | 'unclassified';

export type ValueRange = { low: number; high: number };

export type SwingResult = {
  number: number;
  impactMs: number;
  // Null when the stroke's start / end fell in frames without a visible pose.
  forwardSwingMs: number | null;
  followThroughMs: number | null;
  peakWristSpeedMpsEst: number;
  elbowAngleAtImpactDeg: number | null;
  minRightKneeAngleDeg: number | null;
  shoulderHipSeparationAtImpactDeg: number | null;
  maxShoulderHipSeparationDeg: number | null;
  // How the contact was found; null for results saved before this existed.
  contactSource: ContactSource | null;
  // Lowest and highest value within the time the contact may really have been.
  // Timing only: the error of the pose model is not included.
  elbowAngleRangeDeg: ValueRange | null;
  shoulderHipSeparationRangeDeg: ValueRange | null;
  // Null for results saved before strokes were classified.
  strokeKind: StrokeKind | null;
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
  // A suggested practice drill; null for strengths and recording notes.
  drill: Drill | null;
};

// A coaching drill from the server's catalogue. Not validated by the app;
// `check` names the measurement that should change if it helps.
export type Drill = {
  title: string;
  purpose: string;
  steps: string[];
  dose: string;
  cue: string;
  check: string;
};

export type CameraViewKind = 'front' | 'front_oblique' | 'side' | 'back_oblique' | 'back' | 'unknown';

// Where the camera stood relative to the player, estimated by the server from
// the torso orientation between strokes.
export type CameraView = {
  view: CameraViewKind;
  // 0 = facing the camera, 90 = side on, 180 = back to the camera.
  torsoYawDeg: number | null;
  nearSide: 'left' | 'right' | null;
  bodyHeightFraction: number | null;
  feetVisibleFraction: number | null;
};

export type KeyMomentKind = 'racket_back' | 'forward_start' | 'pre_contact' | 'contact' | 'finish';

// One key moment of a stroke. Contact is an estimate (see ContactSource).
export type KeyMoment = {
  moment: KeyMomentKind;
  label: string;
  frameIndex: number;
  // Relative to the estimated contact; negative before it.
  offsetMs: number;
  hasImage: boolean;
};

// The same five moments for every stroke, each with a still image on the server.
export type StrokeKeyFrames = {
  number: number;
  moments: KeyMoment[];
};

// Racket position around the estimated contact, from an object detector on the
// server. Fractions of body height in the image plane, so they depend on the
// camera angle. Null when too few frames had a detected racket.
export type StrokeRacket = {
  number: number;
  framesChecked: number;
  framesFound: number;
  // Positive: at its lowest point before contact, the tip was below the wrist.
  tipDropFraction: number | null;
  lowestTipOffsetMs: number | null;
  // Positive: the tip ended higher after contact than at its lowest point.
  riseFraction: number | null;
};

export type StrokeCheckStatus = 'confirmed' | 'wrist_hidden' | 'not_confirmed' | 'unknown';

// Whether a detected stroke looks like a real, well-timed forehand: a
// heuristic on the racket path and wrist visibility, not validated by a coach.
export type StrokeCheck = {
  number: number;
  status: StrokeCheckStatus;
  riseFraction: number | null;
  longestHiddenMs: number;
};

export type DominantHand = 'right' | 'left';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

// How clearly a stroke was recorded (0–100), from wrist visibility, racket
// detection and camera angle. A heuristic about the data, not about technique.
export type StrokeConfidence = {
  number: number;
  score: number;
  level: ConfidenceLevel;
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
  // Null for results saved before camera-view estimation existed.
  cameraView: CameraView | null;
  // Set when this saved session is marked as a reference.
  referenceLabel: string | null;
  // Empty for results saved before key-frame images existed.
  keyFrames: StrokeKeyFrames[];
  // Empty when the server has no racket model, or for older results.
  racket: StrokeRacket[];
  // Empty for results saved before stroke checks existed.
  strokeChecks: StrokeCheck[];
  // Empty (shown as N/A) when the result has no stroke checks or camera view.
  strokeConfidence: StrokeConfidence[];
  // The racket hand. For 'left', the arm and knee values describe the left side.
  dominantHand: DominantHand;
  // Only on a fresh analysis: history sessions have no video to draw it on.
  poseTrack: PoseTrack | null;
};

// The raw 2D skeleton MediaPipe found in each sampled frame. Coordinates are
// fractions of the decoded frame's width / height.
export type PoseTrack = {
  // MediaPipe landmark ids, in the order of each frame's points.
  landmarks: number[];
  tMs: number[];
  // One row per frame: x0, y0, x1, y1, …; null where the point was not visible.
  points: (number | null)[][];
};
