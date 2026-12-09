import Feather from '@expo/vector-icons/Feather';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

export type StatusTone = 'accent' | 'strength' | 'improvement' | 'limitation' | 'info' | 'caution' | 'danger' | 'neutral';

export const TONE_COLORS: Record<StatusTone, { color: string; background: string }> = {
  accent: { color: colors.accent, background: colors.accentSoft },
  strength: { color: colors.strength, background: colors.strengthSoft },
  improvement: { color: colors.improvement, background: colors.improvementSoft },
  limitation: { color: colors.limitation, background: colors.limitationSoft },
  info: { color: colors.info, background: colors.infoSoft },
  caution: { color: colors.caution, background: colors.cautionSoft },
  danger: { color: colors.danger, background: colors.dangerSoft },
  neutral: { color: colors.textSecondary, background: colors.surfacePressed },
};

type StatusBadgeProps = {
  label: string;
  tone?: StatusTone;
  icon?: keyof typeof Feather.glyphMap;
  // Truncates long labels (e.g. user-written reference names) to one line.
  numberOfLines?: number;
};

// A small, non-interactive label for a state: a check result, the basis of a
// feedback item, a reference marker. Colour is never the only signal: the
// label text always says what it means.
export function StatusBadge({ label, tone = 'neutral', icon, numberOfLines }: StatusBadgeProps) {
  const { color, background } = TONE_COLORS[tone];
  return (
    <View style={[styles.badge, { backgroundColor: background }]}>
      {icon && <Feather name={icon} size={12} color={color} />}
      <Text style={[styles.label, { color }]} numberOfLines={numberOfLines}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexShrink: 1,
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs + 1,
    borderRadius: radius.pill,
  },
  label: {
    ...typography.footnote,
    fontWeight: '500',
    flexShrink: 1,
  },
});
