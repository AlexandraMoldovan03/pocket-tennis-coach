import Feather from '@expo/vector-icons/Feather';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BackButton } from '../components/BackButton';
import { KeyFrameImage } from '../components/KeyFrameImage';
import { PrimaryButton } from '../components/PrimaryButton';
import type { AnalysisResult, StrokeKeyFrames } from '../features/analysis/types';
import { formatSessionDate } from '../features/sessions/formatSession';
import { getSession, listSessions } from '../features/sessions/sessionsClient';
import {
  MAX_SELECTED_STROKES,
  SELECTION_LETTERS,
  sameStroke,
  thumbnailMoment,
  toSelection,
  toggleStroke,
} from '../features/sessions/strokeSelection';
import type { SessionSummary, StrokeSelection } from '../features/sessions/types';
import { selectionColor } from '../features/sessions/selectionColors';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type StrokePickerScreenProps = {
  currentSession: AnalysisResult;
  selection: StrokeSelection[];
  onSelectionChange: (selection: StrokeSelection[]) => void;
  onBack: () => void;
  onCompare: () => void;
};

type SessionsState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; sessions: SessionSummary[] };

function chipLabel(session: SessionSummary, currentId: string | null): string {
  if (session.id === currentId) {
    return 'This session';
  }
  return session.referenceLabel ?? formatSessionDate(session.createdAt);
}

