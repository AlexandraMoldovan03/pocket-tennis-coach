import Feather from '@expo/vector-icons/Feather';
import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '../theme/colors';
import { layout, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type CloseButtonProps = {
  onPress: () => void;
  accessibilityLabel: string;
};

// Dismisses a full-screen modal; the counterpart of BackButton for pushed screens.
export function CloseButton({ onPress, accessibilityLabel }: CloseButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={spacing.sm}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Feather name="x" size={22} color={colors.accent} />
      <Text style={styles.label}>Close</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    minHeight: layout.minTouchTarget,
  },
  pressed: {
    opacity: 0.5,
  },
  label: {
    ...typography.body,
    color: colors.accent,
  },
});
