import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type StatTileProps = {
  label: string;
  value: string | null;
  unit?: string;
};

// One measurement. Missing values are shown as unavailable instead of being
// estimated. Values use tabular numbers so tiles in a row line up.
export function StatTile({ label, value, unit }: StatTileProps) {
  const isDegrees = unit === '°';
  return (
    <View
      style={styles.tile}
      accessible
      accessibilityLabel={`${label}: ${value === null ? 'not available' : `${value}${isDegrees ? ' degrees' : unit ? ` ${unit}` : ''}`}`}
    >
      <Text style={styles.label} numberOfLines={2}>
        {label}
      </Text>
      <Text style={[styles.value, value === null && styles.valueMissing]} numberOfLines={1}>
        {value ?? 'N/A'}
        {value !== null && unit && (
          <Text style={isDegrees ? undefined : styles.unit}>{isDegrees ? unit : ` ${unit}`}</Text>
        )}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    // Tiles in a row share one height; the value sits at the bottom so values
    // line up even when one label wraps to two lines.
    justifyContent: 'space-between',
    gap: spacing.xs,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
  },
  label: {
    ...typography.footnote,
    color: colors.textSecondary,
  },
  value: {
    ...typography.metric,
    color: colors.textPrimary,
  },
  valueMissing: {
    color: colors.textTertiary,
  },
  unit: {
    ...typography.metricUnit,
    color: colors.textSecondary,
  },
});
