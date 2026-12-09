import Feather from '@expo/vector-icons/Feather';
import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '../theme/colors';
import { layout, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type BackButtonProps = {
  onPress: () => void;
  accessibilityLabel: string;
};

// iOS-style back control: accent chevron and label, no container.
export function BackButton({ onPress, accessibilityLabel }: BackButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={spacing.sm}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Feather name="chevron-left" size={26} color={colors.accent} />
      <Text style={styles.label}>Back</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    minHeight: layout.minTouchTarget,
    // Optically aligns the chevron with the screen's content edge.
    marginLeft: -spacing.sm,
    paddingRight: spacing.sm,
  },
  pressed: {
    opacity: 0.5,
  },
  label: {
    ...typography.body,
    color: colors.accent,
  },
});
