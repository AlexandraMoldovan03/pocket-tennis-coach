import Constants from 'expo-constants';
import { NativeModules } from 'react-native';

import type { LocalVideo, StrokeType } from '../video/types';
import { isCameraViewKind } from './cameraViewPresentation';
import type {
  ConfidenceLevel,
  DominantHand,
  AnalysisResult,
  CameraView,
  Drill,
  FeedbackBasis,
  FeedbackItem,
  KeyMoment,
  KeyMomentKind,
  PoseTrack,
  StrokeKeyFrames,
  StrokeKind,
  StrokeCheck,
  StrokeCheckStatus,
  StrokeRacket,
  SwingResult,
  StrokeConfidence,
  ValueRange,
} from './types';

const API_PORT = 8000;

// Upload progress comes from the phone's network stack, when it reports any: in
// Expo Go the dev-tools network inspector intercepts requests and no upload events
// arrive. The server does not report its processing steps, so that stage has no percentage.
export type AnalyzeProgress =
  | { stage: 'uploading'; sentBytes: number; totalBytes: number | null }
  | { stage: 'processing' };

export type AnalyzeVideoResult =
  | { status: 'success'; result: AnalysisResult }
  | { status: 'canceled' }
  | { status: 'error'; message: string };

// The installed app (npm run ios:build) has no hostUri, but a debug build still
// loads its code from the Expo dev server. A release build loads it from a file,
// and needs EXPO_PUBLIC_API_URL.
function devServerHost(): string | null {
  const scriptUrl: unknown = NativeModules.SourceCode?.getConstants?.().scriptURL;
  return typeof scriptUrl === 'string' ? (/^https?:\/\/([^/:]+)/.exec(scriptUrl)?.[1] ?? null) : null;
}

// The analysis server runs on the same computer as the Expo dev server, so its
// address is derived from Expo's host. EXPO_PUBLIC_API_URL overrides it.
export function getApiUrl(): string | null {
  const override = process.env.EXPO_PUBLIC_API_URL;
  if (override) {
    return override.replace(/\/$/, '');
  }
  const host = Constants.expoConfig?.hostUri?.split(':')[0] ?? devServerHost();
  return host ? `http://${host}:${API_PORT}` : null;
}

type ApiSwing = {
  number: number;
  impact_ms: number;
  forward_swing_ms: number | null;
  follow_through_ms: number | null;
  peak_wrist_speed_mps_est: number;
  elbow_angle_at_impact_deg: number | null;
  min_right_knee_angle_deg: number | null;
  shoulder_hip_separation_at_impact_deg: number | null;
  max_shoulder_hip_separation_deg: number | null;
  contact_source?: unknown;
  elbow_angle_range_deg?: unknown;
  shoulder_hip_separation_range_deg?: unknown;
  stroke_kind?: unknown;
};

export type ApiResponse = {
  stroke_type: StrokeType;
  video: {
    width: number;
    height: number;
    fps: number;
    frames: number;
    frames_with_pose: number;
    duration_ms: number;
  };
  swings: ApiSwing[];
  processing_ms: number;
  feedback?: unknown;
  session_id?: string | null;
  created_at?: string | null;
  camera_view?: unknown;
  reference_label?: string | null;
  key_frames?: unknown;
  racket?: unknown;
  stroke_checks?: unknown;
  stroke_confidence?: unknown;
  dominant_hand?: unknown;
  pose_track?: unknown;
};

const FEEDBACK_BASES: readonly FeedbackBasis[] = ['within_session', 'heuristic_threshold', 'measurement_quality'];

// A drill missing any text field is dropped rather than shown half-empty.
function toDrill(raw: unknown): Drill | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const drill = raw as Record<string, unknown>;
  const texts = [drill.title, drill.purpose, drill.dose, drill.cue, drill.check];
  if (!texts.every((value) => typeof value === 'string') || !Array.isArray(drill.steps) ||
      !drill.steps.every((step) => typeof step === 'string') || drill.steps.length === 0) {
    return null;
  }
  return {
    title: drill.title as string,
    purpose: drill.purpose as string,
    steps: drill.steps as string[],
    dose: drill.dose as string,
    cue: drill.cue as string,
    check: drill.check as string,
  };
}

