import Feather from '@expo/vector-icons/Feather';
import { StyleSheet, Text, View } from 'react-native';

import { formatBodyFraction } from '../features/analysis/racketFormat';
import { STROKE_CHECK_PRESENTATION } from '../features/analysis/strokeCheckPresentation';
import type { StrokeCheck, StrokeRacket, SwingResult } from '../features/analysis/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { StatTile } from './StatTile';

type SwingCardProps = {
  swing: SwingResult;
  // Absent when the server did not track the racket.
  racket?: StrokeRacket | null;
  // Absent for results saved before stroke checks existed.
  check?: StrokeCheck | null;
};

function formatTimestamp(ms: number): string {
  const totalSeconds = ms / 1000;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = (totalSeconds % 60).toFixed(1).padStart(4, '0');
  return `${minutes}:${seconds}`;
}

function formatDegrees(value: number | null): string | null {
  return value === null ? null : Math.round(value).toString();
}

export function SwingCard({ swing, racket, check }: SwingCardProps) {
  const badge =
    check && (check.status === 'confirmed' || check.status === 'wrist_hidden')
      ? STROKE_CHECK_PRESENTATION[check.status]
      : null;
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Swing {swing.number}</Text>
        <Text style={styles.time}>Impact at {formatTimestamp(swing.impactMs)}</Text>
      </View>
      {badge ? (
        <View style={[styles.badge, { backgroundColor: badge.background }]}>
          <Feather name={badge.icon} size={13} color={badge.color} />
          <Text style={[styles.badgeText, { color: badge.color }]}>{badge.label}</Text>
        </View>
      ) : null}
      <View style={styles.row}>
        <StatTile label="Elbow at impact" value={formatDegrees(swing.elbowAngleAtImpactDeg)} unit="°" />
        <StatTile label="Min knee angle" value={formatDegrees(swing.minRightKneeAngleDeg)} unit="°" />
      </View>
      <View style={styles.row}>
        <StatTile
          label="Shoulder–hip sep."
          value={formatDegrees(swing.shoulderHipSeparationAtImpactDeg)}
          unit="°"
        />
        <StatTile label="Peak wrist speed" value={swing.peakWristSpeedMpsEst.toFixed(1)} unit="m/s" />
      </View>
      {racket ? (
        <View style={styles.row}>
          <StatTile label="Racket tip below wrist" value={formatBodyFraction(racket.tipDropFraction)} unit="% ht" />
          <StatTile label="Racket rise low → high" value={formatBodyFraction(racket.riseFraction)} unit="% ht" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.label,
    color: colors.textPrimary,
  },
  time: {
    ...typography.caption,
    color: colors.accent,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  badgeText: {
    ...typography.caption,
  },
});
