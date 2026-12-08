import { getApiUrl, toResult, type ApiResponse } from '../analysis/analysisClient';
import { isCameraViewKind } from '../analysis/cameraViewPresentation';
import type { AnalysisResult } from '../analysis/types';
import type { StrokeType } from '../video/types';
import type {
  MetricStats,
  ReferenceComparison,
  SessionComparison,
  SessionSummary,
} from './types';

export type RequestResult<T> = { status: 'success'; data: T } | { status: 'error'; message: string };

const TIMEOUT_MS = 10000;

type ApiSessionSummary = {
  id: string;
  created_at: string;
  stroke_type: StrokeType;
  swing_count: number;
  duration_ms: number;
  median_peak_wrist_speed_mps: number | null;
  camera_view?: string | null;
  reference_label?: string | null;
  has_curves?: boolean;
  has_frames?: boolean;
};

type ApiComparison = {
  baseline: ApiSessionSummary;
  current: ApiSessionSummary;
  metrics: {
    metric: string;
    label: string;
    unit: string;
    baseline: MetricStats;
    current: MetricStats;
    median_change: number | null;
    std_change: number | null;
  }[];
  feedback_only_in_baseline: { id: string; title: string }[];
  feedback_only_in_current: { id: string; title: string }[];
  warnings: { id: string; message: string }[];
};

function toSummary(raw: ApiSessionSummary): SessionSummary {
  return {
    id: raw.id,
    createdAt: raw.created_at,
    strokeType: raw.stroke_type,
    swingCount: raw.swing_count,
    durationMs: raw.duration_ms,
    medianPeakWristSpeedMps: raw.median_peak_wrist_speed_mps,
    cameraView: isCameraViewKind(raw.camera_view) ? raw.camera_view : null,
    referenceLabel: typeof raw.reference_label === 'string' ? raw.reference_label : null,
    hasCurves: raw.has_curves === true,
    hasFrames: raw.has_frames === true,
  };
}

type ApiReferenceComparison = {
  session: ApiSessionSummary;
  reference: ApiSessionSummary;
  reference_stroke: number;
  closest_stroke: number;
  deviation_deg_median: number | null;
  strokes: { number: number; deviation_deg: number; forward_swing_ms: number; follow_through_ms: number }[];
  channels: {
    channel: string;
    label: string;
    unit: string;
    moment: string;
    user_value: number | null;
    reference_value: number | null;
    difference: number | null;
    mean_abs_difference: number | null;
  }[];
  differences: { channel: string; difference: number; message: string }[];
  timing: {
    user_forward_swing_ms: number | null;
    reference_forward_swing_ms: number;
    user_follow_through_ms: number | null;
    reference_follow_through_ms: number;
  };
  aligned_curve: {
    user_stroke: number;
    t_ms: number[];
    impact_index: number;
    channels: Record<string, { reference: number[]; user: number[] }>;
  };
  warnings: { id: string; message: string }[];
};

function toReferenceComparison(raw: ApiReferenceComparison): ReferenceComparison {
  return {
    session: toSummary(raw.session),
    reference: toSummary(raw.reference),
    referenceStroke: raw.reference_stroke,
    closestStroke: raw.closest_stroke,
    deviationDegMedian: raw.deviation_deg_median,
    strokes: raw.strokes.map((stroke) => ({
      number: stroke.number,
      deviationDeg: stroke.deviation_deg,
      forwardSwingMs: stroke.forward_swing_ms,
      followThroughMs: stroke.follow_through_ms,
    })),
    channels: raw.channels.map((channel) => ({
      channel: channel.channel,
      label: channel.label,
      unit: channel.unit,
      moment: channel.moment,
      userValue: channel.user_value,
      referenceValue: channel.reference_value,
      difference: channel.difference,
      meanAbsDifference: channel.mean_abs_difference,
    })),
    differences: raw.differences,
    timing: {
      userForwardSwingMs: raw.timing.user_forward_swing_ms,
      referenceForwardSwingMs: raw.timing.reference_forward_swing_ms,
      userFollowThroughMs: raw.timing.user_follow_through_ms,
      referenceFollowThroughMs: raw.timing.reference_follow_through_ms,
    },
    alignedCurve: {
      userStroke: raw.aligned_curve.user_stroke,
      tMs: raw.aligned_curve.t_ms,
      impactIndex: raw.aligned_curve.impact_index,
      channels: raw.aligned_curve.channels,
    },
    warnings: raw.warnings,
  };
}

