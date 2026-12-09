import { StyleSheet } from 'react-native';

// 4-point grid: every margin, padding and gap comes from this scale.
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
};

export const radius = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 20,
  pill: 999,
};

// Shared layout constants, so screens and components agree on them.
export const layout = {
  // Horizontal inset of screen content.
  screenPadding: spacing.xl,
  // Apple's minimum comfortable touch target.
  minTouchTarget: 44,
  hairline: StyleSheet.hairlineWidth,
};
