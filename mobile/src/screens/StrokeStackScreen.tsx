import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BackButton } from '../components/BackButton';
import { KeyFrameImage } from '../components/KeyFrameImage';
import { formatBodyFraction } from '../features/analysis/racketFormat';
import { STROKE_CHECK_SHORT } from '../features/analysis/strokeCheckPresentation';
import type { KeyMoment, KeyMomentKind } from '../features/analysis/types';
import { selectionColor } from '../features/sessions/selectionColors';
import { SELECTION_LETTERS, formatOffset } from '../features/sessions/strokeSelection';
import type { StrokeSelection } from '../features/sessions/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type StrokeStackScreenProps = {
  selection: StrokeSelection[];
  onBack: () => void;
};

const MOMENT_ORDER: KeyMomentKind[] = ['racket_back', 'forward_start', 'pre_contact', 'contact', 'finish'];
const MOMENT_LABELS: Record<KeyMomentKind, string> = {
  racket_back: 'Racket back',
  forward_start: 'Swing start',
  pre_contact: 'Before contact',
  contact: 'Contact (est.)',
  finish: 'Finish',
};
const CELL_WIDTH = 128;

type Metric = { label: string; unit: string; value: (stroke: StrokeSelection) => number | null };

const METRICS: Metric[] = [
  { label: 'Peak wrist speed', unit: 'm/s', value: (s) => s.swing?.peakWristSpeedMpsEst ?? null },
  { label: 'Elbow at contact', unit: '°', value: (s) => s.swing?.elbowAngleAtImpactDeg ?? null },
  { label: 'Lowest knee angle', unit: '°', value: (s) => s.swing?.minRightKneeAngleDeg ?? null },
  { label: 'Max shoulder–hip separation', unit: '°', value: (s) => s.swing?.maxShoulderHipSeparationDeg ?? null },
  { label: 'Forward swing', unit: 'ms', value: (s) => s.swing?.forwardSwingMs ?? null },
  { label: 'Racket tip below wrist', unit: '% ht', value: (s) => s.racket?.tipDropFraction ?? null },
  { label: 'Racket rise low → high', unit: '% ht', value: (s) => s.racket?.riseFraction ?? null },
];

function momentOf(stroke: StrokeSelection, kind: KeyMomentKind): KeyMoment | undefined {
  return stroke.keyFrames.moments.find((m) => m.moment === kind);
}

function formatMetric(value: number | null, unit: string): string {
  if (value === null) {
    return '–';
  }
  if (unit === '% ht') {
    return `${formatBodyFraction(value)}% ht`;
  }
  if (unit === 'ms') {
    return `${Math.round(value)} ms`;
  }
  return unit === '°' ? `${value.toFixed(0)}°` : `${value.toFixed(1)} ${unit}`;
}

function StrokeLegend({ stroke, index }: { stroke: StrokeSelection; index: number }) {
  return (
    <View style={styles.legendRow}>
      <View style={[styles.letter, { backgroundColor: selectionColor(index) }]}>
        <Text style={styles.letterText}>{SELECTION_LETTERS[index]}</Text>
      </View>
      <View style={styles.legendText}>
        <Text style={styles.legendTitle} numberOfLines={1}>
          {stroke.isReference ? `Reference · ${stroke.sessionLabel}` : stroke.sessionLabel}
        </Text>
        <Text style={styles.legendDetail}>
          Stroke {stroke.keyFrames.number}
          {stroke.swing ? ` · ${stroke.swing.peakWristSpeedMpsEst.toFixed(1)} m/s peak wrist speed` : ''}
        </Text>
      </View>
    </View>
  );
}

