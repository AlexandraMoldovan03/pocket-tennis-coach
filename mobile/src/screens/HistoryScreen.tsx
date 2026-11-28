import Feather from '@expo/vector-icons/Feather';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { BackButton } from '../components/BackButton';
import { PrimaryButton } from '../components/PrimaryButton';
import { SecondaryButton } from '../components/SecondaryButton';
import { SessionRow } from '../components/SessionRow';
import { listSessions } from '../features/sessions/sessionsClient';
import type { SessionSummary } from '../features/sessions/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type HistoryScreenProps = {
  onBack: () => void;
  onOpenSession: (id: string) => void;
  onCompare: (firstId: string, secondId: string) => void;
  // Set when opening a saved session failed.
  errorMessage: string | null;
};

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; sessions: SessionSummary[] };

export function HistoryScreen({ onBack, onOpenSession, onCompare, errorMessage }: HistoryScreenProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    const result = await listSessions();
    setState(
      result.status === 'success'
        ? { status: 'ready', sessions: result.data }
        : { status: 'error', message: result.message },
    );
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleRowPress = useCallback(
    (id: string) => {
      if (!isSelecting) {
        onOpenSession(id);
        return;
      }
      // Keeps at most two: selecting a third replaces the oldest selection.
      setSelectedIds((current) =>
        current.includes(id) ? current.filter((item) => item !== id) : [...current, id].slice(-2),
      );
    },
    [isSelecting, onOpenSession],
  );

  function toggleSelecting() {
    setIsSelecting((value) => !value);
    setSelectedIds([]);
  }

  const sessions = state.status === 'ready' ? state.sessions : [];
  const canCompare = sessions.length >= 2;

  const header = (
    <View style={styles.header}>
      <View style={styles.topBar}>
        <BackButton onPress={onBack} accessibilityLabel="Back to home" />
        {canCompare && (
          <Pressable accessibilityRole="button" onPress={toggleSelecting} hitSlop={spacing.sm}>
            <Text style={styles.selectToggle}>{isSelecting ? 'Cancel' : 'Compare'}</Text>
          </Pressable>
        )}
      </View>
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>Session history</Text>
        <Text style={styles.title} accessibilityRole="header">
          Your progress
        </Text>
        <Text style={styles.description}>
          {isSelecting
            ? `Select two sessions to compare (${selectedIds.length}/2).`
            : 'Open a past analysis, or compare two sessions to see how your stroke changed.'}
        </Text>
      </View>
      {errorMessage && (
        <Text style={styles.notice} accessibilityRole="alert">
          {errorMessage}
        </Text>
      )}
    </View>
  );

  function renderEmpty() {
    if (state.status === 'loading') {
      return <ActivityIndicator color={colors.accent} style={styles.loader} />;
    }
    if (state.status === 'error') {
      return (
        <View style={styles.emptyCard}>
          <Feather name="wifi-off" size={22} color={colors.textTertiary} />
          <Text style={styles.emptyText}>{state.message}</Text>
          <SecondaryButton label="Try Again" icon="refresh-cw" onPress={load} />
        </View>
      );
    }
    return (
      <View style={styles.emptyCard}>
        <Feather name="bar-chart-2" size={22} color={colors.textTertiary} />
        <Text style={styles.emptyText}>
          No saved analyses yet. Each analysis you run is saved here automatically.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={sessions}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <SessionRow
            session={item}
            onPress={handleRowPress}
            selected={isSelecting ? selectedIds.includes(item.id) : undefined}
          />
        )}
        extraData={`${isSelecting}-${selectedIds.join()}`}
        ListHeaderComponent={header}
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={Separator}
      />
      {isSelecting && (
        <View style={styles.footer}>
          <PrimaryButton
            label="Compare Sessions"
            icon="git-pull-request"
            disabled={selectedIds.length !== 2}
            onPress={() => onCompare(selectedIds[0], selectedIds[1])}
          />
        </View>
      )}
    </View>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectToggle: {
    ...typography.label,
    fontSize: 15,
    color: colors.accent,
  },
  hero: {
    gap: spacing.sm,
  },
  eyebrow: {
    ...typography.eyebrow,
    color: colors.accent,
  },
  title: {
    ...typography.display,
    fontSize: 32,
    lineHeight: 38,
    color: colors.textPrimary,
  },
  description: {
    ...typography.body,
    color: colors.textSecondary,
  },
  notice: {
    ...typography.caption,
    color: colors.caution,
  },
  separator: {
    height: spacing.sm,
  },
  loader: {
    marginTop: spacing.xxl,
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
  footer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    backgroundColor: colors.background,
    borderTopColor: colors.border,
    borderTopWidth: 1,
  },
});
