import type { DominantHand } from '../../features/analysis/types';
import { SegmentedControl, type SegmentOption } from '../ui';

const OPTIONS: SegmentOption<DominantHand>[] = [
  { value: 'left', label: 'Left', accessibilityLabel: 'Left-handed' },
  { value: 'right', label: 'Right', accessibilityLabel: 'Right-handed' },
];

type DominantHandControlProps = {
  value: DominantHand;
  onChange: (hand: DominantHand) => void;
};

// The hand that holds the racket on the forehand: the arm and knee that are measured.
export function DominantHandControl({ value, onChange }: DominantHandControlProps) {
  return <SegmentedControl options={OPTIONS} value={value} onChange={onChange} accessibilityLabel="Dominant hand" />;
}