// Strokes as rows, the same key moments as columns: what changed between them
// is visible at a glance, and one moment can be enlarged.
export function StrokeStackScreen({ selection, onBack }: StrokeStackScreenProps) {
  const [focus, setFocus] = useState<KeyMomentKind | null>(null);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <BackButton onPress={onBack} accessibilityLabel="Back to stroke selection" />
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>Stroke comparison</Text>
        <Text style={styles.heading} accessibilityRole="header">
          Key moments
        </Text>
      </View>

      <View style={styles.legend}>
        {selection.map((stroke, index) => (
          <StrokeLegend key={`${stroke.sessionId}-${stroke.keyFrames.number}`} stroke={stroke} index={index} />
        ))}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {[null, ...MOMENT_ORDER].map((kind) => {
          const isActive = focus === kind;
          return (
            <Pressable
              key={kind ?? 'all'}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              onPress={() => setFocus(kind)}
              style={[styles.chip, isActive && styles.chipActive]}
            >
              <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
                {kind ? MOMENT_LABELS[kind] : 'All moments'}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {focus === null ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.grid}>
            <View style={styles.gridRow}>
              {MOMENT_ORDER.map((kind) => (
                <Text key={kind} style={[styles.columnTitle, { width: CELL_WIDTH }]}>
                  {MOMENT_LABELS[kind]}
                </Text>
              ))}
            </View>
            {selection.map((stroke, index) => (
              <View key={`${stroke.sessionId}-${stroke.keyFrames.number}`} style={styles.gridRow}>
                {MOMENT_ORDER.map((kind) => {
                  const moment = momentOf(stroke, kind);
                  return (
                    <View key={kind} style={{ width: CELL_WIDTH, gap: spacing.xs }}>
                      {moment ? (
                        <Pressable onPress={() => setFocus(kind)} accessibilityHint="Shows this moment larger">
                          <KeyFrameImage
                            sessionId={stroke.sessionId}
                            strokeNumber={stroke.keyFrames.number}
                            moment={moment}
                            borderColor={selectionColor(index)}
                          />
                        </Pressable>
                      ) : (
                        <View style={styles.missing} />
                      )}
                      <Text style={styles.cellCaption}>
                        {SELECTION_LETTERS[index]} · {moment ? formatOffset(moment.offsetMs) : 'not found'}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        </ScrollView>
      ) : (
        <View style={styles.focusRow}>
          {selection.map((stroke, index) => {
            const moment = momentOf(stroke, focus);
            return (
              <View key={`${stroke.sessionId}-${stroke.keyFrames.number}`} style={styles.focusCell}>
                {moment ? (
                  <KeyFrameImage
                    sessionId={stroke.sessionId}
                    strokeNumber={stroke.keyFrames.number}
                    moment={moment}
                    borderColor={selectionColor(index)}
                  />
                ) : (
                  <View style={styles.missing} />
                )}
                <Text style={styles.cellCaption}>
                  {SELECTION_LETTERS[index]} · {moment ? formatOffset(moment.offsetMs) : 'not found'}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Measured values</Text>
        <View style={styles.table}>
          <View style={styles.tableRow}>
            <Text style={[styles.tableLabel, styles.tableHead]}>Metric</Text>
            {selection.map((stroke, index) => (
              <Text
                key={`${stroke.sessionId}-${stroke.keyFrames.number}`}
                style={[styles.tableValue, styles.tableHead, { color: selectionColor(index) }]}
              >
                {SELECTION_LETTERS[index]}
              </Text>
            ))}
          </View>
          <View style={styles.tableRow}>
            <Text style={styles.tableLabel}>Stroke check</Text>
            {selection.map((stroke) => (
              <Text key={`${stroke.sessionId}-${stroke.keyFrames.number}`} style={styles.tableValue}>
                {stroke.check ? STROKE_CHECK_SHORT[stroke.check.status] : '–'}
              </Text>
            ))}
          </View>
          {METRICS.map((metric) => (
            <View key={metric.label} style={styles.tableRow}>
              <Text style={styles.tableLabel}>{metric.label}</Text>
              {selection.map((stroke) => (
                <Text key={`${stroke.sessionId}-${stroke.keyFrames.number}`} style={styles.tableValue}>
                  {formatMetric(metric.value(stroke), metric.unit)}
                </Text>
              ))}
            </View>
          ))}
        </View>
      </View>

      <Text style={styles.disclaimer}>
        Moments are found automatically from the detected pose. Contact is estimated from the sound of the
        hit, or from peak wrist speed when that is unclear (the ball is not tracked); “Before contact” is 100 ms earlier. At 30 fps the racket is often blurred
        near contact. Racket values are % of body height in the image (box detector), so they depend on the camera
        angle. Images are crops scaled to body height; different camera angles still change how a pose
        looks. They are stored only on the computer running the analysis server.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
  legend: {
    gap: spacing.md,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  letter: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  letterText: {
    ...typography.label,
    fontSize: 15,
    color: colors.onAccent,
  },
  legendText: {
    flex: 1,
  },
  legendTitle: {
    ...typography.label,
    fontSize: 15,
    color: colors.textPrimary,
  },
  legendDetail: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  chips: {
    gap: spacing.sm,
  },
  chip: {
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
    gap: spacing.md,
  },
  gridRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  columnTitle: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  cellCaption: {
    ...typography.caption,
    fontSize: 12,
    color: colors.textTertiary,
  },
  missing: {
    aspectRatio: 4 / 5,
    borderColor: colors.border,
    borderStyle: 'dashed',
    borderWidth: 1,
    borderRadius: radius.sm,
  },
  focusRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  focusCell: {
    flex: 1,
    gap: spacing.xs,
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.title,
    color: colors.textPrimary,
  },
  table: {
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomColor: colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tableHead: {
    fontWeight: '700',
  },
  tableLabel: {
    ...typography.caption,
    flex: 1,
    color: colors.textSecondary,
  },
  tableValue: {
    ...typography.caption,
    width: 64,
    textAlign: 'right',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  disclaimer: {
    ...typography.caption,
    color: colors.textTertiary,
  },
});
