import type { CameraView, CameraViewKind } from './types';

// Labels for the server's camera-view estimate. The estimate itself (and what
// each view means for the measurements) comes from the server.

const CAMERA_VIEWS: readonly CameraViewKind[] = [
  'front', 'front_oblique', 'side', 'back_oblique', 'back', 'unknown',
];

export function isCameraViewKind(value: unknown): value is CameraViewKind {
  return CAMERA_VIEWS.some((view) => view === value);
}

const VIEW_LABELS: Record<CameraViewKind, string> = {
  front: 'Front view',
  front_oblique: 'Front-angled view',
  side: 'Side view',
  back_oblique: 'Back-angled view',
  back: 'Back view',
  unknown: 'View not estimated',
};

export function cameraViewLabel(view: CameraViewKind): string {
  return VIEW_LABELS[view];
}

export type CameraDetail = { label: string; value: string };

export function cameraDetails(camera: CameraView): CameraDetail[] {
  const details: CameraDetail[] = [];
  if (camera.torsoYawDeg !== null) {
    details.push({ label: 'Turned from camera', value: `${Math.round(camera.torsoYawDeg)}°` });
  }
  if (camera.nearSide !== null) {
    details.push({ label: 'Side to camera', value: camera.nearSide === 'right' ? 'Right' : 'Left' });
  }
  if (camera.bodyHeightFraction !== null) {
    details.push({ label: 'Height in frame', value: `${Math.round(camera.bodyHeightFraction * 100)}%` });
  }
  if (camera.feetVisibleFraction !== null) {
    details.push({ label: 'Feet visible', value: `${Math.round(camera.feetVisibleFraction * 100)}%` });
  }
  return details;
}
