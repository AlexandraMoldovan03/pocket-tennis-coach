import Feather from '@expo/vector-icons/Feather';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { GROUP_STATUS, relatedMeasurement, type FeedbackGroup } from '../../features/analysis/feedbackPresentation';
import type { AnalysisResult, FeedbackItem } from '../../features/analysis/types';
import { feedbackTarget, type ReplayTarget } from '../../features/replay/feedbackTarget';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { tabularNumbers, typography } from '../../theme/typography';
import { ListGroup } from '../ui';

type TakeawayListProps = {
  result: AnalysisResult;
  // Null when there is no clip: the rows are then plain text.
  onOpenReplay: ((target: ReplayTarget) => void) | null;
  takeaways: { item: FeedbackItem; group: FeedbackGroup }[];
};

const ICONS: Partial<Record<FeedbackGroup, keyof typeof Feather.glyphMap>> = {
  strength: 'check-circle',
  improvement: 'trending-up',
  observation: 'eye',
};

const ICON_COLORS: Partial<Record<FeedbackGroup, string>> = {
  strength: colors.strength,
  improvement: colors.improvement,
  observation: colors.textSecondary,
};

// The few feedback items worth reading first, one line each. The full card,
// with the explanation and the drill, is in the feedback list below.
export function TakeawayList({ result, takeaways, onOpenReplay }: TakeawayListProps) {
  return (
    <ListGroup>
      {takeaways.map(({ item, group }) => {
        const measurement = relatedMeasurement(item);
        const target = onOpenReplay ? feedbackTarget(result, item) : null;
        return (
          <Pressable
            key={item.id}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            disabled={!target}
            onPress={() => target && onOpenReplay?.(target)}
            accessibilityRole={target ? 'button' : undefined}
            accessibilityHint={target ? `Opens the replay at stroke ${target.stroke}` : undefined}
            accessibilityLabel={[GROUP_STATUS[group], item.title, measurement && `${measurement.label} ${measurement.value}`, item.drill && `Drill: ${item.drill.title}`]
              .filter(Boolean)
              .join('. ')}
          >
            <Feather name={ICONS[group] ?? 'info'} size={18} color={ICON_COLORS[group] ?? colors.textSecondary} />
            <View style={styles.text}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.detail} numberOfLines={1}>
                {GROUP_STATUS[group]}
                {item.drill ? ` · Try: ${item.drill.title}` : ''}
              </Text>
            </View>
            {measurement && <Text style={styles.value}>{measurement.value}</Text>}
            {target && <Feather name="play-circle" size={18} color={colors.accent} />}
          </Pressable>
        );
      })}
    </ListGroup>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  pressed: {
    backgroundColor: colors.surfacePressed,
  },
  text: {
    flex: 1,
    gap: spacing.xxs,
  },
  title: {
    ...typography.subhead,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  detail: {
    ...typography.footnote,
    color: colors.textSecondary,
  },
  value: {
    ...typography.subhead,
    ...tabularNumbers,
    fontWeight: '600',
    color: colors.textPrimary,
  },
});
