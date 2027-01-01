import type Feather from '@expo/vector-icons/Feather';

import type { AnalysisResult, StrokeKind, SwingResult } from './types';

// Forehand, backhand or neither, recognised by the server from how the racket
// arm turns around the body.

export const STROKE_KIND_PRESENTATION: Record<
  StrokeKind,
  { label: string; plural: string; icon: keyof typeof Feather.glyphMap }
> = {
  forehand: { label: 'Forehand', plural: 'Forehands', icon: 'rotate-ccw' },
  // Not checked on filmed backhands yet, so it is never shown without this note.
  backhand: { label: 'Backhand · experimental', plural: 'Backhands', icon: 'rotate-cw' },
  unclassified: { label: 'Not classified', plural: 'Not classified', icon: 'help-circle' },
};

export type StrokeKindSummary = {
  kind: StrokeKind;
  count: number;
  averageSpeedMps: number;
  fastestSpeedMps: number;
};

export function averageWristSpeed(swings: SwingResult[]): number | null {
  return swings.length > 0 ? swings.reduce((sum, swing) => sum + swing.peakWristSpeedMpsEst, 0) / swings.length : null;
}

// One entry per kind that occurs; null for results saved before strokes were classified.
export function summarizeStrokeKinds(result: AnalysisResult): StrokeKindSummary[] | null {
  if (result.swings.length === 0 || result.swings.some((swing) => swing.strokeKind === null)) {
    return null;
  }
  return (['forehand', 'backhand', 'unclassified'] as const).flatMap((kind) => {
    const swings = result.swings.filter((swing) => swing.strokeKind === kind);
    const averageSpeedMps = averageWristSpeed(swings);
    return averageSpeedMps === null
      ? []
      : [{
          kind,
          count: swings.length,
          averageSpeedMps,
          fastestSpeedMps: Math.max(...swings.map((swing) => swing.peakWristSpeedMpsEst)),
        }];
  });
}
