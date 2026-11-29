import Feather from '@expo/vector-icons/Feather';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatSessionDate, strokeLabel } from '../features/sessions/formatSession';
import type { SessionSummary } from '../features/sessions/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type SessionRowProps = {
  session: SessionSummary;
  onPress: (id: string) => void;
  // undefined outside selection mode.
  selected?: boolean;
};

export const SessionRow = memo(function SessionRow({ session, onPress, selected }: SessionRowProps) {
  const isSelecting = selected !== undefined;
  const speed = session.medianPeakWristSpeedMps;
  const details = [
    `${session.swingCount} ${session.swingCount === 1 ? 'swing' : 'swings'}`,
    speed === null ? null : `${speed.toFixed(1)} m/s median`,
    `${(session.durationMs / 1000).toFixed(0)} s video`,
  ].filter(Boolean);

  return (
    <Pressable
      accessibilityRole={isSelecting ? 'checkbox' : 'button'}
      accessibilityState={isSelecting ? { checked: selected } : undefined}
      onPress={() => onPress(session.id)}
      style={({ pressed }) => [styles.row, selected && styles.rowSelected, pressed && styles.pressed]}
    >
      <View style={[styles.icon, selected && styles.iconSelected]}>
        <Feather
          name={isSelecting ? (selected ? 'check' : 'circle') : 'activity'}
          size={20}
          color={selected ? colors.onAccent : colors.accent}
        />
      </View>
      <View style={styles.text}>
        <Text style={styles.title}>
          {strokeLabel(session.strokeType)} · {formatSessionDate(session.createdAt)}
        </Text>
        <Text style={styles.details}>{details.join('  ·  ')}</Text>
        {session.referenceLabel !== null && (
          <View style={styles.badge}>
            <Feather name="award" size={12} color={colors.info} />
            <Text style={styles.badgeText} numberOfLines={1}>
              Reference · {session.referenceLabel}
            </Text>
          </View>
        )}
      </View>
      {!isSelecting && <Feather name="chevron-right" size={20} color={colors.textTertiary} />}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  rowSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  pressed: {
    opacity: 0.8,
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 40,
    height: 40,
    backgroundColor: colors.accentSoft,
    borderRadius: radius.sm,
  },
  iconSelected: {
    backgroundColor: colors.accent,
  },
  text: {
    flex: 1,
    gap: spacing.xs,
  },
  title: {
    ...typography.label,
    fontSize: 16,
    color: colors.textPrimary,
  },
  details: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    backgroundColor: colors.infoSoft,
    borderRadius: radius.pill,
  },
  badgeText: {
    ...typography.caption,
    color: colors.info,
  },
});
