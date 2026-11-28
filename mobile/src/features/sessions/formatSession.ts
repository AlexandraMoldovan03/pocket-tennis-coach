const STROKE_LABELS = { forehand: 'Forehand', backhand: 'Backhand', serve: 'Serve' } as const;

export function strokeLabel(strokeType: keyof typeof STROKE_LABELS): string {
  return STROKE_LABELS[strokeType];
}

// "28 Nov 2026, 14:05" in the phone's locale and time zone.
export function formatSessionDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return 'Unknown date';
  }
  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function unitSuffix(unit: string): string {
  return unit === 'deg' ? '°' : ` ${unit}`;
}

export function formatMetricValue(value: number | null, unit: string): string {
  return value === null ? '–' : `${value.toFixed(1)}${unitSuffix(unit)}`;
}

// Signed change, e.g. "+4.2°" or "−0.3 m/s"; "No change" when it rounds to zero.
export function formatChange(value: number | null, unit: string): string {
  if (value === null) {
    return 'Not measured';
  }
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0) {
    return 'No change';
  }
  const sign = rounded > 0 ? '+' : '−';
  return `${sign}${Math.abs(rounded).toFixed(1)}${unitSuffix(unit)}`;
}
