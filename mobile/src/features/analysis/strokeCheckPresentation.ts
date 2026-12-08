import type Feather from '@expo/vector-icons/Feather';

import { colors } from '../../theme/colors';
import type { StrokeCheckStatus } from './types';

type CheckPresentation = {
  label: string;
  icon: keyof typeof Feather.glyphMap;
  color: string;
  background: string;
};

// Only confirmed and wrist_hidden get a badge: a racket that did not visibly
// rise is not evidence against a stroke (often it was just not detected).
export const STROKE_CHECK_PRESENTATION: Record<StrokeCheckStatus, CheckPresentation> = {
  confirmed: { label: 'Racket path confirmed', icon: 'check-circle', color: colors.accent, background: colors.accentSoft },
  wrist_hidden: { label: 'Wrist hidden · contact uncertain', icon: 'eye-off', color: colors.caution, background: colors.cautionSoft },
  not_confirmed: { label: 'Racket path not confirmed', icon: 'minus-circle', color: colors.textTertiary, background: colors.surface },
  unknown: { label: 'Racket not tracked', icon: 'help-circle', color: colors.textTertiary, background: colors.surface },
};

export const STROKE_CHECK_SHORT: Record<StrokeCheckStatus, string> = {
  confirmed: 'Confirmed',
  wrist_hidden: 'Wrist hidden',
  not_confirmed: 'Not confirmed',
  unknown: '–',
};
