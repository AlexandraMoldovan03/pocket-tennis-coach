import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type StatTileProps = {
  label: string;
  value: string | null;
  unit?: string;
};

// Missing values are shown as unavailable instead of being estimated.
export function StatTile({ label, value, unit }: StatTileProps) {
  return (
    <View style={styles.tile}>
      <Text style={styles.label} numberOfLines={2}>
        {label}
      </Text>
      <Text style={[styles.value, value === null && styles.valueMissing]} numberOfLines={1}>
        {value ?? 'N/A'}
        {value !== null && unit && (
          <Text style={unit === '°' ? undefined : styles.unit}>{unit === '°' ? unit : ` ${unit}`}</Text>
        )}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    gap: spacing.xs,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  label: {
    ...typography.eyebrow,
    color: colors.textTertiary,
  },
  value: {
    ...typography.title,
    color: colors.textPrimary,
  },
  valueMissing: {
    color: colors.textTertiary,
  },
  unit: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
