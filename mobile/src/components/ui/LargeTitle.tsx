import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

type LargeTitleProps = {
  title: ReactNode;
  // Short context above the title, e.g. "Forehand analysis".
  eyebrow?: string;
  subtitle?: ReactNode;
};

// The page title block at the top of a screen. The title is announced as a header.
export function LargeTitle({ title, eyebrow, subtitle }: LargeTitleProps) {
  return (
    <View style={styles.container}>
      {eyebrow && <Text style={styles.eyebrow}>{eyebrow}</Text>}
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {subtitle !== undefined && subtitle !== null && <Text style={styles.subtitle}>{subtitle}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  eyebrow: {
    ...typography.eyebrow,
    color: colors.accent,
  },
  title: {
    ...typography.largeTitle,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.callout,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
});