// Feedback is optional and newer than the rest of the contract, so malformed
// entries are dropped instead of failing the whole result.
function toFeedback(raw: unknown): FeedbackItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((entry): FeedbackItem[] => {
    if (!entry || typeof entry !== 'object') {
      return [];
    }
    const item = entry as Record<string, unknown>;
    const basis = FEEDBACK_BASES.find((value) => value === item.basis);
    if (typeof item.id !== 'string' || typeof item.title !== 'string' ||
        typeof item.message !== 'string' || !basis) {
      return [];
    }
    return [{
      id: item.id,
      category: typeof item.category === 'string' ? item.category : 'other',
      title: item.title,
      message: item.message,
      evidence: item.evidence && typeof item.evidence === 'object'
        ? (item.evidence as Record<string, unknown>)
        : {},
      basis,
      drill: toDrill(item.drill),
    }];
  });
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

// Optional like feedback: anything malformed is treated as "not estimated".
function toCameraView(raw: unknown): CameraView | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const item = raw as Record<string, unknown>;
  if (!isCameraViewKind(item.view)) {
    return null;
  }
  return {
    view: item.view,
    torsoYawDeg: numberOrNull(item.torso_yaw_deg),
    nearSide: item.near_side === 'left' || item.near_side === 'right' ? item.near_side : null,
    bodyHeightFraction: numberOrNull(item.body_height_fraction),
    feetVisibleFraction: numberOrNull(item.feet_visible_fraction),
  };
}

const KEY_MOMENTS: readonly KeyMomentKind[] = ['racket_back', 'forward_start', 'pre_contact', 'contact', 'finish'];

// Optional like feedback: malformed strokes or moments are dropped.
function toKeyFrames(raw: unknown): StrokeKeyFrames[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((entry): StrokeKeyFrames[] => {
    if (!entry || typeof entry !== 'object') {
      return [];
    }
    const stroke = entry as Record<string, unknown>;
    if (typeof stroke.number !== 'number' || !Array.isArray(stroke.moments)) {
      return [];
    }
    const moments = stroke.moments.flatMap((item): KeyMoment[] => {
      if (!item || typeof item !== 'object') {
        return [];
      }
      const moment = item as Record<string, unknown>;
      const kind = KEY_MOMENTS.find((value) => value === moment.moment);
      const offsetMs = numberOrNull(moment.offset_ms);
      if (!kind || offsetMs === null) {
        return [];
      }
      return [{
        moment: kind,
        label: typeof moment.label === 'string' ? moment.label : kind,
        frameIndex: numberOrNull(moment.frame_index) ?? 0,
        offsetMs,
        hasImage: moment.has_image === true,
      }];
    });
    return [{ number: stroke.number, moments }];
  });
}

// Optional like feedback: malformed entries are dropped.
function toRacket(raw: unknown): StrokeRacket[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((entry): StrokeRacket[] => {
    if (!entry || typeof entry !== 'object') {
      return [];
    }
    const item = entry as Record<string, unknown>;
    if (typeof item.number !== 'number') {
      return [];
    }
    return [{
      number: item.number,
      framesChecked: numberOrNull(item.frames_checked) ?? 0,
      framesFound: numberOrNull(item.frames_found) ?? 0,
      tipDropFraction: numberOrNull(item.tip_drop_bh),
      lowestTipOffsetMs: numberOrNull(item.lowest_tip_offset_ms),
      riseFraction: numberOrNull(item.rise_bh),
    }];
  });
}

const CHECK_STATUSES: readonly StrokeCheckStatus[] = ['confirmed', 'wrist_hidden', 'not_confirmed', 'unknown'];

