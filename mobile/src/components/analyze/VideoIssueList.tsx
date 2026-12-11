import Feather from '@expo/vector-icons/Feather';
import { StyleSheet, Text, View } from 'react-native';

import type { VideoIssue } from '../../features/video/videoValidation';
import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

// Problems found in the chosen video: errors block the analysis, warnings do not.
export function VideoIssueList({ issues }: { issues: VideoIssue[] }) {
  if (issues.length === 0) {
    return null;
  }
  return (
    <View style={styles.list}>
      {issues.map((issue) => {
        const isError = issue.severity === 'error';
        const tint = isError ? colors.danger : colors.caution;
        return (
          <View
            key={issue.id}
            style={[styles.issue, { backgroundColor: isError ? colors.dangerSoft : colors.cautionSoft }]}
            accessible
            accessibilityRole={isError ? 'alert' : undefined}
            accessibilityLabel={`${issue.title}. ${issue.message}`}
          >
            <Feather name={isError ? 'x-circle' : 'alert-triangle'} size={18} color={tint} style={styles.icon} />
            <View style={styles.text}>
              <Text style={[styles.title, { color: tint }]}>{issue.title}</Text>
              <Text style={styles.message}>{issue.message}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing.sm,
  },
  issue: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.md,
  },
  icon: {
    marginTop: 1,
  },
  text: {
    flex: 1,
    gap: spacing.xxs,
  },
  title: {
    ...typography.headline,
  },
  message: {
    ...typography.subhead,
    color: colors.textSecondary,
  },
});
