import { DarkTheme, type Theme } from '@react-navigation/native';

import { colors } from '../theme/colors';

// Navigation chrome (headers, tab bar, transition backgrounds) uses the app's own
// dark palette, so no light frame flashes between screens.
export const navigationTheme: Theme = {
  ...DarkTheme,
  dark: true,
  colors: {
    ...DarkTheme.colors,
    primary: colors.accent,
    background: colors.background,
    card: colors.surface,
    text: colors.textPrimary,
    border: colors.border,
    notification: colors.accent,
  },
};
