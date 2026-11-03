import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { StrokeType } from '../features/video/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type StrokeSelectorProps = {
  value: StrokeType | null;
  onChange: (strokeType: StrokeType) => void;
};

const STROKE_OPTIONS: { value: StrokeType; label: string }[] = [
  { value: 'forehand', label: 'Forehand' },
  { value: 'backhand', label: 'Backhand' },
  { value: 'serve', label: 'Serve' },
];

export function StrokeSelector({ value, onChange }: StrokeSelectorProps) {
  function handleSelect(strokeType: StrokeType) {
    if (strokeType !== value) {
      Haptics.selectionAsync();
      onChange(strokeType);
    }
  }

  return (
    <View style={styles.container} accessibilityRole="radiogroup">
      {STROKE_OPTIONS.map((option) => {
        const isSelected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: isSelected }}
            onPress={() => handleSelect(option.value)}
            style={[styles.option, isSelected && styles.optionSelected]}
          >
            <Text style={[styles.label, isSelected && styles.labelSelected]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: spacing.xs,
    padding: spacing.xs,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  option: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: radius.sm,
  },
  optionSelected: {
    backgroundColor: colors.accent,
  },
  label: {
    ...typography.label,
    fontSize: 15,
    color: colors.textSecondary,
  },
  labelSelected: {
    color: colors.onAccent,
  },
});
