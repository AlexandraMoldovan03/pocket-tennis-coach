import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { useRef } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '../../theme/colors';
import { motion } from '../../theme/motion';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { useReduceMotion } from './useReduceMotion';

export type ButtonVariant = 'primary' | 'secondary' | 'plain' | 'destructive';

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: keyof typeof Feather.glyphMap;
  // Primary buttons put the icon after the label (a forward action); the others before it.
  iconPosition?: 'leading' | 'trailing';
  disabled?: boolean;
  // Shows a spinner and blocks presses while an action is running.
  loading?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
};

type VariantStyle = { container: ViewStyle; pressed: ViewStyle; text: string; minHeight: number };

const VARIANTS: Record<ButtonVariant, VariantStyle> = {
  primary: {
    container: { backgroundColor: colors.accent },
    pressed: { backgroundColor: colors.accentPressed },
    text: colors.onAccent,
    minHeight: 56,
  },
  secondary: {
    container: { backgroundColor: colors.surfaceRaised },
    pressed: { backgroundColor: colors.surfacePressed },
    text: colors.textPrimary,
    minHeight: 52,
  },
  plain: {
    container: { backgroundColor: 'transparent' },
    pressed: { backgroundColor: colors.surface },
    text: colors.accent,
    minHeight: 44,
  },
  destructive: {
    container: { backgroundColor: colors.dangerSoft },
    pressed: { backgroundColor: colors.surfacePressed },
    text: colors.danger,
    minHeight: 52,
  },
};

// One button for the whole app. `primary` keeps the old PrimaryButton look and
// feel (accent fill, light haptic, press scale); `secondary` keeps the old
// SecondaryButton (raised surface, leading icon).
export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  iconPosition = variant === 'primary' ? 'trailing' : 'leading',
  disabled = false,
  loading = false,
  accessibilityLabel,
  accessibilityHint,
  style,
}: ButtonProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const reduceMotion = useReduceMotion();
  const look = VARIANTS[variant];
  const isInactive = disabled || loading;

  function animateScale(toValue: number) {
    if (reduceMotion) {
      return;
    }
    Animated.spring(scale, { toValue, speed: 40, bounciness: 0, useNativeDriver: true }).start();
  }

  function handlePressIn() {
    if (variant === 'primary' || variant === 'destructive') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    if (variant === 'primary') {
      animateScale(motion.pressedScale);
    }
  }

  const iconElement =
    icon && !loading ? <Feather name={icon} size={variant === 'primary' ? 20 : 18} color={look.text} /> : null;

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: isInactive, busy: loading }}
        disabled={isInactive}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={() => animateScale(1)}
        style={({ pressed }) => [
          styles.button,
          { minHeight: look.minHeight },
          look.container,
          pressed && look.pressed,
          disabled && styles.disabled,
        ]}
      >
        {loading && <ActivityIndicator color={look.text} />}
        {iconPosition === 'leading' && iconElement}
        <Text style={[styles.label, { color: look.text }]}>{label}</Text>
        {iconPosition === 'trailing' && iconElement}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.md,
  },
  disabled: {
    opacity: 0.4,
  },
  label: {
    ...typography.headline,
  },
});
