import Feather from '@expo/vector-icons/Feather';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { colors } from '../theme/colors';
import { layout, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { StatusBadge } from './ui';

type AppHeaderProps = {
  onSettingsPress?: () => void;
};

export function AppHeader({ onSettingsPress }: AppHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.brand}>
        <Svg width={28} height={28} viewBox="0 0 28 28" accessibilityElementsHidden>
          <Circle cx={14} cy={14} r={13} fill={colors.accent} />
          <Path
            d="M5 5.5 C10 10, 10 18, 5 22.5 M23 5.5 C18 10, 18 18, 23 22.5"
            stroke={colors.onAccent}
            strokeWidth={1.8}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
        <Text style={styles.wordmark}>PocketTennisCoach</Text>
      </View>
      <View style={styles.trailing}>
        {/* StatusBadge aligns itself to the start; this wrapper centres it in the row. */}
        <View>
          <StatusBadge label="Preview" tone="accent" />
        </View>
        {onSettingsPress && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Settings"
            onPress={onSettingsPress}
            hitSlop={spacing.xs}
            style={({ pressed }) => [styles.settings, pressed && styles.pressed]}
          >
            <Feather name="settings" size={22} color={colors.textSecondary} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  settings: {
    alignItems: 'center',
    justifyContent: 'center',
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    marginRight: -spacing.sm,
  },
  pressed: {
    opacity: 0.5,
  },
  wordmark: {
    ...typography.headline,
    color: colors.textPrimary,
  },
});