// Optional like feedback: malformed entries are dropped.
function toStrokeChecks(raw: unknown): StrokeCheck[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((entry): StrokeCheck[] => {
    if (!entry || typeof entry !== 'object') {
      return [];
    }
    const item = entry as Record<string, unknown>;
    const status = CHECK_STATUSES.find((value) => value === item.status);
    if (typeof item.number !== 'number' || !status) {
      return [];
    }
    return [{
      number: item.number,
      status,
      riseFraction: numberOrNull(item.rise_bh),
      longestHiddenMs: numberOrNull(item.longest_hidden_ms) ?? 0,
    }];
  });
}

const CONFIDENCE_LEVELS: readonly ConfidenceLevel[] = ['high', 'medium', 'low'];

// Optional: a missing or malformed score is shown as N/A, never as low.
function toStrokeConfidence(raw: unknown): StrokeConfidence[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((entry): StrokeConfidence[] => {
    if (!entry || typeof entry !== 'object') {
      return [];
    }
    const item = entry as Record<string, unknown>;
    const level = CONFIDENCE_LEVELS.find((value) => value === item.level);
    const score = numberOrNull(item.score);
    if (typeof item.number !== 'number' || score === null || !level) {
      return [];
    }
    return [{ number: item.number, score, level }];
  });
}

function isCoordinate(value: unknown): value is number | null {
  return value === null || typeof value === 'number';
}

// Optional: a malformed track means no overlay, not a failed result.
function toPoseTrack(raw: unknown): PoseTrack | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const track = raw as Record<string, unknown>;
  const { landmarks, t_ms: tMs, points } = track;
  if (!Array.isArray(landmarks) || !Array.isArray(tMs) || !Array.isArray(points)) {
    return null;
  }
  const width = landmarks.length * 2;
  const valid =
    landmarks.every((id) => typeof id === 'number') &&
    tMs.every((t) => typeof t === 'number') &&
    points.length === tMs.length &&
    points.every((row) => Array.isArray(row) && row.length === width && row.every(isCoordinate));
  if (!valid || tMs.length === 0) {
    return null;
  }
  return { landmarks: landmarks as number[], tMs: tMs as number[], points: points as (number | null)[][] };
}

// Optional: older results have no range, and only the value is shown.
function toRange(raw: unknown): ValueRange | null {
  if (!Array.isArray(raw) || raw.length !== 2) {
    return null;
  }
  const low = numberOrNull(raw[0]);
  const high = numberOrNull(raw[1]);
  return low === null || high === null ? null : { low, high };
}

const STROKE_KINDS: readonly StrokeKind[] = ['forehand', 'backhand', 'unclassified'];

function toSwing(swing: ApiSwing): SwingResult {
  return {
    number: swing.number,
    impactMs: swing.impact_ms,
    forwardSwingMs: swing.forward_swing_ms,
    followThroughMs: swing.follow_through_ms,
    peakWristSpeedMpsEst: swing.peak_wrist_speed_mps_est,
    elbowAngleAtImpactDeg: swing.elbow_angle_at_impact_deg,
    minRightKneeAngleDeg: swing.min_right_knee_angle_deg,
    shoulderHipSeparationAtImpactDeg: swing.shoulder_hip_separation_at_impact_deg,
    maxShoulderHipSeparationDeg: swing.max_shoulder_hip_separation_deg,
    contactSource:
      swing.contact_source === 'sound_and_motion' || swing.contact_source === 'motion' ? swing.contact_source : null,
    elbowAngleRangeDeg: toRange(swing.elbow_angle_range_deg),
    shoulderHipSeparationRangeDeg: toRange(swing.shoulder_hip_separation_range_deg),
    strokeKind: STROKE_KINDS.find((kind) => kind === swing.stroke_kind) ?? null,
  };
}

