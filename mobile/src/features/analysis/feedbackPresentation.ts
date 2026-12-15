import type { FeedbackBasis, FeedbackItem } from './types';

// Presentation rules for server feedback. The server decides what is observed;
// this file only decides how it is grouped and labelled on screen.

export type FeedbackGroup = 'strength' | 'improvement' | 'limitation' | 'observation';

// What to work on first, then what is going well, then notes.
export const GROUP_ORDER: FeedbackGroup[] = ['improvement', 'strength', 'observation', 'limitation'];

export const GROUP_TITLES: Record<FeedbackGroup, string> = {
  strength: 'Strengths',
  improvement: 'Areas to improve',
  limitation: 'Measurement limitations',
  observation: 'Other observations',
};

const STRENGTH_IDS = new Set(['knee_bend_present', 'swing_path_low_to_high']);
const NEUTRAL_IDS = new Set(['contact_arm_style']);

function numberOf(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function groupOf(item: FeedbackItem): FeedbackGroup {
  if (item.category === 'data_quality' || item.basis === 'measurement_quality') {
    return 'limitation';
  }
  if (STRENGTH_IDS.has(item.id)) {
    return 'strength';
  }
  if (item.id === 'speed_consistency') {
    const cv = numberOf(item.evidence.coefficient_of_variation);
    const threshold = numberOf(item.evidence.threshold_cv);
    return cv !== null && threshold !== null && cv <= threshold ? 'strength' : 'improvement';
  }
  if (NEUTRAL_IDS.has(item.id)) {
    return 'observation';
  }
  // Unknown future items are shown without claiming they are good or bad.
  if (item.category === 'technique' || item.category === 'consistency') {
    return 'improvement';
  }
  return 'observation';
}

export function groupFeedback(items: FeedbackItem[]): { group: FeedbackGroup; items: FeedbackItem[] }[] {
  const buckets = new Map<FeedbackGroup, FeedbackItem[]>();
  for (const item of items) {
    const group = groupOf(item);
    buckets.set(group, [...(buckets.get(group) ?? []), item]);
  }
  return GROUP_ORDER.filter((group) => buckets.has(group)).map((group) => ({
    group,
    items: buckets.get(group) ?? [],
  }));
}

export const BASIS_LABELS: Record<FeedbackBasis, string> = {
  within_session: 'Measured in this session',
  heuristic_threshold: 'Heuristic · not validated',
  measurement_quality: 'Measurement note',
};

const METRIC_LABELS: Record<string, { label: string; unit: string }> = {
  elbow_angle_at_impact_deg: { label: 'Elbow at impact', unit: '°' },
  min_right_knee_angle_deg: { label: 'Min knee angle', unit: '°' },
  max_shoulder_hip_separation_deg: { label: 'Max shoulder–hip sep.', unit: '°' },
  shoulder_hip_separation_at_impact_deg: { label: 'Shoulder–hip sep.', unit: '°' },
  peak_wrist_speed_mps_est: { label: 'Peak wrist speed', unit: ' m/s' },
  racket_rise_percent_body_height: { label: 'Racket tip rise', unit: '% ht' },
  racket_tip_drop_percent_body_height: { label: 'Racket tip below hand', unit: '% ht' },
};

export type EvidenceRow = { label: string; value: string };

function formatNumber(value: number, unit: string): string {
  // One decimal matches the feedback messages; whole thresholds stay whole.
  const digits = Number.isInteger(value) ? 0 : 1;
  return `${value.toFixed(digits)}${unit}`;
}

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

// Turns the evidence object into readable rows. Unknown keys are skipped so a
// newer server cannot break the screen.
export function evidenceRows(evidence: Record<string, unknown>): EvidenceRow[] {
  const rows: EvidenceRow[] = [];
  const metric = typeof evidence.metric === 'string' ? METRIC_LABELS[evidence.metric] : undefined;
  const unit = metric?.unit ?? '';

  if (metric) {
    rows.push({ label: 'Metric', value: metric.label });
  }
  const median = numberOf(evidence.median);
  const min = numberOf(evidence.min);
  const max = numberOf(evidence.max);
  if (median !== null) {
    rows.push({ label: 'Median', value: formatNumber(median, unit) });
  }
  if (min !== null && max !== null) {
    rows.push({ label: 'Range', value: `${formatNumber(min, unit)} – ${formatNumber(max, unit)}` });
  }
  const std = numberOf(evidence.std_deg);
  if (std !== null) {
    rows.push({ label: 'Std. deviation', value: formatNumber(std, '°') });
  }
  const cv = numberOf(evidence.coefficient_of_variation);
  if (cv !== null) {
    rows.push({ label: 'Variation', value: percent(cv) });
  }
  const fastest = numberOf(evidence.fastest_stroke);
  if (fastest !== null) {
    rows.push({ label: 'Fastest stroke', value: `#${fastest}` });
  }
  const coverage = numberOf(evidence.pose_coverage);
  if (coverage !== null) {
    rows.push({ label: 'Body detected', value: percent(coverage) });
  }
  const lowVisibility = numberOf(evidence.low_visibility_fraction);
  if (lowVisibility !== null) {
    rows.push({ label: 'Wrist unclear', value: `${percent(lowVisibility)} of frames` });
  }
  const width = numberOf(evidence.width);
  const height = numberOf(evidence.height);
  if (width !== null && height !== null) {
    rows.push({ label: 'Resolution', value: `${width} × ${height}` });
  }
  const feetVisible = numberOf(evidence.feet_visible_fraction);
  if (feetVisible !== null) {
    rows.push({ label: 'Feet visible', value: `${percent(feetVisible)} of frames` });
  }
  const bodyHeight = numberOf(evidence.body_height_px);
  if (bodyHeight !== null) {
    rows.push({ label: 'Body height', value: `${bodyHeight} px` });
  }
  if (Array.isArray(evidence.strokes) && evidence.strokes.length > 0) {
    rows.push({ label: 'Based on', value: `${evidence.strokes.length} strokes` });
  }

  const tipAbove = evidence.strokes_tip_above_hand;
  if (Array.isArray(tipAbove) && tipAbove.length > 0) {
    rows.push({ label: 'Tip above hand', value: tipAbove.map((n) => `#${n}`).join(', ') });
  }
  const percentThreshold = numberOf(evidence.threshold_percent);
  if (percentThreshold !== null) {
    rows.push({ label: 'Threshold used', value: `${percentThreshold}% ht` });
  }

  const threshold =
    numberOf(evidence.threshold_deg) ?? numberOf(evidence.threshold_std_deg);
  if (threshold !== null) {
    rows.push({ label: 'Threshold used', value: formatNumber(threshold, '°') });
  }
  const ratioThreshold = numberOf(evidence.threshold_cv) ?? numberOf(evidence.threshold);
  if (ratioThreshold !== null) {
    rows.push({ label: 'Threshold used', value: percent(ratioThreshold) });
  }
  const minBody = numberOf(evidence.threshold_px);
  if (minBody !== null) {
    rows.push({ label: 'Recommended', value: `≥ ${minBody} px` });
  }
  const minSide = numberOf(evidence.min_short_side_px);
  if (minSide !== null) {
    rows.push({ label: 'Recommended', value: `≥ ${minSide}p` });
  }
  return rows;
}

// Short status words for a feedback card's badge.
export const GROUP_STATUS: Record<FeedbackGroup, string> = {
  strength: 'Strength',
  improvement: 'To improve',
  limitation: 'Recording note',
  observation: 'Observation',
};

// The 2–3 items worth reading first: areas to improve (those with a drill
// first), then strengths. Recording notes are shown with data quality instead.
export function pickTakeaways(items: FeedbackItem[], limit = 3): { item: FeedbackItem; group: FeedbackGroup }[] {
  const ranked = items
    .map((item, index) => ({ item, group: groupOf(item), index }))
    .filter(({ group }) => group === 'improvement' || group === 'strength' || group === 'observation')
    .sort((a, b) => {
      const rank = (entry: typeof a) =>
        entry.group === 'improvement' ? (entry.item.drill ? 0 : 1) : entry.group === 'strength' ? 2 : 3;
      return rank(a) - rank(b) || a.index - b.index;
    });
  return ranked.slice(0, limit).map(({ item, group }) => ({ item, group }));
}

// The one number a feedback item is based on, for the card's headline. Comes
// straight from the item's evidence; null when it has none.
export function relatedMeasurement(item: FeedbackItem): EvidenceRow | null {
  const evidence = item.evidence;
  const metric = typeof evidence.metric === 'string' ? METRIC_LABELS[evidence.metric] : undefined;
  const cv = numberOf(evidence.coefficient_of_variation);
  if (cv !== null) {
    return { label: 'Speed variation across strokes', value: percent(cv) };
  }
  // A spread item is about variation, so its number is the spread, not the median.
  const std = numberOf(evidence.std_deg);
  if (metric && std !== null) {
    return { label: `${metric.label}, std. deviation`, value: formatNumber(std, '°') };
  }
  const value = numberOf(evidence.median);
  if (metric && value !== null) {
    return { label: `${metric.label}, median`, value: formatNumber(value, metric.unit) };
  }
  const coverage = numberOf(evidence.pose_coverage);
  if (coverage !== null) {
    return { label: 'Body detected', value: percent(coverage) };
  }
  return null;
}
