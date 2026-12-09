import Feather from '@expo/vector-icons/Feather';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

type EmptyStateProps = {
  message: string;
  title?: string;
  icon?: keyof typeof Feather.glyphMap;
  // `inline` is a compact row inside a section; `centered` fills an empty list.
  layout?: 'inline' | 'centered';
  // An optional action, e.g. a Button.
  action?: ReactNode;
};

// Explains why there is nothing to show and, where possible, what to do next.
export function EmptyState({ message, title, icon = 'inbox', layout = 'inline', action }: EmptyStateProps) {
  const isCentered = layout === 'centered';
  return (
    <View style={[styles.container, isCentered ? styles.centered : styles.inline]}>
      <View style={styles.icon}>
        <Feather name={icon} size={20} color={colors.textTertiary} />
      </View>
      <View style={[styles.text, isCentered && styles.textCentered]}>
        {title && <Text style={[styles.title, isCentered && styles.alignCenter]}>{title}</Text>}
        <Text style={[styles.message, isCentered && styles.alignCenter]}>{message}</Text>
      </View>
      {action && <View style={isCentered ? styles.actionCentered : undefined}>{action}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
    padding: spacing.xl,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  centered: {
    alignItems: 'center',
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
  },
  text: {
    flex: 1,
    gap: spacing.xs,
  },
  textCentered: {
    flex: 0,
    alignSelf: 'stretch',
  },
  alignCenter: {
    textAlign: 'center',
  },
  title: {
    ...typography.headline,
    color: colors.textPrimary,
  },
  message: {
    ...typography.subhead,
    color: colors.textSecondary,
  },
  actionCentered: {
    alignSelf: 'stretch',
  },
});
