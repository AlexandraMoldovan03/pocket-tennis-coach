import Feather from '@expo/vector-icons/Feather';
import { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BASIS_LABELS, evidenceRows, type FeedbackGroup } from '../features/analysis/feedbackPresentation';
import type { FeedbackItem } from '../features/analysis/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { DrillPanel } from './DrillPanel';

type FeedbackCardProps = {
  item: FeedbackItem;
  group: FeedbackGroup;
};

const GROUP_ICONS: Record<FeedbackGroup, keyof typeof Feather.glyphMap> = {
  strength: 'check-circle',
  improvement: 'trending-up',
  limitation: 'info',
  observation: 'eye',
};

const GROUP_COLORS: Record<FeedbackGroup, string> = {
  strength: colors.accent,
  improvement: colors.caution,
  limitation: colors.info,
  observation: colors.textSecondary,
};

const BASIS_STYLES = {
  within_session: { color: colors.accent, background: colors.accentSoft, icon: 'bar-chart-2' },
  heuristic_threshold: { color: colors.caution, background: colors.cautionSoft, icon: 'alert-triangle' },
  measurement_quality: { color: colors.info, background: colors.infoSoft, icon: 'camera' },
} as const;

function FeedbackCardComponent({ item, group }: FeedbackCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const rows = evidenceRows(item.evidence);
  const basis = BASIS_STYLES[item.basis];

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Feather name={GROUP_ICONS[group]} size={20} color={GROUP_COLORS[group]} />
        <Text style={styles.title}>{item.title}</Text>
      </View>

      <View style={[styles.basis, { backgroundColor: basis.background }]}>
        <Feather name={basis.icon} size={12} color={basis.color} />
        <Text style={[styles.basisLabel, { color: basis.color }]}>{BASIS_LABELS[item.basis]}</Text>
      </View>

      <Text style={styles.message}>{item.message}</Text>

      {item.drill && <DrillPanel drill={item.drill} />}

      {rows.length > 0 && (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: isExpanded }}
            accessibilityLabel={isExpanded ? 'Hide supporting metrics' : 'Show supporting metrics'}
            onPress={() => setIsExpanded((value) => !value)}
            hitSlop={spacing.sm}
            style={styles.toggle}
          >
            <Text style={styles.toggleLabel}>{isExpanded ? 'Hide evidence' : 'Show evidence'}</Text>
            <Feather name={isExpanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textSecondary} />
          </Pressable>
          {isExpanded && (
            <View style={styles.evidence}>
              {rows.map((row, index) => (
                <View key={`${row.label}-${index}`} style={styles.row}>
                  <Text style={styles.rowLabel}>{row.label}</Text>
                  <Text style={styles.rowValue}>{row.value}</Text>
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </View>
  );
}

export const FeedbackCard = memo(FeedbackCardComponent);

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.label,
    flex: 1,
    color: colors.textPrimary,
  },
  basis: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  basisLabel: {
    ...typography.caption,
    fontSize: 12,
    fontWeight: '700',
  },
  message: {
    ...typography.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.textSecondary,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    minHeight: 32,
  },
  toggleLabel: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  evidence: {
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  rowLabel: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  rowValue: {
    ...typography.caption,
    flexShrink: 1,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'right',
  },
});
