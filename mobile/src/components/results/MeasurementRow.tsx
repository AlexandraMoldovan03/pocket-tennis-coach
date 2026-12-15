import { StyleSheet, Text, View } from 'react-native';

import { formatMeasurement, unitText, type MeasurementSummary } from '../../features/analysis/measurements';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { tabularNumbers, typography } from '../../theme/typography';

type MeasurementRowProps = {
  summary: MeasurementSummary;
  strokeCount: number;
};

// One measurement across the session: median, lowest–highest range, how many
// strokes it was measured on, and each stroke as a dot on that range. There is
// no target band: no reference range for these values has been validated.
export function MeasurementRow({ summary, strokeCount }: MeasurementRowProps) {
  const { definition, median, min, max, measuredCount, values } = summary;
  const unit = unitText(definition.unit);
  const medianText = formatMeasurement(median, definition);
  const range =
    min !== null && max !== null && measuredCount > 1
      ? `${formatMeasurement(min, definition)} to ${formatMeasurement(max, definition)}${unit}`
      : null;
  const span = min !== null && max !== null ? max - min : 0;
  const measured = values.filter((item) => item.value !== null);

  return (
    <View style={styles.row}>
      <View
        style={styles.header}
        accessible
        accessibilityLabel={`${definition.label}: ${
          medianText === null ? 'not available' : `median ${medianText}${unit}`
        }${range ? `, range ${range}` : ''}, measured on ${measuredCount} of ${strokeCount} strokes`}
      >
        <View style={styles.labels}>
          <Text style={styles.label}>{definition.label}</Text>
          <Text style={styles.meta}>
            {measuredCount === 0
              ? 'Not measured on any stroke'
              : measuredCount === strokeCount
                ? `${strokeCount === 1 ? 'Your one stroke' : `All ${strokeCount} strokes`}`
                : `${measuredCount} of ${strokeCount} strokes`}
            {range ? ` · range ${range}` : ''}
          </Text>
        </View>
        <View style={styles.valueColumn}>
          <Text style={[styles.value, medianText === null && styles.valueMissing]}>
            {medianText ?? 'N/A'}
            {medianText !== null && <Text style={definition.unit === '°' ? undefined : styles.unit}>{unit}</Text>}
          </Text>
          {medianText !== null && measuredCount > 1 && <Text style={styles.valueCaption}>median</Text>}
        </View>
      </View>

      {measured.length > 1 && span > 0 && (
        <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={styles.line} />
          {measured.map((item) => (
            <View
              key={item.number}
              style={[styles.dot, { left: `${(((item.value as number) - (min as number)) / span) * 100}%` }]}
            />
          ))}
        </View>
      )}

      <Text style={styles.explanation}>{definition.explanation}</Text>
    </View>
  );
}

const DOT = 8;

const styles = StyleSheet.create({
  row: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  labels: {
    flex: 1,
    gap: spacing.xxs,
  },
  label: {
    ...typography.subhead,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  meta: {
    ...typography.footnote,
    ...tabularNumbers,
    color: colors.textSecondary,
  },
  valueColumn: {
    alignItems: 'flex-end',
  },
  valueCaption: {
    ...typography.caption1,
    color: colors.textTertiary,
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
  // The dots sit inside the track's padding so the end dots are not clipped.
  track: {
    height: DOT,
    marginHorizontal: DOT / 2,
    justifyContent: 'center',
  },
  line: {
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.borderStrong,
  },
  dot: {
    position: 'absolute',
    width: DOT,
    height: DOT,
    marginLeft: -DOT / 2,
    borderRadius: DOT / 2,
    backgroundColor: colors.textSecondary,
    opacity: 0.7,
  },
  explanation: {
    ...typography.footnote,
    color: colors.textTertiary,
  },
});
