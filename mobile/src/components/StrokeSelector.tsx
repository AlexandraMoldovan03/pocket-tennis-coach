import type { StrokeType } from '../features/video/types';
import { SegmentedControl, type SegmentOption } from './ui';

type StrokeSelectorProps = {
  value: StrokeType | null;
  onChange: (strokeType: StrokeType) => void;
};

const STROKE_OPTIONS: SegmentOption<StrokeType>[] = [
  { value: 'forehand', label: 'Forehand' },
  { value: 'backhand', label: 'Backhand' },
  { value: 'serve', label: 'Serve' },
];

// The stroke-type choice for an analysis; the shared segmented control with the
// app's stroke options.
export function StrokeSelector({ value, onChange }: StrokeSelectorProps) {
  return (
    <SegmentedControl options={STROKE_OPTIONS} value={value} onChange={onChange} accessibilityLabel="Stroke type" />
  );
}
