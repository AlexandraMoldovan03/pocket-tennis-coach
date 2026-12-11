import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';

// A side-on recording setup: phone on a stand at hip height, the player fully
// inside its field of view. Decorative; the tips below carry the information.
export function CameraSetupIllustration() {
  return (
    <View style={styles.card} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height={140} viewBox="0 0 320 140">
        {/* Ground */}
        <Line x1={16} y1={124} x2={304} y2={124} stroke={colors.border} strokeWidth={2} strokeLinecap="round" />
        {/* Field of view, covering the player from head to feet */}
        <Path d="M78 74 L262 14 L262 124 Z" fill={colors.accentSoft} />
        <Line x1={78} y1={74} x2={262} y2={14} stroke={colors.accent} strokeWidth={1.2} strokeDasharray="4 4" />
        <Line x1={78} y1={74} x2={262} y2={124} stroke={colors.accent} strokeWidth={1.2} strokeDasharray="4 4" />
        {/* Stand and phone */}
        <Line x1={64} y1={80} x2={52} y2={124} stroke={colors.textTertiary} strokeWidth={2} strokeLinecap="round" />
        <Line x1={64} y1={80} x2={76} y2={124} stroke={colors.textTertiary} strokeWidth={2} strokeLinecap="round" />
        <Line x1={64} y1={80} x2={64} y2={124} stroke={colors.textTertiary} strokeWidth={2} strokeLinecap="round" />
        <Rect x={58} y={60} width={14} height={24} rx={3} fill={colors.surfaceRaised} stroke={colors.textSecondary} strokeWidth={1.5} />
        <Circle cx={71} cy={66} r={2} fill={colors.accent} />
        {/* Player, side-on, racket back */}
        <Circle cx={226} cy={34} r={8} fill="none" stroke={colors.textPrimary} strokeWidth={2.5} />
        <Line x1={226} y1={42} x2={224} y2={82} stroke={colors.textPrimary} strokeWidth={2.5} strokeLinecap="round" />
        <Line x1={224} y1={82} x2={212} y2={122} stroke={colors.textPrimary} strokeWidth={2.5} strokeLinecap="round" />
        <Line x1={224} y1={82} x2={238} y2={122} stroke={colors.textPrimary} strokeWidth={2.5} strokeLinecap="round" />
        <Line x1={225} y1={52} x2={246} y2={64} stroke={colors.textPrimary} strokeWidth={2.5} strokeLinecap="round" />
        <Line x1={225} y1={52} x2={208} y2={66} stroke={colors.textPrimary} strokeWidth={2.5} strokeLinecap="round" />
        <Line x1={246} y1={64} x2={254} y2={44} stroke={colors.accent} strokeWidth={2.5} strokeLinecap="round" />
        <Circle cx={257} cy={36} r={8} fill="none" stroke={colors.accent} strokeWidth={2.5} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
});
