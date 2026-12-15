import { memo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { formatMeasurement, MEASUREMENTS, unitText } from '../../features/analysis/measurements';
import type { StrokeRacket, SwingResult } from '../../features/analysis/types';
import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { tabularNumbers, typography } from '../../theme/typography';

type StrokeMeasurementStripProps = {
  swing: SwingResult | null;
  racket: StrokeRacket | null;
  // Racket values are listed only when the session has racket data at all.
  hasRacketData: boolean;
};

// Short labels so a value and its name fit a small tile.
const SHORT_LABELS: Record<string, string> = {
  peak_wrist_speed: 'Wrist speed',
  elbow_at_impact: 'Elbow',
  min_knee_angle: 'Min knee',
  shoulder_hip_at_impact: 'Sep. at impact',
  max_shoulder_hip: 'Max separation',
  forward_swing: 'Forward swing',
  follow_through: 'Follow-through',
  racket_tip_drop: 'Tip below wrist',
  racket_rise: 'Racket rise',
};

// The selected stroke's measurements, as a row of small tiles that scrolls
// sideways so it never pushes the video off a small screen. Values come
// straight from the analysis; a missing one reads N/A.
export const StrokeMeasurementStrip = memo(function StrokeMeasurementStrip({
  swing,
  racket,
  hasRacketData,
}: StrokeMeasurementStripProps) {
  if (!swing) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>Choose a stroke to see its measurements.</Text>
      </View>
    );
  }

  const definitions = MEASUREMENTS.filter((definition) => hasRacketData || definition.group !== 'racket');

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityLabel={`Measurements for stroke ${swing.number}`}
    >
      {definitions.map((definition) => {
        const value = formatMeasurement(definition.read(swing, racket), definition);
        const label = SHORT_LABELS[definition.id] ?? definition.label;
        return (
          <View
            key={definition.id}
            style={styles.tile}
            accessible
            accessibilityLabel={`${definition.label}: ${value === null ? 'not available' : `${value} ${definition.unit}`}`}
          >
            <Text style={styles.label} numberOfLines={1}>
              {label}
            </Text>
            {value === null ? (
              <Text style={[styles.value, styles.missing]}>N/A</Text>
            ) : (
              <Text style={styles.value} numberOfLines={1}>
                {value}
                {definition.unit === '°' ? (
                  '°'
                ) : (
                  <Text style={styles.unit}>{unitText(definition.unit)}</Text>
                )}
              </Text>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  row: {
    gap: spacing.sm,
  },
  tile: {
    minWidth: 96,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
  },
  label: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  value: {
    ...typography.label,
    color: colors.textPrimary,
    ...tabularNumbers,
  },
  unit: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  missing: {
    color: colors.textTertiary,
  },
  empty: {
    minHeight: 58,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
  },
  emptyText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
