import type { AnalysisResult, ContactSource, StrokeRacket, SwingResult, ValueRange } from './types';

// The per-stroke measurements the server returns, described for display.
// This file only reads values the analysis already contains: it adds no
// thresholds, reference ranges or judgements of what is good.

export type MeasurementId =
  | 'peak_wrist_speed'
  | 'elbow_at_impact'
  | 'min_knee_angle'
  | 'shoulder_hip_at_impact'
  | 'max_shoulder_hip'
  | 'forward_swing'
  | 'follow_through'
  | 'racket_tip_drop'
  | 'racket_rise';

export type MeasurementGroup = 'speed' | 'body' | 'timing' | 'racket';

export type MeasurementDefinition = {
  id: MeasurementId;
  group: MeasurementGroup;
  label: string;
  unit: string;
  // What the number is, in one sentence. Never what it should be.
  explanation: string;
  // Digits shown after the decimal point.
  digits: number;
  // This measurement for one stroke; null when it could not be measured.
  read: (swing: SwingResult, racket: StrokeRacket | null) => number | null;
  // For values read at contact: what they would be if contact was slightly off.
  readRange?: (swing: SwingResult) => ValueRange | null;
};

export const MEASUREMENT_GROUP_TITLES: Record<MeasurementGroup, string> = {
  speed: 'Speed',
  body: 'Body angles',
  timing: 'Timing',
  racket: 'Racket',
};

export const MEASUREMENTS: MeasurementDefinition[] = [
  {
    id: 'peak_wrist_speed',
    group: 'speed',
    label: 'Peak wrist speed',
    unit: 'm/s',
    digits: 1,
    explanation:
      'Fastest movement of the hitting wrist during the stroke. The scale comes from your body size in the image, so it is approximate.',
    read: (swing) => swing.peakWristSpeedMpsEst,
  },
  {
    id: 'elbow_at_impact',
    group: 'body',
    label: 'Elbow at impact',
    unit: '°',
    digits: 0,
    explanation: 'Angle at the elbow of the hitting arm at the estimated contact. 180° is a fully straight arm.',
    read: (swing) => swing.elbowAngleAtImpactDeg,
    readRange: (swing) => swing.elbowAngleRangeDeg,
  },
  {
    id: 'min_knee_angle',
    group: 'body',
    label: 'Min knee angle',
    unit: '°',
    digits: 0,
    explanation: 'Smallest angle of the knee on your racket side during the forward swing. A smaller angle means more bend; 180° is straight.',
    read: (swing) => swing.minRightKneeAngleDeg,
  },
  {
    id: 'shoulder_hip_at_impact',
    group: 'body',
    label: 'Shoulder–hip sep. at impact',
    unit: '°',
    digits: 0,
    explanation: 'How far the shoulder line is turned relative to the hip line at contact, seen in the 2D image.',
    read: (swing) => swing.shoulderHipSeparationAtImpactDeg,
    readRange: (swing) => swing.shoulderHipSeparationRangeDeg,
  },
  {
    id: 'max_shoulder_hip',
    group: 'body',
    label: 'Max shoulder–hip sep.',
    unit: '°',
    digits: 0,
    explanation: 'Largest shoulder–hip turn during the stroke, seen in the 2D image. Depends on the camera angle.',
    read: (swing) => swing.maxShoulderHipSeparationDeg,
  },
  {
    id: 'forward_swing',
    group: 'timing',
    label: 'Forward swing',
    unit: 's',
    digits: 2,
    explanation: 'Time from the start of the forward swing to the estimated contact.',
    read: (swing) => (swing.forwardSwingMs === null ? null : swing.forwardSwingMs / 1000),
  },
  {
    id: 'follow_through',
    group: 'timing',
    label: 'Follow-through',
    unit: 's',
    digits: 2,
    explanation: 'Time from the estimated contact to the end of the stroke.',
    read: (swing) => (swing.followThroughMs === null ? null : swing.followThroughMs / 1000),
  },
  {
    id: 'racket_tip_drop',
    group: 'racket',
    label: 'Racket tip below wrist',
    unit: '% ht',
    digits: 0,
    explanation:
      'At its lowest point before contact, how far the racket tip was below the wrist, in % of your height in the image. Negative: the tip stayed above the wrist.',
    read: (_swing, racket) => (racket?.tipDropFraction == null ? null : racket.tipDropFraction * 100),
  },
  {
    id: 'racket_rise',
    group: 'racket',
    label: 'Racket rise low → high',
    unit: '% ht',
    digits: 0,
    explanation: 'How far the racket tip rose after contact from its lowest point, in % of your height in the image.',
    read: (_swing, racket) => (racket?.riseFraction == null ? null : racket.riseFraction * 100),
  },
];

export type StrokeValue = { number: number; value: number | null };

export type MeasurementSummary = {
  definition: MeasurementDefinition;
  // One entry per detected stroke, null where it could not be measured.
  values: StrokeValue[];
  measuredCount: number;
  median: number | null;
  min: number | null;
  max: number | null;
};

function median(sorted: number[]): number | null {
  if (sorted.length === 0) {
    return null;
  }
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function isNumber(value: number | null): value is number {
  return value !== null && Number.isFinite(value);
}

export function racketFor(result: AnalysisResult, number: number): StrokeRacket | null {
  return result.racket.find((item) => item.number === number) ?? null;
}

export function summarizeMeasurements(result: AnalysisResult): MeasurementSummary[] {
  // Racket rows only when the server tracked the racket at all.
  const hasRacket = result.racket.length > 0;
  return MEASUREMENTS.filter((definition) => hasRacket || definition.group !== 'racket').map((definition) => {
    const values = result.swings.map((swing) => {
      const value = definition.read(swing, racketFor(result, swing.number));
      return { number: swing.number, value: isNumber(value) ? value : null };
    });
    const measured = values.map((item) => item.value).filter(isNumber).sort((a, b) => a - b);
    return {
      definition,
      values,
      measuredCount: measured.length,
      median: median(measured),
      min: measured.length > 0 ? measured[0] : null,
      max: measured.length > 0 ? measured[measured.length - 1] : null,
    };
  });
}

// "12.3" style text for a value, or null when missing (shown as N/A).
export function formatMeasurement(value: number | null, definition: Pick<MeasurementDefinition, 'digits'>): string | null {
  // A true minus sign reads better than a hyphen next to a range dash.
  return value === null ? null : value.toFixed(definition.digits).replace(/^-/, '\u2212');
}

// "135–149" for a value read at contact; null when unknown or when both ends
// round to the same number, which would add nothing.
export function formatRange(range: ValueRange | null | undefined, definition: Pick<MeasurementDefinition, 'digits'>): string | null {
  if (!range) {
    return null;
  }
  const low = formatMeasurement(range.low, definition);
  const high = formatMeasurement(range.high, definition);
  return low === high ? null : `${low}\u2013${high}`;
}

export const CONTACT_SOURCE_TEXT: Record<ContactSource, string> = {
  sound_and_motion: 'Contact from sound + movement',
  motion: 'Contact from movement only, less exact',
};

// A non-breaking space keeps the unit on the same line as its number.
export function unitText(unit: string): string {
  return unit === '°' ? '°' : `\u00A0${unit}`;
}
