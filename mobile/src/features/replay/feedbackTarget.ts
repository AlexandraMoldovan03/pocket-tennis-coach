import { confidenceFor } from '../analysis/confidencePresentation';
import { jumpTargetMs } from '../analysis/poseTrack';
import type { AnalysisResult, FeedbackItem, SwingResult } from '../analysis/types';

// Where Replay should open: a stroke and a moment in the clip.
export type ReplayTarget = { stroke: number; timeMs: number };

type Scored = { swing: SwingResult; value: number };

function largest(items: Scored[]): SwingResult | null {
  return items.reduce<Scored | null>((best, item) => (!best || item.value > best.value ? item : best), null)?.swing ?? null;
}

function smallest(items: Scored[]): SwingResult | null {
  return largest(items.map((item) => ({ ...item, value: -item.value })));
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function distancesFromMedian(items: Scored[]): Scored[] {
  const center = median(items.map((item) => item.value));
  return items.map((item) => ({ ...item, value: Math.abs(item.value - center) }));
}

// The moment a stroke starts being shown, used for whole-movement observations.
export function strokeTarget(result: AnalysisResult, stroke: number): ReplayTarget {
  return { stroke, timeMs: jumpTargetMs(result.swings, stroke) };
}

// Feedback describes the whole session, so Replay opens the stroke that shows
// the observation best (e.g. the straightest knee for "limited knee bend").
// Only strokes the server based the item on are considered. Null when the item
// is not about particular strokes (resolution, camera angle, …).
export function feedbackTarget(result: AnalysisResult, item: FeedbackItem): ReplayTarget | null {
  const numbers = Array.isArray(item.evidence.strokes) ? item.evidence.strokes : [];
  const based = result.swings.filter((swing) => numbers.includes(swing.number));

  const scored = (read: (swing: SwingResult) => number | null | undefined): Scored[] =>
    based.flatMap((swing) => {
      const value = read(swing);
      return value === null || value === undefined ? [] : [{ swing, value }];
    });
  const racket = (swing: SwingResult) => result.racket.find((entry) => entry.number === swing.number);

  const atStart = (swing: SwingResult | null) => (swing ? strokeTarget(result, swing.number) : null);
  const atContact = (swing: SwingResult | null) =>
    swing ? { stroke: swing.number, timeMs: swing.impactMs } : null;
  const atLowestTip = (swing: SwingResult | null) =>
    swing ? { stroke: swing.number, timeMs: swing.impactMs + (racket(swing)?.lowestTipOffsetMs ?? 0) } : null;

  switch (item.id) {
    case 'knee_bend_limited':
      return atStart(largest(scored((swing) => swing.minRightKneeAngleDeg)));
    case 'knee_bend_present':
      return atStart(smallest(scored((swing) => swing.minRightKneeAngleDeg)));
    case 'rotation_limited':
      return atStart(smallest(scored((swing) => swing.maxShoulderHipSeparationDeg)));
    case 'swing_path_flat':
      return atLowestTip(smallest(scored((swing) => racket(swing)?.riseFraction)));
    case 'swing_path_low_to_high':
      return atLowestTip(largest(scored((swing) => racket(swing)?.riseFraction)));
    case 'racket_drop_missing':
      return atLowestTip(smallest(scored((swing) => racket(swing)?.tipDropFraction)));
    case 'contact_arm_style':
      return atContact(smallest(distancesFromMedian(scored((swing) => swing.elbowAngleAtImpactDeg))));
    case 'elbow_consistency':
      return atContact(largest(distancesFromMedian(scored((swing) => swing.elbowAngleAtImpactDeg))));
    case 'speed_consistency':
      return atContact(largest(distancesFromMedian(scored((swing) => swing.peakWristSpeedMpsEst))));
    case 'wrist_hidden_before_contact':
      return atStart(largest(scored((swing) =>
        result.strokeChecks.find((check) => check.number === swing.number)?.longestHiddenMs)));
    case 'strokes_low_confidence':
    case 'insufficient_data':
      return atStart(smallest(scored((swing) => confidenceFor(result, swing.number)?.score)));
    default:
      return null;
  }
}
