import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { StrokeType } from '../../features/video/types';
import { colors } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { ListGroup, StatusBadge } from '../ui';

// The pipeline's measurements and feedback rules are written for the forehand.
// The server accepts the other types but would analyse them as forehands, so the
// app does not offer them yet.
const STROKES: { value: StrokeType; label: string; available: boolean }[] = [
  { value: 'forehand', label: 'Forehand', available: true },
  { value: 'backhand', label: 'Backhand', available: false },
  { value: 'serve', label: 'Serve', available: false },
];

type StrokeTypeListProps = {
  value: StrokeType;
  onChange: (strokeType: StrokeType) => void;
};

export function StrokeTypeList({ value, onChange }: StrokeTypeListProps) {
  return (
    <ListGroup>
      <View accessibilityRole="radiogroup" accessibilityLabel="Stroke type">
        {STROKES.map((stroke, index) => {
          const selected = stroke.value === value;
          return (
            <Pressable
              key={stroke.value}
              accessibilityRole="radio"
              accessibilityLabel={stroke.available ? stroke.label : `${stroke.label}, coming later`}
              accessibilityState={{ selected, disabled: !stroke.available }}
              disabled={!stroke.available}
              onPress={() => {
                if (!selected) {
                  Haptics.selectionAsync();
                  onChange(stroke.value);
                }
              }}
              style={({ pressed }) => [
                styles.row,
                index > 0 && styles.separator,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.label, !stroke.available && styles.unavailable]}>{stroke.label}</Text>
              {stroke.available ? (
                <Feather
                  name={selected ? 'check-circle' : 'circle'}
                  size={22}
                  color={selected ? colors.accent : colors.textTertiary}
                />
              ) : (
                <StatusBadge label="Coming later" tone="neutral" />
              )}
            </Pressable>
          );
        })}
      </View>
    </ListGroup>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: layout.minTouchTarget + spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  separator: {
    borderTopWidth: layout.hairline,
    borderTopColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.surfacePressed,
  },
  label: {
    ...typography.body,
    color: colors.textPrimary,
  },
  unavailable: {
    color: colors.textTertiary,
  },
});
