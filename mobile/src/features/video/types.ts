// Raw video, its metadata and the stroke type are kept as separate concepts.
// Future pose-estimation output and biomechanical results will get their own
// types once those stages exist; nothing here represents an analysis result.

export type StrokeType = 'forehand' | 'backhand' | 'serve';

// Every field is optional on the native side, so a missing value is `null`.
export type VideoMetadata = {
  durationMs: number | null;
  width: number | null;
  height: number | null;
  fileSizeBytes: number | null;
  fileName: string | null;
  mimeType: string | null;
};

// A video that stays on the device: `uri` points to the local file.
export type LocalVideo = {
  uri: string;
  metadata: VideoMetadata;
};
