import Feather from '@expo/vector-icons/Feather';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BackButton } from '../components/BackButton';
import { ReferenceCurveChart } from '../components/ReferenceCurveChart';
import { SecondaryButton } from '../components/SecondaryButton';
import { formatChange, formatMetricValue, formatSessionDate, strokeLabel } from '../features/sessions/formatSession';
import { compareWithReference } from '../features/sessions/sessionsClient';
import type { ReferenceComparison } from '../features/sessions/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type ReferenceCompareScreenProps = {
  sessionId: string;
  referenceId: string;
  onBack: () => void;
};

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; comparison: ReferenceComparison };

const CAMERA_WARNINGS = new Set(['camera_angle', 'different_camera_view', 'different_distance']);
const INFO_WARNINGS = new Set(['camera_angle', 'same_hand']);

function seconds(ms: number | null): string {
  return ms === null ? '–' : `${(ms / 1000).toFixed(2)} s`;
}

function Body({ comparison }: { comparison: ReferenceComparison }) {
  const labels = Object.fromEntries(
    comparison.channels.map((channel) => [channel.channel, { label: channel.label, unit: channel.unit }]),
  );
  const maxDeviation = Math.max(...comparison.strokes.map((stroke) => stroke.deviationDeg), 1);

  return (
    <>
      <View style={styles.chips}>
        <View style={styles.chip}>
          <Text style={styles.chipLabel}>You</Text>
          <Text style={styles.chipTitle}>{formatSessionDate(comparison.session.createdAt)}</Text>
          <Text style={styles.chipDetails}>
            {strokeLabel(comparison.session.strokeType)} · {comparison.session.swingCount} swings
          </Text>
        </View>
        <View style={[styles.chip, styles.chipReference]}>
          <Text style={[styles.chipLabel, styles.chipLabelReference]}>Reference</Text>
          <Text style={styles.chipTitle}>{comparison.reference.referenceLabel ?? 'Reference'}</Text>
          <Text style={styles.chipDetails}>
            {strokeLabel(comparison.reference.strokeType)} · {comparison.reference.swingCount} swings
          </Text>
        </View>
      </View>

      <View style={styles.box}>
        {comparison.warnings.map((warning) => (
          <View key={warning.id} style={styles.warningRow}>
            <Feather
              name={CAMERA_WARNINGS.has(warning.id) ? 'camera' : warning.id === 'same_hand' ? 'info' : 'alert-triangle'}
              size={16}
              color={INFO_WARNINGS.has(warning.id) ? colors.info : colors.caution}
            />
            <Text style={styles.warningText}>{warning.message}</Text>
          </View>
        ))}
      </View>

      <View style={styles.summary}>
        <Text style={styles.summaryValue}>
          {comparison.deviationDegMedian === null ? '–' : `${comparison.deviationDegMedian.toFixed(1)}°`}
        </Text>
        <Text style={styles.summaryLabel}>
          Typical angle difference along the stroke (median of your {comparison.strokes.length} strokes).
        </Text>
        <Text style={styles.summaryNote}>
          Closest to the reference: your stroke {comparison.closestStroke}. Reference template: stroke{' '}
          {comparison.referenceStroke}, its most typical one.
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Main differences</Text>
        {comparison.differences.map((item) => (
          <View key={item.channel} style={styles.differenceRow}>
            <View style={styles.dot} />
            <Text style={styles.differenceText}>{item.message}</Text>
          </View>
        ))}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Movement over the stroke</Text>
        <Text style={styles.sectionNote}>
          Your closest stroke, stretched or compressed in time to line up with the reference.
        </Text>
        <ReferenceCurveChart curve={comparison.alignedCurve} labels={labels} />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Key values</Text>
        <View style={styles.table}>
          {comparison.channels.map((channel) => (
            <View key={channel.channel} style={styles.tableRow}>
              <View style={styles.tableLabel}>
                <Text style={styles.rowTitle}>{channel.label}</Text>
                <Text style={styles.rowMoment}>{channel.moment}</Text>
              </View>
              <View style={styles.tableValues}>
                <Text style={styles.rowValue}>
                  {formatMetricValue(channel.userValue, channel.unit)}
                  <Text style={styles.rowVs}> vs </Text>
                  {formatMetricValue(channel.referenceValue, channel.unit)}
                </Text>
                <Text style={styles.rowChange}>{formatChange(channel.difference, channel.unit)}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Timing</Text>
        <View style={styles.table}>
          <View style={styles.tableRow}>
            <Text style={[styles.rowTitle, styles.tableLabel]}>Forward swing</Text>
            <Text style={styles.rowValue}>
              {seconds(comparison.timing.userForwardSwingMs)}
              <Text style={styles.rowVs}> vs </Text>
              {seconds(comparison.timing.referenceForwardSwingMs)}
            </Text>
          </View>
          <View style={styles.tableRow}>
            <Text style={[styles.rowTitle, styles.tableLabel]}>Follow-through</Text>
            <Text style={styles.rowValue}>
              {seconds(comparison.timing.userFollowThroughMs)}
              <Text style={styles.rowVs}> vs </Text>
              {seconds(comparison.timing.referenceFollowThroughMs)}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Each of your strokes</Text>
        <Text style={styles.sectionNote}>Typical angle difference from the reference; shorter is closer.</Text>
        <View style={styles.table}>
          {comparison.strokes.map((stroke) => (
            <View key={stroke.number} style={styles.barRow}>
              <Text style={styles.barLabel}>#{stroke.number}</Text>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.bar,
                    { width: `${(stroke.deviationDeg / maxDeviation) * 100}%` },
                    stroke.number === comparison.closestStroke && styles.barClosest,
                  ]}
                />
              </View>
              <Text style={styles.barValue}>{stroke.deviationDeg.toFixed(1)}°</Text>
            </View>
          ))}
        </View>
      </View>
    </>
  );
}

export function ReferenceCompareScreen({ sessionId, referenceId, onBack }: ReferenceCompareScreenProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    const result = await compareWithReference(sessionId, referenceId);
    setState(
      result.status === 'success'
        ? { status: 'ready', comparison: result.data }
        : { status: 'error', message: result.message },
    );
  }, [sessionId, referenceId]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <BackButton onPress={onBack} accessibilityLabel="Back to reference list" />
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>Reference comparison</Text>
        <Text style={styles.title} accessibilityRole="header">
          You and the reference
        </Text>
        <Text style={styles.description}>
          Strokes are aligned movement phase by phase, with impact matched to impact. Differences are
          described, not judged: the reference is not necessarily right for you.
        </Text>
      </View>
      {state.status === 'loading' && <ActivityIndicator color={colors.accent} style={styles.loader} />}
      {state.status === 'error' && (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{state.message}</Text>
          <SecondaryButton label="Try Again" icon="refresh-cw" onPress={load} />
        </View>
      )}
      {state.status === 'ready' && <Body comparison={state.comparison} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
  },
  hero: {
    gap: spacing.sm,
  },
  eyebrow: {
    ...typography.eyebrow,
    color: colors.accent,
  },
  title: {
    ...typography.display,
    fontSize: 32,
    lineHeight: 38,
    color: colors.textPrimary,
  },
  description: {
    ...typography.body,
    color: colors.textSecondary,
  },
  loader: {
    marginTop: spacing.xxl,
  },
  errorCard: {
    gap: spacing.lg,
    padding: spacing.xl,
    borderColor: colors.border,
    borderStyle: 'dashed',
    borderWidth: 1.5,
    borderRadius: radius.lg,
  },
  errorText: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  chips: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  chip: {
    flex: 1,
    gap: 2,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  chipReference: {
    borderColor: colors.info,
  },
  chipLabel: {
    ...typography.eyebrow,
    fontSize: 11,
    color: colors.accent,
  },
  chipLabelReference: {
    color: colors.info,
  },
  chipTitle: {
    ...typography.label,
    fontSize: 14,
    color: colors.textPrimary,
  },
  chipDetails: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  box: {
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  warningRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  warningText: {
    ...typography.caption,
    flex: 1,
    color: colors.textSecondary,
  },
  summary: {
    gap: spacing.sm,
    padding: spacing.lg,
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  summaryValue: {
    ...typography.display,
    fontSize: 40,
    lineHeight: 46,
    color: colors.textPrimary,
  },
  summaryLabel: {
    ...typography.body,
    color: colors.textSecondary,
  },
  summaryNote: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.title,
    color: colors.textPrimary,
  },
  sectionNote: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  differenceRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  dot: {
    width: 6,
    height: 6,
    marginTop: 8,
    borderRadius: 3,
    backgroundColor: colors.textSecondary,
  },
  differenceText: {
    ...typography.body,
    flex: 1,
    color: colors.textPrimary,
  },
  table: {
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  tableLabel: {
    flex: 1,
    gap: 2,
  },
  tableValues: {
    alignItems: 'flex-end',
    gap: 2,
  },
  rowTitle: {
    ...typography.label,
    color: colors.textPrimary,
  },
  rowMoment: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  rowValue: {
    ...typography.label,
    color: colors.textPrimary,
  },
  rowVs: {
    color: colors.textTertiary,
    fontWeight: '400',
  },
  rowChange: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  barLabel: {
    ...typography.caption,
    width: 30,
    color: colors.textSecondary,
  },
  barTrack: {
    flex: 1,
    height: 8,
    backgroundColor: colors.surface,
    borderRadius: 4,
    overflow: 'hidden',
  },
  bar: {
    height: 8,
    backgroundColor: colors.textTertiary,
    borderRadius: 4,
  },
  barClosest: {
    backgroundColor: colors.accent,
  },
  barValue: {
    ...typography.caption,
    width: 44,
    textAlign: 'right',
    color: colors.textSecondary,
  },
});
