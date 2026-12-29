import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { GROUP_TITLES, groupFeedback } from '../features/analysis/feedbackPresentation';
import type { AnalysisResult, FeedbackItem } from '../features/analysis/types';
import { feedbackTarget, type ReplayTarget } from '../features/replay/feedbackTarget';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { FeedbackCard } from './FeedbackCard';
import { EmptyState } from './ui';

type FeedbackSectionProps = {
  result: AnalysisResult;
  onOpenReplay: ((target: ReplayTarget) => void) | null;
  // Optional so a result from an older server (or state kept across a reload)
  // still renders.
  feedback: FeedbackItem[] | undefined;
};

export function FeedbackSection({ result, feedback, onOpenReplay }: FeedbackSectionProps) {
  const groups = useMemo(() => groupFeedback(feedback ?? []), [feedback]);

  if (groups.length === 0) {
    return (
      <EmptyState
        icon="message-square"
        message="No feedback is available for this analysis. The measurements below are still valid."
      />
    );
  }

  return (
    <View style={styles.container}>
      {groups.map(({ group, items }) => (
        <View key={group} style={styles.group}>
          <Text style={styles.groupTitle} accessibilityRole="header">
            {GROUP_TITLES[group]}
          </Text>
          {items.map((item) => (
            <FeedbackCard
              key={item.id}
              item={item}
              group={group}
              replayTarget={feedbackTarget(result, item)}
              onOpenReplay={onOpenReplay}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xl,
  },
  group: {
    gap: spacing.md,
  },
  groupTitle: {
    ...typography.eyebrow,
    color: colors.textSecondary,
  },
});
