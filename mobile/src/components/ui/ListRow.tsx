import Feather from '@expo/vector-icons/Feather';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { tabularNumbers, typography } from '../../theme/typography';

type ListRowProps = {
  title: string;
  subtitle?: string;
  // Trailing value, e.g. a measurement; shown in tabular numbers.
  value?: string;
  icon?: keyof typeof Feather.glyphMap;
  iconColor?: string;
  // Replaces the trailing value / chevron with a custom element.
  accessory?: ReactNode;
  // Set when the accessory is a control (a switch): the row is then not read as
  // one element, so VoiceOver can reach the control.
  hasInteractiveAccessory?: boolean;
  // Makes the row a button with a chevron.
  onPress?: () => void;
  destructive?: boolean;
  accessibilityLabel?: string;
};

// One row inside a ListGroup. Static rows show a label and value; rows with
// onPress navigate or act and show a chevron.
export function ListRow({
  title,
  subtitle,
  value,
  icon,
  iconColor = colors.accent,
  accessory,
  hasInteractiveAccessory = false,
  onPress,
  destructive = false,
  accessibilityLabel,
}: ListRowProps) {
  const content = (
    <>
      {icon && (
        <View style={styles.icon}>
          <Feather name={icon} size={18} color={destructive ? colors.danger : iconColor} />
        </View>
      )}
      <View style={styles.text}>
        <Text style={[styles.title, destructive && styles.destructive]}>{title}</Text>
        {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      </View>
      {accessory ?? (value !== undefined && <Text style={styles.value}>{value}</Text>)}
      {onPress && !accessory && <Feather name="chevron-right" size={18} color={colors.textTertiary} />}
    </>
  );

  if (!onPress) {
    return (
      <View style={styles.row} accessible={!hasInteractiveAccessory} accessibilityLabel={accessibilityLabel}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: layout.minTouchTarget + spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  pressed: {
    backgroundColor: colors.surfacePressed,
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 30,
    height: 30,
    borderRadius: radius.xs,
    backgroundColor: colors.surfaceRaised,
  },
  text: {
    flex: 1,
    gap: spacing.xxs,
  },
  title: {
    ...typography.body,
    color: colors.textPrimary,
  },
  destructive: {
    color: colors.danger,
  },
  subtitle: {
    ...typography.footnote,
    color: colors.textSecondary,
  },
  value: {
    ...typography.body,
    ...tabularNumbers,
    color: colors.textSecondary,
  },
});