function toComparison(raw: ApiComparison): SessionComparison {
  return {
    baseline: toSummary(raw.baseline),
    current: toSummary(raw.current),
    metrics: raw.metrics.map((metric) => ({
      metric: metric.metric,
      label: metric.label,
      unit: metric.unit,
      baseline: metric.baseline,
      current: metric.current,
      medianChange: metric.median_change,
      stdChange: metric.std_change,
    })),
    feedbackOnlyInBaseline: raw.feedback_only_in_baseline,
    feedbackOnlyInCurrent: raw.feedback_only_in_current,
    warnings: raw.warnings,
  };
}

// Plain JSON requests work with Expo's fetch; only file uploads need XHR.
async function request<T>(path: string, init: RequestInit, parse: (body: unknown) => T): Promise<RequestResult<T>> {
  const apiUrl = getApiUrl();
  if (!apiUrl) {
    return { status: 'error', message: 'The analysis server address is unknown.' };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${apiUrl}${path}`, { ...init, signal: controller.signal });
    const body: unknown = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) {
      const detail =
        body && typeof body === 'object' && 'detail' in body && typeof body.detail === 'string'
          ? body.detail
          : `The request failed (HTTP ${response.status}).`;
      return { status: 'error', message: detail };
    }
    return { status: 'success', data: parse(body) };
  } catch {
    return {
      status: 'error',
      message: `Could not reach the analysis server at ${apiUrl}. Make sure it is running and on the same Wi-Fi.`,
    };
  } finally {
    clearTimeout(timeout);
  }
}

// Image of one key moment; null when the server address is unknown.
export function keyFrameUrl(sessionId: string, strokeNumber: number, moment: string): string | null {
  const apiUrl = getApiUrl();
  if (!apiUrl) {
    return null;
  }
  return `${apiUrl}/sessions/${encodeURIComponent(sessionId)}/frames/${strokeNumber}/${encodeURIComponent(moment)}`;
}

export function listSessions(): Promise<RequestResult<SessionSummary[]>> {
  return request('/sessions', {}, (body) => (body as ApiSessionSummary[]).map(toSummary));
}

export function getSession(id: string): Promise<RequestResult<AnalysisResult>> {
  return request(`/sessions/${encodeURIComponent(id)}`, {}, (body) => toResult(body as ApiResponse));
}

export function compareSessions(a: string, b: string): Promise<RequestResult<SessionComparison>> {
  const query = `a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`;
  return request(`/comparisons?${query}`, {}, (body) => toComparison(body as ApiComparison));
}

export function markReference(id: string, label: string): Promise<RequestResult<SessionSummary>> {
  return request(
    `/sessions/${encodeURIComponent(id)}/reference`,
    { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ label }) },
    (body) => toSummary(body as ApiSessionSummary),
  );
}

export function unmarkReference(id: string): Promise<RequestResult<SessionSummary>> {
  return request(`/sessions/${encodeURIComponent(id)}/reference`, { method: 'DELETE' }, (body) =>
    toSummary(body as ApiSessionSummary),
  );
}

export function compareWithReference(
  sessionId: string,
  referenceId: string,
): Promise<RequestResult<ReferenceComparison>> {
  const query = `session=${encodeURIComponent(sessionId)}&reference=${encodeURIComponent(referenceId)}`;
  return request(`/reference-comparisons?${query}`, {}, (body) =>
    toReferenceComparison(body as ApiReferenceComparison),
  );
}
