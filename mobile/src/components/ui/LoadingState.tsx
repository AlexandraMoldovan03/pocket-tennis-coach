import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

type LoadingStateProps = {
  // Says what is loading; announced politely by VoiceOver.
  message?: string;
};

// An indeterminate wait. It never shows a percentage it does not know.
export function LoadingState({ message }: LoadingStateProps) {
  return (
    <View style={styles.container} accessibilityLiveRegion="polite" accessible accessibilityLabel={message ?? 'Loading'}>
      <ActivityIndicator color={colors.accent} />
      {message && <Text style={styles.message}>{message}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xxl,
  },
  message: {
    ...typography.subhead,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
