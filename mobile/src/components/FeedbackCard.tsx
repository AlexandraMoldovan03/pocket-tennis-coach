import Feather from '@expo/vector-icons/Feather';
import { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  BASIS_LABELS,
  GROUP_STATUS,
  evidenceRows,
  relatedMeasurement,
  type FeedbackGroup,
} from '../features/analysis/feedbackPresentation';
import type { FeedbackItem } from '../features/analysis/types';
import type { ReplayTarget } from '../features/replay/feedbackTarget';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { tabularNumbers, typography } from '../theme/typography';
import { DrillPanel } from './DrillPanel';
import { Button, StatusBadge, type StatusTone } from './ui';

type FeedbackCardProps = {
  item: FeedbackItem;
  group: FeedbackGroup;
  // The stroke that shows this best; null when there is none or no clip to play.
  replayTarget: ReplayTarget | null;
  onOpenReplay: ((target: ReplayTarget) => void) | null;
};

const GROUP_ICONS: Record<FeedbackGroup, keyof typeof Feather.glyphMap> = {
  strength: 'check-circle',
  improvement: 'trending-up',
  limitation: 'info',
  observation: 'eye',
};

const GROUP_COLORS: Record<FeedbackGroup, string> = {
  strength: colors.strength,
  improvement: colors.improvement,
  limitation: colors.limitation,
  observation: colors.textSecondary,
};

const GROUP_TONES: Record<FeedbackGroup, StatusTone> = {
  strength: 'strength',
  improvement: 'improvement',
  limitation: 'limitation',
  observation: 'neutral',
};

const BASIS_STYLES: Record<FeedbackItem['basis'], { tone: StatusTone; icon: keyof typeof Feather.glyphMap }> = {
  within_session: { tone: 'neutral', icon: 'bar-chart-2' },
  heuristic_threshold: { tone: 'caution', icon: 'alert-triangle' },
  measurement_quality: { tone: 'limitation', icon: 'camera' },
};

function FeedbackCardComponent({ item, group, replayTarget, onOpenReplay }: FeedbackCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const rows = evidenceRows(item.evidence);
  const basis = BASIS_STYLES[item.basis];
  const measurement = relatedMeasurement(item);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Feather name={GROUP_ICONS[group]} size={20} color={GROUP_COLORS[group]} />
        <Text style={styles.title} accessibilityRole="header">
          {item.title}
        </Text>
      </View>

      <View style={styles.badges}>
        <StatusBadge label={GROUP_STATUS[group]} tone={GROUP_TONES[group]} />
        {/* A recording note's basis says the same as its status. */}
        {!(group === 'limitation' && item.basis === 'measurement_quality') && (
          <StatusBadge label={BASIS_LABELS[item.basis]} icon={basis.icon} tone={basis.tone} />
        )}
      </View>

      {measurement && (
        <View style={styles.measurement} accessible accessibilityLabel={`${measurement.label}: ${measurement.value}`}>
          <Text style={styles.measurementLabel}>{measurement.label}</Text>
          <Text style={styles.measurementValue}>{measurement.value}</Text>
        </View>
      )}

      <View style={styles.block}>
        <Text style={styles.blockLabel}>What the analysis found</Text>
        <Text style={styles.message}>{item.message}</Text>
      </View>

      {replayTarget && onOpenReplay && (
        <Button
          variant="secondary"
          label={`See Stroke ${replayTarget.stroke}`}
          icon="play-circle"
          onPress={() => onOpenReplay(replayTarget)}
          accessibilityHint="Opens the replay at this stroke"
        />
      )}

      {item.drill && (
        <View style={styles.block}>
          <Text style={styles.blockLabel}>Why it matters</Text>
          <Text style={styles.message}>{item.drill.purpose}</Text>
        </View>
      )}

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
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  measurement: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
  },
  measurementLabel: {
    ...typography.footnote,
    flexShrink: 1,
    color: colors.textSecondary,
  },
  measurementValue: {
    ...typography.headline,
    ...tabularNumbers,
    color: colors.textPrimary,
  },
  block: {
    gap: spacing.xxs,
  },
  blockLabel: {
    ...typography.caption2,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: colors.textTertiary,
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
