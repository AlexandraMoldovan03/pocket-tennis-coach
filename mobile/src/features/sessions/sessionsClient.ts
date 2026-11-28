import { getApiUrl, toResult, type ApiResponse } from '../analysis/analysisClient';
import { isCameraViewKind } from '../analysis/cameraViewPresentation';
import type { AnalysisResult } from '../analysis/types';
import type { StrokeType } from '../video/types';
import type { MetricStats, SessionComparison, SessionSummary } from './types';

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
