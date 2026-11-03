import type { VideoMetadata } from './types';

export function formatDuration(durationMs: number | null): string | null {
  if (durationMs === null) {
    return null;
  }
  const totalSeconds = Math.round(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function formatResolution({ width, height }: VideoMetadata): string | null {
  if (width === null || height === null) {
    return null;
  }
  return `${width} × ${height}`;
}

export function formatFileSize(bytes: number | null): string | null {
  if (bytes === null) {
    return null;
  }
  const megabytes = bytes / (1024 * 1024);
  if (megabytes >= 1024) {
    return `${(megabytes / 1024).toFixed(2)} GB`;
  }
  return `${megabytes.toFixed(1)} MB`;
}