export function toResult(response: ApiResponse): AnalysisResult {
  return {
    strokeType: response.stroke_type,
    video: {
      width: response.video.width,
      height: response.video.height,
      fps: response.video.fps,
      frames: response.video.frames,
      framesWithPose: response.video.frames_with_pose,
      durationMs: response.video.duration_ms,
    },
    swings: response.swings.map(toSwing),
    processingMs: response.processing_ms,
    feedback: toFeedback(response.feedback),
    sessionId: typeof response.session_id === 'string' ? response.session_id : null,
    createdAt: typeof response.created_at === 'string' ? response.created_at : null,
    cameraView: toCameraView(response.camera_view),
    referenceLabel: typeof response.reference_label === 'string' ? response.reference_label : null,
    keyFrames: toKeyFrames(response.key_frames),
    racket: toRacket(response.racket),
    strokeChecks: toStrokeChecks(response.stroke_checks),
    strokeConfidence: toStrokeConfidence(response.stroke_confidence),
    dominantHand: response.dominant_hand === 'left' ? 'left' : 'right',
    poseTrack: toPoseTrack(response.pose_track),
  };
}

function fileNameFor(video: LocalVideo): string {
  if (video.metadata.fileName) {
    return video.metadata.fileName;
  }
  const extension = video.uri.split('.').pop()?.toLowerCase();
  return `video.${extension === 'mp4' ? 'mp4' : 'mov'}`;
}

// Uploads the video to the analysis server on the local network. The file is
// processed in a temporary folder on that computer and deleted afterwards.
export async function analyzeVideo(
  video: LocalVideo,
  strokeType: StrokeType,
  dominantHand: DominantHand,
  signal: AbortSignal,
  onProgress?: (progress: AnalyzeProgress) => void,
): Promise<AnalyzeVideoResult> {
  const apiUrl = getApiUrl();
  if (!apiUrl) {
    return { status: 'error', message: 'The analysis server address is unknown.' };
  }

  const body = new FormData();
  // React Native's FormData accepts a { uri, name, type } file descriptor.
  body.append('video', {
    uri: video.uri,
    name: fileNameFor(video),
    type: video.metadata.mimeType ?? 'video/quicktime',
  } as unknown as Blob);
  body.append('stroke_type', strokeType);
  body.append('dominant_hand', dominantHand);

  // XMLHttpRequest instead of fetch: in Expo SDK 58 the global fetch is
  // expo/fetch, which does not support { uri } FormData parts. React Native's
  // XHR streams the file from native code without loading it into JS memory.
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    const handleAbort = () => request.abort();

    function finish(result: AnalyzeVideoResult) {
      signal.removeEventListener('abort', handleAbort);
      resolve(result);
    }

    request.onload = () => {
      let payload: unknown = null;
      try {
        payload = JSON.parse(request.responseText);
      } catch {
        // Handled below: a non-JSON body is reported as a generic failure.
      }
      if (request.status >= 200 && request.status < 300 && payload) {
        finish({ status: 'success', result: toResult(payload as ApiResponse) });
        return;
      }
      const detail =
        payload && typeof payload === 'object' && 'detail' in payload && typeof payload.detail === 'string'
          ? payload.detail
          : `The analysis failed (HTTP ${request.status}).`;
      finish({ status: 'error', message: detail });
    };
    request.onerror = () => {
      finish({
        status: 'error',
        message: `Could not reach the analysis server at ${apiUrl}. Make sure it is running and on the same Wi-Fi.`,
      });
    };
    request.onabort = () => finish({ status: 'canceled' });
    if (onProgress) {
      request.upload.onprogress = (event) => {
        const total = event.lengthComputable && event.total > 0 ? event.total : null;
        if (total !== null && event.loaded >= total) {
          // Everything is sent; the server is now analysing.
          onProgress({ stage: 'processing' });
        } else {
          onProgress({ stage: 'uploading', sentBytes: event.loaded, totalBytes: total });
        }
      };
      request.upload.onload = () => onProgress({ stage: 'processing' });
    }

    signal.addEventListener('abort', handleAbort);
    request.open('POST', `${apiUrl}/analyses`);
    request.send(body);
  });
}
