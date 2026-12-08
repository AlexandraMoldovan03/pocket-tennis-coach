// Racket values are fractions of body height; shown as a percentage of it.
export function formatBodyFraction(value: number | null): string | null {
  return value === null ? null : Math.round(value * 100).toString();
}
