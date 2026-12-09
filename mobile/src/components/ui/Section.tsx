import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

type SectionProps = {
  title?: string;
  // Right-aligned element in the header row, e.g. a "See all" button.
  accessory?: ReactNode;
  // A short note under the content (a caveat or explanation).
  footer?: string;
  children: ReactNode;
};

// A titled block of content. The title is announced as a header.
export function Section({ title, accessory, footer, children }: SectionProps) {
  return (
    <View style={styles.section}>
      {(title || accessory) && (
        <View style={styles.header}>
          {title && (
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
          )}
          {accessory}
        </View>
      )}
      {children}
      {footer && <Text style={styles.footer}>{footer}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  title: {
    ...typography.title3,
    flex: 1,
    color: colors.textPrimary,
  },
  footer: {
    ...typography.footnote,
    color: colors.textTertiary,
  },
});
