import type Feather from '@expo/vector-icons/Feather';

import type { StatusTone } from '../../components/ui/StatusBadge';
import type { StrokeCheckStatus } from './types';

type CheckPresentation = {
  label: string;
  icon: keyof typeof Feather.glyphMap;
  tone: StatusTone;
};

// Only confirmed and wrist_hidden get a badge: a racket that did not visibly
// rise is not evidence against a stroke (often it was just not detected).
export const STROKE_CHECK_PRESENTATION: Record<StrokeCheckStatus, CheckPresentation> = {
  confirmed: { label: 'Racket path confirmed', icon: 'check-circle', tone: 'strength' },
  wrist_hidden: { label: 'Wrist hidden · contact uncertain', icon: 'eye-off', tone: 'caution' },
  not_confirmed: { label: 'Racket path not confirmed', icon: 'minus-circle', tone: 'neutral' },
  unknown: { label: 'Racket not tracked', icon: 'help-circle', tone: 'neutral' },
};

export const STROKE_CHECK_SHORT: Record<StrokeCheckStatus, string> = {
  confirmed: 'Confirmed',
  wrist_hidden: 'Wrist hidden',
  not_confirmed: 'Not confirmed',
  unknown: '–',
};
