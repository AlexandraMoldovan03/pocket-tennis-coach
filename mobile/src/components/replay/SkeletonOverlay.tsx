import { memo, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';

import { NOSE_ID, poseAt, SKELETON_BONES, WRIST_IDS } from '../../features/analysis/poseTrack';
import type { PoseTrack } from '../../features/analysis/types';
import { type PlaybackClock, useClockValue } from '../../features/replay/playbackClock';
import { colors } from '../../theme/colors';

type SkeletonOverlayProps = {
  clock: PlaybackClock;
  track: PoseTrack;
  // Decoded frame size from the analysis; the pose coordinates are fractions of it.
  videoWidth: number;
  videoHeight: number;
  // Wrists are highlighted while a stroke is on screen.
  highlightWrists: boolean;
};

// The skeleton the pose model found, drawn over the video.
//
// It fills the same box as the VideoView. The viewBox has the video's own
// size and SVG's default "meet" fit, which is the same rule as the video's
// contentFit "contain": both are scaled to fit and centred, so a point at a
// fraction of the frame lands on the same pixel of the picture whatever the
// shape of the screen. This is the only component that re-renders on every
// display frame during playback.
export const SkeletonOverlay = memo(function SkeletonOverlay({
  clock,
  track,
  videoWidth,
  videoHeight,
  highlightWrists,
}: SkeletonOverlayProps) {
  const timeMs = useClockValue(clock, (ms) => ms);
  const frame = useMemo(() => poseAt(track, timeMs), [track, timeMs]);
  const width = videoWidth > 0 ? videoWidth : 1;
  const height = videoHeight > 0 ? videoHeight : 1;
  const strokeWidth = Math.max(width, height) * 0.006;

  if (!frame || frame.size === 0) {
    return null;
  }

  return (
    <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${width} ${height}`} pointerEvents="none">
      {SKELETON_BONES.map(([from, to]) => {
        const a = frame.get(from);
        const b = frame.get(to);
        // A bone is drawn only when both of its joints were seen.
        if (!a || !b) {
          return null;
        }
        return (
          <Line
            key={`${from}-${to}`}
            x1={a.x * width}
            y1={a.y * height}
            x2={b.x * width}
            y2={b.y * height}
            stroke={colors.accent}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            opacity={0.9}
          />
        );
      })}
      {[...frame.entries()].map(([id, point]) => {
        const isWrist = WRIST_IDS.includes(id);
        return (
          <Circle
            key={id}
            cx={point.x * width}
            cy={point.y * height}
            r={strokeWidth * (isWrist ? 1.6 : id === NOSE_ID ? 1.3 : 1)}
            fill={isWrist && highlightWrists ? colors.caution : colors.textPrimary}
          />
        );
      })}
    </Svg>
  );
});
