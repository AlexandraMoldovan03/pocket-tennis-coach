import Feather from '@expo/vector-icons/Feather';
import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type BackButtonProps = {
  onPress: () => void;
  accessibilityLabel: string;
};

export function BackButton({ onPress, accessibilityLabel }: BackButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={spacing.sm}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Feather name="chevron-left" size={22} color={colors.textPrimary} />
      <Text style={styles.label}>Back</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    minHeight: 44,
    paddingLeft: spacing.sm,
    paddingRight: spacing.lg,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  label: {
    ...typography.label,
    fontSize: 15,
    color: colors.textPrimary,
  },
});
