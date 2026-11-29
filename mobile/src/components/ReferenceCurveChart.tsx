import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Polyline, Text as SvgText } from 'react-native-svg';

import type { AlignedCurve } from '../features/sessions/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type ReferenceCurveChartProps = {
  curve: AlignedCurve;
  labels: Record<string, { label: string; unit: string }>;
};

const WIDTH = 320;
const HEIGHT = 170;
const PAD = { left: 34, right: 8, top: 10, bottom: 22 };

function points(values: number[], min: number, max: number): string {
  const span = max - min || 1;
  const step = (WIDTH - PAD.left - PAD.right) / Math.max(values.length - 1, 1);
  return values
    .map((value, index) => {
      const x = PAD.left + index * step;
      const y = PAD.top + (1 - (value - min) / span) * (HEIGHT - PAD.top - PAD.bottom);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

// The player's closest stroke, warped onto the reference timeline by DTW, drawn
// over the reference template. The x axis is the reference stroke's time.
export function ReferenceCurveChart({ curve, labels }: ReferenceCurveChartProps) {
  const available = Object.keys(curve.channels);
  const [channel, setChannel] = useState(available[0]);
  const data = curve.channels[channel];
  if (!data) {
    return null;
  }

  const unit = labels[channel]?.unit === 'deg' ? '°' : ` ${labels[channel]?.unit ?? ''}`;
  const all = [...data.reference, ...data.user];
  const min = Math.floor(Math.min(...all));
  const max = Math.ceil(Math.max(...all));
  const step = (WIDTH - PAD.left - PAD.right) / Math.max(curve.tMs.length - 1, 1);
  const impactX = PAD.left + curve.impactIndex * step;
  const start = curve.tMs[0];
  const end = curve.tMs[curve.tMs.length - 1];

  return (
    <View style={styles.card}>
      <View style={styles.chips}>
        {available.map((name) => (
          <Pressable
            key={name}
            accessibilityRole="button"
            accessibilityState={{ selected: name === channel }}
            onPress={() => setChannel(name)}
            style={[styles.chip, name === channel && styles.chipSelected]}
          >
            <Text style={[styles.chipText, name === channel && styles.chipTextSelected]}>
              {labels[name]?.label ?? name}
            </Text>
          </Pressable>
        ))}
      </View>
      <View
        accessible
        accessibilityLabel={`${labels[channel]?.label ?? channel} over the stroke, your stroke ${curve.userStroke} compared with the reference`}
      >
        <Svg width="100%" height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
          <Line x1={PAD.left} y1={PAD.top} x2={PAD.left} y2={HEIGHT - PAD.bottom} stroke={colors.border} />
          <Line
            x1={PAD.left}
            y1={HEIGHT - PAD.bottom}
            x2={WIDTH - PAD.right}
            y2={HEIGHT - PAD.bottom}
            stroke={colors.border}
          />
          <Line
            x1={impactX}
            y1={PAD.top}
            x2={impactX}
            y2={HEIGHT - PAD.bottom}
            stroke={colors.textTertiary}
            strokeDasharray="3 4"
          />
          <SvgText x={PAD.left - 4} y={PAD.top + 8} fontSize={10} fill={colors.textTertiary} textAnchor="end">
            {`${max}`}
          </SvgText>
          <SvgText x={PAD.left - 4} y={HEIGHT - PAD.bottom} fontSize={10} fill={colors.textTertiary} textAnchor="end">
            {`${min}`}
          </SvgText>
          <SvgText x={PAD.left} y={HEIGHT - 6} fontSize={10} fill={colors.textTertiary}>
            {`${Math.round(start)} ms`}
          </SvgText>
          <SvgText x={impactX} y={HEIGHT - 6} fontSize={10} fill={colors.textSecondary} textAnchor="middle">
            impact
          </SvgText>
          {WIDTH - PAD.right - impactX > 60 && (
            <SvgText x={WIDTH - PAD.right} y={HEIGHT - 6} fontSize={10} fill={colors.textTertiary} textAnchor="end">
              {`+${Math.round(end)} ms`}
            </SvgText>
          )}
          <Polyline
            points={points(data.reference, min, max)}
            fill="none"
            stroke={colors.info}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
          <Polyline
            points={points(data.user, min, max)}
            fill="none"
            stroke={colors.accent}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
        </Svg>
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: colors.accent }]} />
          <Text style={styles.legendText}>You (stroke {curve.userStroke})</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: colors.info }]} />
          <Text style={styles.legendText}>Reference</Text>
        </View>
        <Text style={styles.legendText}>Unit: {unit.trim()}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  chipSelected: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  chipText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  chipTextSelected: {
    color: colors.accent,
    fontWeight: '700',
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.lg,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  swatch: {
    width: 12,
    height: 3,
    borderRadius: 2,
  },
  legendText: {
    ...typography.caption,
    color: colors.textTertiary,
  },
});
