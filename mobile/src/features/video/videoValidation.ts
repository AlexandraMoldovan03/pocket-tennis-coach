import type { LocalVideo } from './types';

// The analysis server's own rules, copied here so a problem is shown before a
// long upload rather than after it. Keep in step with:
//   ml/api/main.py                      MAX_UPLOAD_BYTES, empty-file check
//   ml/pose_pipeline/video_io.py        SUPPORTED_EXTENSIONS
//   ml/blackboard/sources/feedback.py   min_short_side_px (a feedback note, not a rejection)
export const MAX_UPLOAD_BYTES = 1024 * 1024 * 1024;
export const SUPPORTED_EXTENSIONS = ['mp4', 'mov', 'm4v'] as const;
export const RECOMMENDED_MIN_SHORT_SIDE_PX = 720;

// `error` blocks the analysis because the server would reject the file.
// `warning` mirrors a server feedback note: the analysis runs, but less precisely.
export type VideoIssue = {
  id: 'too_large' | 'empty' | 'unsupported_type' | 'low_resolution';
  severity: 'error' | 'warning';
  title: string;
  message: string;
};

function extensionOf(name: string): string | null {
  const match = /\.([a-z0-9]+)$/i.exec(name);
  return match ? match[1].toLowerCase() : null;
}

// Checks only what the picker reported; an unknown value is left for the server to judge.
export function validateVideo(video: LocalVideo): VideoIssue[] {
  const { fileSizeBytes, fileName, width, height } = video.metadata;
  const issues: VideoIssue[] = [];

  if (fileSizeBytes !== null && fileSizeBytes > MAX_UPLOAD_BYTES) {
    issues.push({
      id: 'too_large',
      severity: 'error',
      title: 'Video is larger than 1 GB',
      message: 'The analysis server accepts videos up to 1 GB. Trim the clip or record a shorter one.',
    });
  }
  if (fileSizeBytes === 0) {
    issues.push({
      id: 'empty',
      severity: 'error',
      title: 'Video file is empty',
      message: 'Choose another video.',
    });
  }
  // The upload is named after the picker's file name, and the server checks that extension.
  const extension = fileName ? extensionOf(fileName) : null;
  if (fileName && !SUPPORTED_EXTENSIONS.some((supported) => supported === extension)) {
    issues.push({
      id: 'unsupported_type',
      severity: 'error',
      title: 'Unsupported file type',
      message: 'Use an MP4 or MOV video.',
    });
  }
  if (width !== null && height !== null && Math.min(width, height) < RECOMMENDED_MIN_SHORT_SIDE_PX) {
    issues.push({
      id: 'low_resolution',
      severity: 'warning',
      title: 'Low resolution',
      message: `The video is ${width} × ${height}. Below 720p the body landmarks are less precise; the results will say so.`,
    });
  }
  return issues;
}

export function hasBlockingIssue(issues: VideoIssue[]): boolean {
  return issues.some((issue) => issue.severity === 'error');
}
