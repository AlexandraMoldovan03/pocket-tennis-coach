import Feather from '@expo/vector-icons/Feather';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';

import {
  activeSwing,
  CONTACT_LABEL_MS,
  jumpTargetMs,
  NOSE_ID,
  poseAt,
  SKELETON_BONES,
  WRIST_IDS,
} from '../features/analysis/poseTrack';
import type { PoseTrack, SwingResult } from '../features/analysis/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type SkeletonPlayerProps = {
  uri: string;
  track: PoseTrack;
  swings: SwingResult[];
  // Decoded frame size from the analysis; the pose coordinates are fractions of it.
  videoWidth: number;
  videoHeight: number;
  durationMs: number;
};

const SPEEDS = [1, 0.5, 0.25] as const;
const SPEED_LABELS: Record<(typeof SPEEDS)[number], string> = { 1: '1×', 0.5: '½×', 0.25: '¼×' };
const MIN_ASPECT_RATIO = 3 / 4;

// Plays the user's own video with the skeleton the pose model found drawn on top.
// Strokes are marked on the timeline; tapping one jumps to just before its contact.
export function SkeletonPlayer({ uri, track, swings, videoWidth, videoHeight, durationMs }: SkeletonPlayerProps) {
  const player = useVideoPlayer(uri, (newPlayer) => {
    newPlayer.loop = true;
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const [timeMs, setTimeMs] = useState(0);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [barWidth, setBarWidth] = useState(0);
  const [, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  // While playing, follow the player every display frame so the skeleton stays
  // on the body; the time-update event alone is too coarse for that.
  useEffect(() => {
    if (!isPlaying) {
      setTimeMs(player.currentTime * 1000);
      return;
    }
    let handle = 0;
    const tick = () => {
      setTimeMs(player.currentTime * 1000);
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [isPlaying, player]);

  const width = videoWidth > 0 ? videoWidth : 1;
  const height = videoHeight > 0 ? videoHeight : 1;
  const frame = useMemo(() => poseAt(track, timeMs), [track, timeMs]);
  const swing = activeSwing(swings, timeMs);
  const atContact = swing !== null && Math.abs(timeMs - swing.impactMs) <= CONTACT_LABEL_MS;
  const totalMs = Math.max(durationMs, 1);
  const strokeWidth = width * 0.007;
  // A short local file can become ready before the status listener is attached,
  // so the player's own status is read too (refreshed by the mount effect below).
  const ready = status === 'readyToPlay' || player.status === 'readyToPlay';

  function seek(targetMs: number) {
    const clamped = Math.min(Math.max(targetMs, 0), totalMs);
    player.currentTime = clamped / 1000;
    setTimeMs(clamped);
  }

  function togglePlayback() {
    if (isPlaying) {
      player.pause();
    } else {
      player.play();
    }
  }

  function changeSpeed(next: (typeof SPEEDS)[number]) {
    setSpeed(next);
    player.playbackRate = next;
  }

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? 'Pause video' : 'Play video'}
        onPress={togglePlayback}
        disabled={!ready}
        style={[styles.frame, { aspectRatio: Math.max(width / height, MIN_ASPECT_RATIO) }]}
      >
        <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} />
        {/* Same box and fit as the video, so fractions of the frame land on the body. */}
        <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${width} ${height}`} pointerEvents="none">
          {frame &&
            SKELETON_BONES.map(([from, to]) => {
              const a = frame.get(from);
              const b = frame.get(to);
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
          {frame &&
            [...frame.entries()].map(([id, point]) => {
              const isWrist = WRIST_IDS.includes(id);
              return (
                <Circle
                  key={id}
                  cx={point.x * width}
                  cy={point.y * height}
                  r={strokeWidth * (isWrist ? 1.6 : id === NOSE_ID ? 1.3 : 1)}
                  fill={isWrist && swing ? colors.caution : colors.textPrimary}
                />
              );
            })}
        </Svg>
        {swing && (
          <View style={[styles.badge, atContact && styles.badgeContact]} pointerEvents="none">
            <Text style={[styles.badgeText, atContact && styles.badgeTextContact]}>
              Stroke {swing.number}
              {atContact ? ' · contact (est.)' : ''}
            </Text>
          </View>
        )}
        {!ready && (
          <View style={styles.loading} pointerEvents="none">
            <ActivityIndicator color={colors.accent} />
          </View>
        )}
        {ready && !isPlaying && (
          <View style={styles.playHint} pointerEvents="none">
            <Feather name="play" size={28} color={colors.textPrimary} />
          </View>
        )}
      </Pressable>

      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel="Video timeline"
        accessibilityValue={{ min: 0, max: Math.round(totalMs / 1000), now: Math.round(timeMs / 1000) }}
        onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
        onPress={(event) => barWidth > 0 && seek((event.nativeEvent.locationX / barWidth) * totalMs)}
        style={styles.timeline}
        disabled={!ready}
      >
        <View style={styles.track}>
          <View style={[styles.progress, { width: `${Math.min(timeMs / totalMs, 1) * 100}%` }]} />
        </View>
        {swings.map((item) => (
          <View
            key={item.number}
            style={[
              styles.tick,
              { left: `${Math.min(item.impactMs / totalMs, 1) * 100}%` },
              swing?.number === item.number && styles.tickActive,
            ]}
          />
        ))}
      </Pressable>

      <View style={styles.controls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
          onPress={togglePlayback}
          disabled={!ready}
          style={({ pressed }) => [styles.iconButton, pressed && styles.pressed, !ready && styles.disabled]}
        >
          <Feather name={isPlaying ? 'pause' : 'play'} size={18} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.time}>
          {(timeMs / 1000).toFixed(1)} / {(totalMs / 1000).toFixed(1)} s
        </Text>
        <View style={styles.speeds} accessibilityRole="radiogroup">
          {SPEEDS.map((value) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ selected: speed === value }}
              accessibilityLabel={`Speed ${value}`}
              onPress={() => changeSpeed(value)}
              style={[styles.speed, speed === value && styles.speedSelected]}
            >
              <Text style={[styles.speedText, speed === value && styles.speedTextSelected]}>{SPEED_LABELS[value]}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {swings.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {swings.map((item) => (
            <Pressable
              key={item.number}
              accessibilityRole="button"
              accessibilityLabel={`Jump to stroke ${item.number}`}
              onPress={() => seek(jumpTargetMs(swings, item.number))}
              disabled={!ready}
              style={({ pressed }) => [
                styles.chip,
                swing?.number === item.number && styles.chipActive,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.chipText, swing?.number === item.number && styles.chipTextActive]}>
                Stroke {item.number}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <Text style={styles.note}>
        The skeleton is what the pose model detected in each frame; missing joints were not visible enough to
        place. Contact is estimated from peak wrist speed.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  frame: {
    width: '100%',
    backgroundColor: '#000000',
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playHint: {
    position: 'absolute',
    alignSelf: 'center',
    top: '50%',
    marginTop: -32,
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(7, 18, 13, 0.6)',
  },
  badge: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(7, 18, 13, 0.75)',
  },
  badgeContact: {
    backgroundColor: colors.caution,
  },
  badgeText: {
    ...typography.caption,
    color: colors.textPrimary,
  },
  badgeTextContact: {
    color: colors.onAccent,
  },
  timeline: {
    height: 28,
    justifyContent: 'center',
  },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  progress: {
    height: 4,
    backgroundColor: colors.accent,
  },
  tick: {
    position: 'absolute',
    top: 6,
    width: 3,
    height: 16,
    marginLeft: -1.5,
    borderRadius: 1.5,
    backgroundColor: colors.textTertiary,
  },
  tickActive: {
    backgroundColor: colors.caution,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderWidth: 1,
  },
  pressed: {
    backgroundColor: colors.border,
  },
  disabled: {
    opacity: 0.4,
  },
  time: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
    fontVariant: ['tabular-nums'],
  },
  speeds: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    padding: 2,
  },
  speed: {
    minWidth: 40,
    minHeight: 36,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  speedSelected: {
    backgroundColor: colors.accent,
  },
  speedText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  speedTextSelected: {
    color: colors.onAccent,
  },
  chips: {
    gap: spacing.sm,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderColor: colors.border,
    borderWidth: 1,
    backgroundColor: colors.surface,
  },
  chipActive: {
    borderColor: colors.caution,
    backgroundColor: colors.cautionSoft,
  },
  chipText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  chipTextActive: {
    color: colors.caution,
  },
  note: {
    ...typography.caption,
    color: colors.textTertiary,
  },
});
