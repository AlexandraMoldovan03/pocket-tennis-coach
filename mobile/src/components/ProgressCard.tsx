import Feather from '@expo/vector-icons/Feather';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatSessionDate } from '../features/sessions/formatSession';
import type { SessionSummary } from '../features/sessions/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

export type ProgressState =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | { status: 'ready'; sessions: SessionSummary[] };

type ProgressCardProps = {
  state: ProgressState;
  onPress: () => void;
};

function Placeholder({ title, message }: { title: string; message: string }) {
  return (
    <View style={[styles.card, styles.placeholder]}>
      <View style={styles.iconContainer}>
        <Feather name="bar-chart-2" size={22} color={colors.textTertiary} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.message}>{message}</Text>
      </View>
    </View>
  );
}

export function ProgressCard({ state, onPress }: ProgressCardProps) {
  if (state.status === 'loading') {
    return <Placeholder title="Loading history…" message="Checking the analysis server." />;
  }
  if (state.status === 'unavailable') {
    return (
      <Placeholder
        title="History unavailable"
        message="Start the analysis server on your computer to see saved sessions."
      />
    );
  }
  if (state.sessions.length === 0) {
    return <Placeholder title="No analyses yet" message="Your first analysis will appear here." />;
  }

  const count = state.sessions.length;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open session history, ${count} saved`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, styles.filled, pressed && styles.pressed]}
    >
      <View style={[styles.iconContainer, styles.iconFilled]}>
        <Feather name="bar-chart-2" size={22} color={colors.accent} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title}>
          {count} saved {count === 1 ? 'session' : 'sessions'}
        </Text>
        <Text style={styles.message}>Latest: {formatSessionDate(state.sessions[0].createdAt)}</Text>
      </View>
      <Feather name="chevron-right" size={20} color={colors.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    borderRadius: radius.lg,
    padding: spacing.xl,
  },
  placeholder: {
    borderColor: colors.border,
    borderStyle: 'dashed',
    borderWidth: 1.5,
  },
  filled: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderWidth: 1,
  },
  pressed: {
    opacity: 0.8,
  },
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 48,
    height: 48,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.sm,
  },
  iconFilled: {
    backgroundColor: colors.accentSoft,
  },
  text: {
    flex: 1,
    gap: spacing.xs,
  },
  title: {
    ...typography.label,
    color: colors.textPrimary,
  },
  message: {
    ...typography.caption,
    color: colors.textTertiary,
  },
});
