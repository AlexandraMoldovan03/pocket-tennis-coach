import { colors } from '../../theme/colors';

// A, B, C: the same colour marks a stroke in the picker and in the comparison.
const SELECTION_COLORS = [colors.accent, colors.info, colors.caution] as const;

export function selectionColor(index: number): string {
  return SELECTION_COLORS[index % SELECTION_COLORS.length];
}
