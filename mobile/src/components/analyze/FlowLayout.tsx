import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { BackButton } from '../BackButton';

export const ANALYZE_STEPS = ['Prepare', 'Choose video', 'Review', 'Analyze'] as const;

type FlowLayoutProps = {
  // 1-based position in ANALYZE_STEPS.
  step: number;
  onBack?: () => void;
  // Leaves the whole flow.
  onCancel?: () => void;
  children: ReactNode;
  // Pinned under the scrolling content, so the main action is always reachable.
  footer?: ReactNode;
};

// The frame shared by the four Analyze steps: navigation actions, the step
// indicator, scrolling content and a pinned footer.
export function FlowLayout({ step, onBack, onCancel, children, footer }: FlowLayoutProps) {
  const title = ANALYZE_STEPS[step - 1];
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.actions}>
          {onBack ? <BackButton onPress={onBack} accessibilityLabel="Back to the previous step" /> : <View />}
          {onCancel && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel analysis"
              onPress={onCancel}
              hitSlop={spacing.sm}
              style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}
            >
              <Text style={styles.cancelLabel}>Cancel</Text>
            </Pressable>
          )}
        </View>
        <View
          accessible
          accessibilityLabel={`Step ${step} of ${ANALYZE_STEPS.length}: ${title}`}
          style={styles.indicator}
        >
          <View style={styles.bars}>
            {ANALYZE_STEPS.map((name, index) => (
              <View key={name} style={[styles.bar, index < step && styles.barDone]} />
            ))}
          </View>
          <Text style={styles.stepLabel}>
            Step {step} of {ANALYZE_STEPS.length} · {title}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>

      {footer && <View style={styles.footer}>{footer}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    gap: spacing.sm,
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.xs,
    paddingBottom: spacing.md,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: layout.minTouchTarget,
  },
  cancel: {
    justifyContent: 'center',
    minHeight: layout.minTouchTarget,
  },
  pressed: {
    opacity: 0.5,
  },
  cancelLabel: {
    ...typography.body,
    color: colors.accent,
  },
  indicator: {
    gap: spacing.sm,
  },
  bars: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  bar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.surfaceRaised,
  },
  barDone: {
    backgroundColor: colors.accent,
  },
  stepLabel: {
    ...typography.footnote,
    color: colors.textSecondary,
  },
  content: {
    gap: spacing.xl,
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
  },
  footer: {
    gap: spacing.sm,
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    borderTopWidth: layout.hairline,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
});
