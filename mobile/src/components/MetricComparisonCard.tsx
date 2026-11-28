import Feather from '@expo/vector-icons/Feather';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { formatChange, formatMetricValue } from '../features/sessions/formatSession';
import type { MetricComparison, MetricStats } from '../features/sessions/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type MetricComparisonCardProps = {
  comparison: MetricComparison;
};

function Column({ label, stats, unit }: { label: string; stats: MetricStats; unit: string }) {
  return (
    <View style={styles.column}>
      <Text style={styles.columnLabel}>{label}</Text>
      <Text style={[styles.value, stats.median === null && styles.valueMissing]}>
        {formatMetricValue(stats.median, unit)}
      </Text>
      <Text style={styles.spread}>
        {stats.strokes === 0
          ? 'Not measured'
          : stats.std === null
            ? `${stats.strokes} stroke`
            : `±${formatMetricValue(stats.std, unit)} · ${stats.strokes} strokes`}
      </Text>
    </View>
  );
}

// The change is shown in a neutral colour: whether a higher or lower value is
// better depends on context the system has not validated.
export const MetricComparisonCard = memo(function MetricComparisonCard({ comparison }: MetricComparisonCardProps) {
  const { label, unit, baseline, current, medianChange, stdChange } = comparison;
  const icon = medianChange === null || Math.round(medianChange * 10) === 0
    ? 'minus'
    : medianChange > 0 ? 'arrow-up-right' : 'arrow-down-right';

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>{label}</Text>
        <View style={styles.changePill}>
          <Feather name={icon} size={14} color={colors.textPrimary} />
          <Text style={styles.changeText}>{formatChange(medianChange, unit)}</Text>
        </View>
      </View>
      <View style={styles.columns}>
        <Column label="Before" stats={baseline} unit={unit} />
        <Feather name="arrow-right" size={18} color={colors.textTertiary} />
        <Column label="After" stats={current} unit={unit} />
      </View>
      {stdChange !== null && Math.round(stdChange * 10) !== 0 && (
        <Text style={styles.consistency}>
          {stdChange < 0 ? 'More consistent' : 'Less consistent'}: spread changed by{' '}
          {formatChange(stdChange, unit)}.
        </Text>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  title: {
    ...typography.label,
    fontSize: 16,
    flex: 1,
    color: colors.textPrimary,
  },
  changePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  changeText: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  columns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  column: {
    flex: 1,
    gap: 2,
  },
  columnLabel: {
    ...typography.eyebrow,
    fontSize: 11,
    color: colors.textTertiary,
  },
  value: {
    ...typography.title,
    color: colors.textPrimary,
  },
  valueMissing: {
    color: colors.textTertiary,
  },
  spread: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  consistency: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
