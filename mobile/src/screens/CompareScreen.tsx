import Feather from '@expo/vector-icons/Feather';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BackButton } from '../components/BackButton';
import { MetricComparisonCard } from '../components/MetricComparisonCard';
import { cameraViewLabel } from '../features/analysis/cameraViewPresentation';
import { SecondaryButton } from '../components/SecondaryButton';
import { formatSessionDate, strokeLabel } from '../features/sessions/formatSession';
import { compareSessions } from '../features/sessions/sessionsClient';
import type { FeedbackReference, SessionComparison, SessionSummary } from '../features/sessions/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type CompareScreenProps = {
  firstId: string;
  secondId: string;
  onBack: () => void;
};

const CAMERA_WARNINGS = new Set(['camera_angle', 'different_camera_view', 'different_distance']);

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; comparison: SessionComparison };

function SessionChip({ label, session }: { label: string; session: SessionSummary }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.chipLabel}>{label}</Text>
      <Text style={styles.chipDate}>{formatSessionDate(session.createdAt)}</Text>
      <Text style={styles.chipDetails}>
        {strokeLabel(session.strokeType)} · {session.swingCount} swings
      </Text>
      <Text style={styles.chipDetails}>
        {session.cameraView ? cameraViewLabel(session.cameraView) : 'View not estimated'}
      </Text>
    </View>
  );
}

function FeedbackChanges({ title, items }: { title: string; items: FeedbackReference[] }) {
  if (items.length === 0) {
    return null;
  }
  return (
    <View style={styles.feedbackGroup}>
      <Text style={styles.groupTitle}>{title}</Text>
      {items.map((item) => (
        <View key={item.id} style={styles.feedbackRow}>
          <View style={styles.dot} />
          <Text style={styles.feedbackText}>{item.title}</Text>
        </View>
      ))}
    </View>
  );
}

export function CompareScreen({ firstId, secondId, onBack }: CompareScreenProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    const result = await compareSessions(firstId, secondId);
    setState(
      result.status === 'success'
        ? { status: 'ready', comparison: result.data }
        : { status: 'error', message: result.message },
    );
  }, [firstId, secondId]);

  useEffect(() => {
    load();
  }, [load]);

  function renderBody() {
    if (state.status === 'loading') {
      return <ActivityIndicator color={colors.accent} style={styles.loader} />;
    }
    if (state.status === 'error') {
      return (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{state.message}</Text>
          <SecondaryButton label="Try Again" icon="refresh-cw" onPress={load} />
        </View>
      );
    }
    const { comparison } = state;
    const hasFeedbackChanges =
      comparison.feedbackOnlyInBaseline.length > 0 || comparison.feedbackOnlyInCurrent.length > 0;

    return (
      <>
        <View style={styles.chips}>
          <SessionChip label="Before" session={comparison.baseline} />
          <SessionChip label="After" session={comparison.current} />
        </View>

        {comparison.warnings.length > 0 && (
          <View style={styles.warnings}>
            {comparison.warnings.map((warning) => (
              <View key={warning.id} style={styles.warningRow}>
                <Feather
                  name={CAMERA_WARNINGS.has(warning.id) ? 'camera' : 'alert-triangle'}
                  size={16}
                  color={warning.id === 'camera_angle' ? colors.info : colors.caution}
                />
                <Text style={styles.warningText}>{warning.message}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Metrics</Text>
          <Text style={styles.sectionNote}>Median across strokes; ± is the spread between strokes.</Text>
          {comparison.metrics.map((metric) => (
            <MetricComparisonCard key={metric.metric} comparison={metric} />
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Feedback changes</Text>
          {hasFeedbackChanges ? (
            <View style={styles.feedbackCard}>
              <FeedbackChanges title="Only in the earlier session" items={comparison.feedbackOnlyInBaseline} />
              <FeedbackChanges title="Only in the later session" items={comparison.feedbackOnlyInCurrent} />
            </View>
          ) : (
            <Text style={styles.sectionNote}>Both sessions received the same feedback items.</Text>
          )}
        </View>
      </>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <BackButton onPress={onBack} accessibilityLabel="Back to session history" />
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>Comparison</Text>
        <Text style={styles.title} accessibilityRole="header">
          Before and after
        </Text>
        <Text style={styles.description}>
          Changes are described, not judged: the system does not yet know which values are better
          for you.
        </Text>
      </View>
      {renderBody()}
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
  chipLabel: {
    ...typography.eyebrow,
    fontSize: 11,
    color: colors.accent,
  },
  chipDate: {
    ...typography.label,
    fontSize: 14,
    color: colors.textPrimary,
  },
  chipDetails: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  warnings: {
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
  feedbackCard: {
    gap: spacing.lg,
    padding: spacing.lg,
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  feedbackGroup: {
    gap: spacing.sm,
  },
  groupTitle: {
    ...typography.eyebrow,
    color: colors.textTertiary,
  },
  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.textSecondary,
  },
  feedbackText: {
    ...typography.body,
    flex: 1,
    color: colors.textPrimary,
  },
});
