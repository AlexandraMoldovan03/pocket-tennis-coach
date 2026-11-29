import Feather from '@expo/vector-icons/Feather';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { BackButton } from '../components/BackButton';
import { SecondaryButton } from '../components/SecondaryButton';
import { formatSessionDate, strokeLabel } from '../features/sessions/formatSession';
import { listSessions } from '../features/sessions/sessionsClient';
import type { SessionSummary } from '../features/sessions/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type ReferencePickerScreenProps = {
  sessionId: string;
  onBack: () => void;
  onSelect: (referenceId: string) => void;
};

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; references: SessionSummary[] };

function ReferenceRow({ session, onPress }: { session: SessionSummary; onPress: (id: string) => void }) {
  const usable = session.hasCurves;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !usable }}
      disabled={!usable}
      onPress={() => onPress(session.id)}
      style={({ pressed }) => [styles.row, !usable && styles.rowDisabled, pressed && styles.pressed]}
    >
      <View style={styles.icon}>
        <Feather name="award" size={20} color={colors.info} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title}>{session.referenceLabel}</Text>
        <Text style={styles.details}>
          {strokeLabel(session.strokeType)} · {session.swingCount} swings · {formatSessionDate(session.createdAt)}
        </Text>
        {!usable && <Text style={styles.warning}>Analysed with an older version. Analyse the video again.</Text>}
      </View>
      {usable && <Feather name="chevron-right" size={20} color={colors.textTertiary} />}
    </Pressable>
  );
}

export function ReferencePickerScreen({ sessionId, onBack, onSelect }: ReferencePickerScreenProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    const result = await listSessions();
    setState(
      result.status === 'success'
        ? {
            status: 'ready',
            references: result.data.filter((item) => item.referenceLabel !== null && item.id !== sessionId),
          }
        : { status: 'error', message: result.message },
    );
  }, [sessionId]);

  useEffect(() => {
    load();
  }, [load]);

  function renderEmpty() {
    if (state.status === 'loading') {
      return <ActivityIndicator color={colors.accent} style={styles.loader} />;
    }
    if (state.status === 'error') {
      return (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>{state.message}</Text>
          <SecondaryButton label="Try Again" icon="refresh-cw" onPress={load} />
        </View>
      );
    }
    return (
      <View style={styles.emptyCard}>
        <Feather name="award" size={22} color={colors.textTertiary} />
        <Text style={styles.emptyText}>
          No references yet. Analyse a video of a coach or of a player you may use, open its results and
          tap “Use as Reference”.
        </Text>
      </View>
    );
  }

  return (
    <FlatList
      data={state.status === 'ready' ? state.references : []}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <ReferenceRow session={item} onPress={onSelect} />}
      ItemSeparatorComponent={Separator}
      ListEmptyComponent={renderEmpty}
      contentContainerStyle={styles.content}
      ListHeaderComponent={
        <View style={styles.header}>
          <BackButton onPress={onBack} accessibilityLabel="Back to results" />
          <View style={styles.hero}>
            <Text style={styles.eyebrow}>Reference comparison</Text>
            <Text style={styles.heading} accessibilityRole="header">
              Choose a reference
            </Text>
            <Text style={styles.description}>
              Your strokes will be aligned with the reference movement phase by phase.
            </Text>
          </View>
        </View>
      }
    />
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
  },
  header: {
    gap: spacing.xl,
    marginBottom: spacing.xl,
  },
  hero: {
    gap: spacing.sm,
  },
  eyebrow: {
    ...typography.eyebrow,
    color: colors.accent,
  },
  heading: {
    ...typography.display,
    fontSize: 32,
    lineHeight: 38,
    color: colors.textPrimary,
  },
  description: {
    ...typography.body,
    color: colors.textSecondary,
  },
  separator: {
    height: spacing.sm,
  },
  loader: {
    marginTop: spacing.xxl,
  },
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
  rowDisabled: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.8,
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 40,
    height: 40,
    backgroundColor: colors.infoSoft,
    borderRadius: radius.sm,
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
  warning: {
    ...typography.caption,
    color: colors.caution,
  },
  emptyCard: {
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.xl,
    borderColor: colors.border,
    borderStyle: 'dashed',
    borderWidth: 1.5,
    borderRadius: radius.lg,
  },
  emptyText: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
