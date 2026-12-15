import Feather from '@expo/vector-icons/Feather';
import { StyleSheet, Text, View } from 'react-native';

import { GROUP_STATUS, relatedMeasurement, type FeedbackGroup } from '../../features/analysis/feedbackPresentation';
import type { FeedbackItem } from '../../features/analysis/types';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { tabularNumbers, typography } from '../../theme/typography';
import { ListGroup } from '../ui';

type TakeawayListProps = {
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
export function TakeawayList({ takeaways }: TakeawayListProps) {
  return (
    <ListGroup>
      {takeaways.map(({ item, group }) => {
        const measurement = relatedMeasurement(item);
        return (
          <View
            key={item.id}
            style={styles.row}
            accessible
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
          </View>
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
