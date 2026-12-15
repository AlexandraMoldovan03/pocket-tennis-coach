import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Drill } from '../features/analysis/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type DrillPanelProps = {
  drill: Drill;
};

// "Try this": the catalogue drill the server attached to an improvement item.
// Collapsed it shows what to work on (title and cue); opening it shows the
// routine. Why it matters (the drill's purpose) is shown by the feedback card.
function plain(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function DrillPanel({ drill }: DrillPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  // Some drills are named after their cue; showing it twice adds nothing.
  const showCue = plain(drill.cue) !== plain(drill.title);

  return (
    <View style={styles.panel}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        accessibilityLabel={`Try this drill: ${drill.title}`}
        onPress={() => setIsOpen((value) => !value)}
        style={styles.header}
      >
        <Feather name="target" size={16} color={colors.accent} />
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>Try this</Text>
          <Text style={styles.title}>{drill.title}</Text>
          {showCue && <Text style={styles.cue}>“{drill.cue}”</Text>}
        </View>
        <Feather name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} />
      </Pressable>

      {isOpen && (
        <View style={styles.body}>
          <View style={styles.steps}>
            {drill.steps.map((step, index) => (
              <View key={index} style={styles.step}>
                <Text style={styles.stepNumber}>{index + 1}</Text>
                <Text style={styles.stepText}>{step}</Text>
              </View>
            ))}
          </View>

          <View style={styles.facts}>
            <Fact icon="repeat" label="Dose" value={drill.dose} />
            <Fact icon="video" label="Check" value={drill.check} />
          </View>

          <Text style={styles.disclaimer}>
            A standard coaching drill from the app's fixed catalogue, matched to this feedback by a rule (not chosen by a
            trained model). The app has not tested whether it works for you.
          </Text>
        </View>
      )}
    </View>
  );
}

function Fact({ icon, label, value }: { icon: keyof typeof Feather.glyphMap; label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Feather name={icon} size={14} color={colors.textTertiary} style={styles.factIcon} />
      <Text style={styles.factText}>
        <Text style={styles.factLabel}>{label}  </Text>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.accentSoft,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    minHeight: 48,
  },
  headerText: {
    flex: 1,
  },
  eyebrow: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.accent,
  },
  title: {
    ...typography.label,
    fontSize: 15,
    color: colors.textPrimary,
  },
  body: {
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },
  cue: {
    ...typography.footnote,
    color: colors.textSecondary,
  },
  steps: {
    gap: spacing.sm,
  },
  step: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  stepNumber: {
    ...typography.caption,
    width: 20,
    height: 20,
    lineHeight: 20,
    borderRadius: 10,
    overflow: 'hidden',
    textAlign: 'center',
    fontWeight: '800',
    color: colors.background,
    backgroundColor: colors.accent,
  },
  stepText: {
    ...typography.caption,
    flex: 1,
    lineHeight: 19,
    color: colors.textPrimary,
  },
  facts: {
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
  },
  fact: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  factIcon: {
    marginTop: 2,
  },
  factText: {
    ...typography.caption,
    flex: 1,
    lineHeight: 19,
    color: colors.textPrimary,
  },
  factLabel: {
    fontWeight: '800',
    color: colors.textSecondary,
  },
  disclaimer: {
    ...typography.caption,
    fontSize: 12,
    lineHeight: 17,
    color: colors.textTertiary,
  },
});
