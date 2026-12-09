import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { TONE_COLORS, type StatusTone } from './StatusBadge';

type ChipProps = {
  label: string;
  onPress: () => void;
  selected?: boolean;
  // Colour of the selected state.
  tone?: StatusTone;
  disabled?: boolean;
  accessibilityLabel?: string;
};

// A tappable pill for jumping, filtering or picking among many options.
export function Chip({ label, onPress, selected = false, tone = 'accent', disabled = false, accessibilityLabel }: ChipProps) {
  const selectedColors = TONE_COLORS[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected, disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.chip,
        selected && { backgroundColor: selectedColors.background, borderColor: selectedColors.color },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.label, selected && { color: selectedColors.color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surfaceRaised,
    borderColor: 'transparent',
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  pressed: {
    backgroundColor: colors.surfacePressed,
  },
  disabled: {
    opacity: 0.4,
  },
  label: {
    ...typography.footnote,
    fontWeight: '500',
    color: colors.textSecondary,
  },
});