export function StrokePickerScreen({
  currentSession,
  selection,
  onSelectionChange,
  onBack,
  onCompare,
}: StrokePickerScreenProps) {
  const currentId = currentSession.sessionId;
  const [sessionsState, setSessionsState] = useState<SessionsState>({ status: 'loading' });
  const [activeId, setActiveId] = useState(currentId);
  const [loaded, setLoaded] = useState<Record<string, AnalysisResult>>(
    currentId ? { [currentId]: currentSession } : {},
  );
  const [sessionError, setSessionError] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    setSessionsState({ status: 'loading' });
    const result = await listSessions();
    setSessionsState(
      result.status === 'success'
        ? {
            status: 'ready',
            // The current session first, then references, then the rest (newest first).
            sessions: result.data
              .filter((item) => item.hasFrames || item.id === currentId)
              .sort((a, b) => {
                const rank = (s: SessionSummary) => (s.id === currentId ? 0 : s.referenceLabel ? 1 : 2);
                return rank(a) - rank(b);
              }),
          }
        : { status: 'error', message: result.message },
    );
  }, [currentId]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  async function openSession(id: string) {
    setActiveId(id);
    setSessionError(null);
    if (loaded[id]) {
      return;
    }
    const result = await getSession(id);
    if (result.status === 'success') {
      setLoaded((current) => ({ ...current, [id]: result.data }));
    } else {
      setSessionError(result.message);
    }
  }

  function handleStrokePress(session: AnalysisResult, keyFrames: StrokeKeyFrames) {
    const stroke = toSelection(session, keyFrames);
    if (stroke) {
      onSelectionChange(toggleStroke(selection, stroke));
    }
  }

  const active = activeId ? loaded[activeId] : undefined;
  const isFull = selection.length >= MAX_SELECTED_STROKES;

  function renderStrokes() {
    if (sessionError) {
      return <Text style={styles.notice}>{sessionError}</Text>;
    }
    if (!active) {
      return <ActivityIndicator color={colors.accent} style={styles.loader} />;
    }
    const strokes = active.keyFrames.filter((item) => thumbnailMoment(item) !== null);
    if (strokes.length === 0) {
      return (
        <View style={styles.emptyCard}>
          <Feather name="image" size={22} color={colors.textTertiary} />
          <Text style={styles.emptyText}>
            This session has no stroke images: it was analysed before this feature. Analyse the video again
            to compare its strokes.
          </Text>
        </View>
      );
    }
    return (
      <View style={styles.grid}>
        {strokes.map((keyFrames) => {
          const index = selection.findIndex((item) => sameStroke(item, active.sessionId ?? '', keyFrames.number));
          const isSelected = index >= 0;
          const swing = active.swings.find((item) => item.number === keyFrames.number);
          const thumbnail = thumbnailMoment(keyFrames);
          const color = isSelected ? selectionColor(index) : undefined;
          return (
            <Pressable
              key={keyFrames.number}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isSelected, disabled: !isSelected && isFull }}
              accessibilityLabel={`Stroke ${keyFrames.number}`}
              disabled={!isSelected && isFull}
              onPress={() => handleStrokePress(active, keyFrames)}
              style={({ pressed }) => [
                styles.strokeCard,
                isSelected && { borderColor: color },
                !isSelected && isFull && styles.dimmed,
                pressed && styles.pressed,
              ]}
            >
              {thumbnail && active.sessionId && (
                <KeyFrameImage sessionId={active.sessionId} strokeNumber={keyFrames.number} moment={thumbnail} />
              )}
              <View style={styles.strokeInfo}>
                <Text style={styles.strokeTitle}>Stroke {keyFrames.number}</Text>
                {swing && <Text style={styles.strokeDetail}>{swing.peakWristSpeedMpsEst.toFixed(1)} m/s</Text>}
              </View>
              {isSelected && (
                <View style={[styles.badge, { backgroundColor: color }]}>
                  <Text style={styles.badgeText}>{SELECTION_LETTERS[index]}</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <BackButton onPress={onBack} accessibilityLabel="Back to results" />
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>Stroke comparison</Text>
          <Text style={styles.heading} accessibilityRole="header">
            Choose strokes
          </Text>
          <Text style={styles.description}>
            Pick 2 or 3 strokes, from this session or from others (a reference, an older session). They are shown
            one under the other at the same key moments.
          </Text>
        </View>

        {sessionsState.status === 'error' ? (
          <Text style={styles.notice}>{sessionsState.message}</Text>
        ) : sessionsState.status === 'ready' && sessionsState.sessions.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {sessionsState.sessions.map((session) => {
              const isActive = session.id === activeId;
              return (
                <Pressable
                  key={session.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  onPress={() => openSession(session.id)}
                  style={[styles.chip, isActive && styles.chipActive]}
                >
                  {session.referenceLabel && session.id !== currentId && (
                    <Feather name="award" size={13} color={isActive ? colors.accent : colors.info} />
                  )}
                  <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
                    {chipLabel(session, currentId)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {renderStrokes()}
      </ScrollView>

      <View style={styles.footer}>
        <Text style={styles.footerText}>
          {selection.length === 0
            ? 'No strokes selected'
            : `${selection.length} of ${MAX_SELECTED_STROKES} selected`}
          {isFull ? ' · tap a selected stroke to remove it' : ''}
        </Text>
        <PrimaryButton
          label="Compare Strokes"
          icon="layers"
          disabled={selection.length < 2}
          onPress={onCompare}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    gap: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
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
  chips: {
    gap: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  chipActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  chipText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  chipTextActive: {
    color: colors.accent,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  strokeCard: {
    width: '47%',
    flexGrow: 1,
    maxWidth: '48.5%',
    gap: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderWidth: 2,
    borderRadius: radius.md,
  },
  dimmed: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.8,
  },
  strokeInfo: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
  },
  strokeTitle: {
    ...typography.label,
    fontSize: 15,
    color: colors.textPrimary,
  },
  strokeDetail: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  badge: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  badgeText: {
    ...typography.label,
    fontSize: 15,
    color: colors.onAccent,
  },
  loader: {
    marginTop: spacing.xxl,
  },
  notice: {
    ...typography.caption,
    color: colors.caution,
  },
  emptyCard: {
    flexDirection: 'row',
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
    flex: 1,
    color: colors.textSecondary,
  },
  footer: {
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    backgroundColor: colors.background,
    borderTopColor: colors.border,
    borderTopWidth: 1,
  },
  footerText: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
