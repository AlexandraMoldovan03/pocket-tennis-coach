// Design tokens: colour. Dark graphite UI with one restrained lime accent.
//
// Rules of use:
// - `accent` is for primary actions and the most important data value on a
//   screen, never for decoration.
// - Feedback meaning is carried by the semantic colours (strength,
//   improvement, limitation, info, caution), each with a `…Soft` tint for
//   badge and icon backgrounds.
// - Text colours keep at least 4.5:1 contrast on `background`, `surface` and
//   `surfaceRaised` (tertiary is the lowest, 4.9:1 on `surfaceRaised`).

const palette = {
  graphite950: '#0D0F10',
  graphite900: '#16191B',
  graphite850: '#1E2124',
  graphite800: '#272B2F',
  graphite700: '#33383D',
  grey50: '#F4F5F6',
  grey300: '#A9AFB6',
  grey500: '#878E96',
  lime400: '#B4E352',
  lime500: '#A2D140',
  lime950: '#111A03',
  green400: '#5FD08F',
  amber400: '#F3A85C',
  yellow400: '#EBC55C',
  slate400: '#93A6BA',
  blue400: '#6DB8F2',
  red400: '#F27D72',
};

function soft(hex: string, alpha = 0.14): string {
  const value = parseInt(hex.slice(1), 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}

export const colors = {
  // Layers, back to front.
  background: palette.graphite950,
  surface: palette.graphite900,
  surfaceRaised: palette.graphite850,
  // Pressed / selected fill on top of a surface.
  surfacePressed: palette.graphite800,
  // Hairline separators and the few outlines that remain.
  border: palette.graphite800,
  borderStrong: palette.graphite700,

  // Text.
  textPrimary: palette.grey50,
  textSecondary: palette.grey300,
  textTertiary: palette.grey500,

  // The one accent.
  accent: palette.lime400,
  accentPressed: palette.lime500,
  accentSoft: soft(palette.lime400),
  onAccent: palette.lime950,

  // Semantic: what a feedback item means.
  strength: palette.green400,
  strengthSoft: soft(palette.green400),
  improvement: palette.amber400,
  improvementSoft: soft(palette.amber400),
  limitation: palette.slate400,
  limitationSoft: soft(palette.slate400),
  info: palette.blue400,
  infoSoft: soft(palette.blue400),
  // Marks unvalidated heuristics, uncertain detections and measurement caveats.
  caution: palette.yellow400,
  cautionSoft: soft(palette.yellow400),
  // Errors and destructive actions.
  danger: palette.red400,
  dangerSoft: soft(palette.red400),

  // Media and overlays.
  videoBackground: '#000000',
  scrim: 'rgba(0, 0, 0, 0.55)',
  overlay: 'rgba(13, 15, 16, 0.72)',
};

export type ColorToken = keyof typeof colors;
