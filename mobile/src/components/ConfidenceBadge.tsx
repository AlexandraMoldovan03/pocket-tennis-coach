import Feather from '@expo/vector-icons/Feather';
import { StyleSheet, Text, View } from 'react-native';

import { CONFIDENCE_PRESENTATION, LOW_CONFIDENCE_WARNING } from '../features/analysis/confidencePresentation';
import type { StrokeConfidence } from '../features/analysis/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { StatusBadge } from './ui';

// How clearly one stroke was recorded; N/A for sessions analysed before the
// inputs of the score existed.
export function ConfidenceBadge({ confidence }: { confidence: StrokeConfidence | null }) {
  if (!confidence) {
    return <StatusBadge label="Confidence N/A" icon="help-circle" />;
  }
  const { label, icon, tone } = CONFIDENCE_PRESENTATION[confidence.level];
  return <StatusBadge label={`${label} confidence · ${confidence.score}%`} icon={icon} tone={tone} />;
}

// Shown instead of technique conclusions when the data cannot support them.
export function LowConfidenceWarning() {
  return (
    <View style={styles.warning} accessible accessibilityRole="alert">
      <Feather name="alert-triangle" size={16} color={colors.caution} />
      <Text style={styles.text}>{LOW_CONFIDENCE_WARNING}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  warning: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.cautionSoft,
  },
  text: {
    ...typography.footnote,
    flex: 1,
    color: colors.textPrimary,
  },
});
