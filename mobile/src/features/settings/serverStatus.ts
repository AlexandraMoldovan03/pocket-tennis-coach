import { getApiUrl } from '../analysis/analysisClient';

export type ServerStatus =
  | { status: 'checking' }
  | { status: 'noAddress' }
  | { status: 'unreachable' }
  | { status: 'online'; poseModel: boolean; racketModel: boolean };

const TIMEOUT_MS = 5000;

// Reads the analysis server's existing /health endpoint.
export async function checkServerStatus(): Promise<ServerStatus> {
  const apiUrl = getApiUrl();
  if (!apiUrl) {
    return { status: 'noAddress' };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${apiUrl}/health`, { signal: controller.signal });
    if (!response.ok) {
      return { status: 'unreachable' };
    }
    const body = (await response.json()) as {
      ok?: boolean;
      model_available?: boolean;
      racket_model_available?: boolean;
    };
    return {
      status: 'online',
      poseModel: body.model_available === true,
      racketModel: body.racket_model_available === true,
    };
  } catch {
    return { status: 'unreachable' };
  } finally {
    clearTimeout(timeout);
  }
}
