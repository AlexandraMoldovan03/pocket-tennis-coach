import Feather from '@expo/vector-icons/Feather';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { GROUP_TITLES, groupFeedback } from '../features/analysis/feedbackPresentation';
import type { FeedbackItem } from '../features/analysis/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { FeedbackCard } from './FeedbackCard';

type FeedbackSectionProps = {
  // Optional so a result from an older server (or state kept across a reload)
  // still renders.
  feedback: FeedbackItem[] | undefined;
};

export function FeedbackSection({ feedback }: FeedbackSectionProps) {
  const groups = useMemo(() => groupFeedback(feedback ?? []), [feedback]);

  if (groups.length === 0) {
    return (
      <View style={styles.emptyCard}>
        <Feather name="message-square" size={22} color={colors.textTertiary} />
        <Text style={styles.emptyText}>
          No feedback is available for this analysis. The measurements below are still valid.
        </Text>
      </View>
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
            <FeedbackCard key={item.id} item={item} group={group} />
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
  emptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.xl,
    borderColor: colors.border,
    borderStyle: 'dashed',
    borderWidth: 1.5,
    borderRadius: radius.lg,
  },
  emptyText: {
    ...typography.caption,
    flex: 1,
    color: colors.textSecondary,
  },
});
