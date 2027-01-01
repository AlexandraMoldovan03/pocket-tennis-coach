import { StyleSheet, Text, View } from 'react-native';

import { CONTACT_SOURCE_TEXT, MEASUREMENTS, formatMeasurement, formatRange, unitText } from '../features/analysis/measurements';
import { STROKE_KIND_PRESENTATION } from '../features/analysis/strokeKinds';
import { STROKE_CHECK_PRESENTATION } from '../features/analysis/strokeCheckPresentation';
import type { StrokeCheck, StrokeConfidence, StrokeRacket, SwingResult } from '../features/analysis/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { tabularNumbers, typography } from '../theme/typography';
import { ConfidenceBadge, LowConfidenceWarning } from './ConfidenceBadge';
import { Button, StatusBadge } from './ui';

type SwingCardProps = {
  swing: SwingResult;
  // Absent when the server did not track the racket.
  racket?: StrokeRacket | null;
  // Absent for results saved before stroke checks existed.
  check?: StrokeCheck | null;
  confidence: StrokeConfidence | null;
  // Absent when the clip is not available (saved sessions).
  onReplay?: () => void;
};

// Short labels for the compact grid; the Measurements view explains each one.
const SHORT_LABELS: Record<string, string> = {
  peak_wrist_speed: 'Wrist speed',
  elbow_at_impact: 'Elbow',
  min_knee_angle: 'Min knee',
  shoulder_hip_at_impact: 'Sep. at impact',
  max_shoulder_hip: 'Max separation',
  forward_swing: 'Forward swing',
  follow_through: 'Follow-through',
  racket_tip_drop: 'Tip below wrist',
  racket_rise: 'Racket rise',
};

function formatTimestamp(ms: number): string {
  const totalSeconds = ms / 1000;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = (totalSeconds % 60).toFixed(1).padStart(4, '0');
  return `${minutes}:${seconds}`;
}

// One detected stroke: when it happened, whether its racket path was confirmed,
// and every measurement the server returned for it (N/A where it was missing).
export function SwingCard({ swing, racket, check, confidence, onReplay }: SwingCardProps) {
  const badge =
    check && (check.status === 'confirmed' || check.status === 'wrist_hidden')
      ? STROKE_CHECK_PRESENTATION[check.status]
      : null;
  const definitions = MEASUREMENTS.filter((definition) => racket || definition.group !== 'racket');

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Stroke {swing.number}
        </Text>
        <Text style={styles.time}>Contact at {formatTimestamp(swing.impactMs)}</Text>
      </View>
      {swing.contactSource && <Text style={styles.source}>{CONTACT_SOURCE_TEXT[swing.contactSource]}</Text>}
      <View style={styles.badges}>
        {swing.strokeKind && (
          <StatusBadge
            label={STROKE_KIND_PRESENTATION[swing.strokeKind].label}
            icon={STROKE_KIND_PRESENTATION[swing.strokeKind].icon}
            tone={swing.strokeKind === 'forehand' ? 'accent' : 'neutral'}
          />
        )}
        <ConfidenceBadge confidence={confidence} />
        {badge ? <StatusBadge label={badge.label} icon={badge.icon} tone={badge.tone} /> : null}
      </View>
      {confidence?.level === 'low' && <LowConfidenceWarning />}
      <View style={styles.grid}>
        {definitions.map((definition) => {
          const text = formatMeasurement(definition.read(swing, racket ?? null), definition);
          const unit = unitText(definition.unit);
          const range = text === null ? null : formatRange(definition.readRange?.(swing), definition);
          return (
            <View
              key={definition.id}
              style={styles.cell}
              accessible
              accessibilityLabel={`${definition.label}: ${text === null ? 'not available' : `${text}${unit}`}${
                range ? `, between ${range.replace('\u2013', ' and ')}${unit}` : ''
              }`}
            >
              <Text style={styles.cellLabel} numberOfLines={1}>
                {SHORT_LABELS[definition.id] ?? definition.label}
              </Text>
              <Text style={[styles.cellValue, text === null && styles.missing]} numberOfLines={1}>
                {text ?? 'N/A'}
                {text !== null && <Text style={definition.unit === '°' ? undefined : styles.unit}>{unit}</Text>}
              </Text>
              {range && (
                <Text style={styles.range} numberOfLines={1}>
                  {range}
                  {unit}
                </Text>
              )}
            </View>
          );
        })}
      </View>
      {onReplay && (
        <Button
          variant="plain"
          label="Watch in Replay"
          icon="play-circle"
          onPress={onReplay}
          accessibilityLabel={`Watch stroke ${swing.number} in Replay`}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  title: {
    ...typography.headline,
    color: colors.textPrimary,
  },
  time: {
    ...typography.footnote,
    ...tabularNumbers,
    color: colors.textSecondary,
  },
  source: {
    ...typography.footnote,
    color: colors.textSecondary,
  },
  range: {
    ...typography.caption1,
    ...tabularNumbers,
    color: colors.textSecondary,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: spacing.md,
    marginTop: spacing.xs,
  },
  cell: {
    width: '33.33%',
    paddingRight: spacing.sm,
    gap: spacing.xxs,
  },
  cellLabel: {
    ...typography.caption1,
    color: colors.textTertiary,
  },
  cellValue: {
    ...typography.headline,
    ...tabularNumbers,
    color: colors.textPrimary,
  },
  missing: {
    color: colors.textTertiary,
  },
  unit: {
    ...typography.caption1,
    color: colors.textSecondary,
  },
});
