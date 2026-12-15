import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

export type SegmentOption<T extends string | number> = {
  value: T;
  label: string;
  accessibilityLabel?: string;
};

type SegmentedControlProps<T extends string | number> = {
  options: readonly SegmentOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  // `regular` splits the width evenly (form choices); `compact` sizes each option to
  // its label (toolbars). The parent decides how wide the control itself is.
  size?: 'regular' | 'compact';
  disabled?: boolean;
  accessibilityLabel?: string;
};

// A row of mutually exclusive choices, read by VoiceOver as a radio group.
// Choosing a new option gives a selection haptic.
export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  size = 'regular',
  disabled = false,
  accessibilityLabel,
}: SegmentedControlProps<T>) {
  const isCompact = size === 'compact';

  function handleSelect(next: T) {
    if (next !== value) {
      Haptics.selectionAsync();
      onChange(next);
    }
  }

  return (
    <View
      style={[styles.container, isCompact ? styles.containerCompact : styles.containerRegular]}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
    >
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            accessibilityRole="radio"
            accessibilityLabel={option.accessibilityLabel}
            accessibilityState={{ selected: isSelected, disabled }}
            disabled={disabled}
            onPress={() => handleSelect(option.value)}
            style={[
              styles.option,
              isCompact ? styles.optionCompact : styles.optionRegular,
              isSelected && styles.optionSelected,
            ]}
          >
            <Text
              style={[
                isCompact ? styles.labelCompact : styles.labelRegular,
                isSelected && styles.labelSelected,
              ]}
              // On narrow phones a long label shrinks a little instead of wrapping.
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceRaised,
  },
  containerRegular: {
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: radius.md,
  },
  containerCompact: {
    padding: spacing.xxs,
    borderRadius: radius.pill,
  },
  option: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionRegular: {
    flex: 1,
    paddingHorizontal: spacing.xs,
    minHeight: 44,
    borderRadius: radius.sm,
  },
  optionCompact: {
    minWidth: 40,
    minHeight: 36,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
  },
  optionSelected: {
    backgroundColor: colors.accent,
  },
  labelRegular: {
    ...typography.subhead,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  labelCompact: {
    ...typography.footnote,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  labelSelected: {
    color: colors.onAccent,
  },
});
