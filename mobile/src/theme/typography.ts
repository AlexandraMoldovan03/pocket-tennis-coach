import { StyleSheet, type TextStyle } from 'react-native';

// Design tokens: type. Uses the platform system font (SF Pro on iOS); no custom
// font files are bundled. Sizes follow the iOS text styles at the default
// Dynamic Type size, and system text scaling stays enabled.

// Measurements and statistics line up in columns and do not jitter while they
// change (e.g. the replay clock).
export const tabularNumbers: TextStyle = { fontVariant: ['tabular-nums'] };

export const typography = StyleSheet.create({
  // iOS text styles.
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: 0.4 },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: 0.36 },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: 0.35 },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: 0.38 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.43 },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400', letterSpacing: -0.43 },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '400', letterSpacing: -0.31 },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400', letterSpacing: -0.23 },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400', letterSpacing: -0.08 },
  caption1: { fontSize: 12, lineHeight: 16, fontWeight: '400' },
  caption2: { fontSize: 11, lineHeight: 13, fontWeight: '500', letterSpacing: 0.06 },

  // Section and group labels above lists. Narrower than the old eyebrow
  // (letter spacing 1.5) so no existing label wraps more than before.
  eyebrow: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },

  // Numbers: a measurement value and its unit.
  metric: { fontSize: 22, lineHeight: 28, fontWeight: '600', ...tabularNumbers },
  metricLarge: { fontSize: 34, lineHeight: 41, fontWeight: '700', ...tabularNumbers },
  metricUnit: { fontSize: 13, lineHeight: 18, fontWeight: '500' },

  // Older names still used by screens that are not redesigned yet. They map
  // onto the scale above so every screen already shares one type system.
  display: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: 0.4 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: 0.35 },
  label: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.43 },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '500', letterSpacing: -0.08 },
});
