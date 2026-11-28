import Feather from '@expo/vector-icons/Feather';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { cameraDetails, cameraViewLabel } from '../features/analysis/cameraViewPresentation';
import type { CameraView } from '../features/analysis/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type CameraViewCardProps = {
  camera: CameraView | null;
  // The server's explanation of what this view means for the measurements.
  note: string | null;
};

const SIZE = 112;
const CENTER = { x: 56, y: 44 };
const SHOULDER = 24;

// Top-down sketch: the camera at the bottom, the player's shoulder line turned
// by the estimated torso yaw, and a dot for the direction the chest faces.
function TopDownSketch({ camera }: { camera: CameraView }) {
  const yaw = ((camera.torsoYawDeg ?? 0) * Math.PI) / 180;
  const sign = camera.nearSide === 'left' ? -1 : 1;
  const right = { x: -Math.cos(yaw), y: sign * Math.sin(yaw) };
  const chest = { x: sign * Math.sin(yaw), y: Math.cos(yaw) };
  const rightPoint = { x: CENTER.x + right.x * SHOULDER, y: CENTER.y + right.y * SHOULDER };
  const leftPoint = { x: CENTER.x - right.x * SHOULDER, y: CENTER.y - right.y * SHOULDER };
  const facing = { x: CENTER.x + chest.x * 14, y: CENTER.y + chest.y * 14 };

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
        <Path
          d={`M56 92 L22 ${CENTER.y - 30} M56 92 L90 ${CENTER.y - 30}`}
          stroke={colors.textTertiary}
          strokeOpacity={0.5}
          strokeDasharray="3 4"
          strokeWidth={1}
        />
        <Line
          x1={leftPoint.x}
          y1={leftPoint.y}
          x2={rightPoint.x}
          y2={rightPoint.y}
          stroke={colors.accent}
          strokeWidth={6}
          strokeLinecap="round"
        />
        <Circle cx={CENTER.x} cy={CENTER.y} r={7} fill={colors.surface} stroke={colors.accent} strokeWidth={2} />
        <Circle cx={facing.x} cy={facing.y} r={3} fill={colors.textPrimary} />
        <SvgText
          x={rightPoint.x + right.x * 9}
          y={rightPoint.y + right.y * 9 + 4}
          fontSize={10}
          fontWeight="700"
          fill={colors.textSecondary}
          textAnchor="middle"
        >
          R
        </SvgText>
        <Rect x={46} y={92} width={20} height={13} rx={3} fill={colors.textSecondary} />
        <Circle cx={56} cy={98.5} r={3.5} fill={colors.surfaceRaised} />
      </Svg>
    </View>
  );
}

export function CameraViewCard({ camera, note }: CameraViewCardProps) {
  if (camera === null || camera.view === 'unknown') {
    return (
      <View style={[styles.card, styles.placeholder]}>
        <Feather name="camera-off" size={20} color={colors.textTertiary} />
        <Text style={[styles.note, styles.placeholderText]}>
          {camera === null
            ? 'The camera position was not estimated for this analysis.'
            : 'Not enough frames between strokes to estimate the camera position.'}
        </Text>
      </View>
    );
  }

  const details = cameraDetails(camera);
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <TopDownSketch camera={camera} />
        <View style={styles.summary}>
          <View style={styles.titleRow}>
            <Feather name="camera" size={16} color={colors.accent} />
            <Text style={styles.title}>{cameraViewLabel(camera.view)}</Text>
          </View>
          <Text style={styles.estimate}>Estimated from your posture between strokes.</Text>
        </View>
      </View>
      {note && <Text style={styles.note}>{note}</Text>}
      <View style={styles.details}>
        {details.map((detail) => (
          <View key={detail.label} style={styles.detail}>
            <Text style={styles.detailLabel}>{detail.label}</Text>
            <Text style={styles.detailValue}>{detail.value}</Text>
          </View>
        ))}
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
  placeholder: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'transparent',
    borderStyle: 'dashed',
    borderWidth: 1.5,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  summary: {
    flex: 1,
    gap: spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.label,
    fontSize: 17,
    color: colors.textPrimary,
  },
  estimate: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  note: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  placeholderText: {
    flex: 1,
  },
  details: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: spacing.md,
  },
  detail: {
    width: '50%',
    gap: 2,
  },
  detailLabel: {
    ...typography.eyebrow,
    fontSize: 11,
    color: colors.textTertiary,
  },
  detailValue: {
    ...typography.label,
    color: colors.textPrimary,
  },
});
