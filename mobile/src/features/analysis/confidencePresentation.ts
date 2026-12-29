import type Feather from '@expo/vector-icons/Feather';

import type { StatusTone } from '../../components/ui/StatusBadge';
import type { AnalysisResult, ConfidenceLevel, StrokeConfidence } from './types';

// The score describes how clearly a stroke was recorded. It is not the
// probability that the feedback is right, so the wording stays on "data".
export const CONFIDENCE_PRESENTATION: Record<
  ConfidenceLevel,
  { label: string; icon: keyof typeof Feather.glyphMap; tone: StatusTone }
> = {
  high: { label: 'High', icon: 'check-circle', tone: 'strength' },
  medium: { label: 'Medium', icon: 'minus-circle', tone: 'neutral' },
  low: { label: 'Low', icon: 'alert-triangle', tone: 'caution' },
};

export const LOW_CONFIDENCE_WARNING =
  'Not enough data for a reliable assessment. Check the camera angle or racket visibility.';

export function confidenceFor(result: AnalysisResult, number: number): StrokeConfidence | null {
  return result.strokeConfidence.find((item) => item.number === number) ?? null;
}

// True when no stroke was recorded clearly enough for technique feedback.
export function allLowConfidence(result: AnalysisResult): boolean {
  return result.strokeConfidence.length > 0 && result.strokeConfidence.every((item) => item.level === 'low');
}

// "5 high · 1 medium · 1 low", or null for results without scores.
export function confidenceSummary(result: AnalysisResult): string | null {
  const counts = (['high', 'medium', 'low'] as const)
    .map((level) => ({ level, count: result.strokeConfidence.filter((item) => item.level === level).length }))
    .filter(({ count }) => count > 0)
    .map(({ level, count }) => `${count} ${level}`);
  return counts.length > 0 ? counts.join(' · ') : null;
}
