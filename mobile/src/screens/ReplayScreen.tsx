import Feather from '@expo/vector-icons/Feather';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ConfidenceBadge } from '../components/ConfidenceBadge';
import { ClockLabel, ReplayTimeline } from '../components/replay/ReplayTimeline';
import { SkeletonOverlay } from '../components/replay/SkeletonOverlay';
import { StrokeMeasurementStrip } from '../components/replay/StrokeMeasurementStrip';
import { EmptyState, SegmentedControl, type SegmentOption } from '../components/ui';
import { confidenceFor, LOW_CONFIDENCE_WARNING } from '../features/analysis/confidencePresentation';
import { racketFor } from '../features/analysis/measurements';
import { activeSwing, CONTACT_LABEL_MS, jumpTargetMs, neighbourStroke } from '../features/analysis/poseTrack';
import type { AnalysisResult } from '../features/analysis/types';
import type { ReplayTarget } from '../features/replay/feedbackTarget';
import { createPlaybackClock, type PlaybackClock, useClockValue } from '../features/replay/playbackClock';
import { colors } from '../theme/colors';
import { layout, radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type ReplayScreenProps = {
  result: AnalysisResult;
  videoUri: string;
  // Where to open, paused; null starts at the beginning of the clip.
  target: ReplayTarget | null;
  onClose: () => void;
};

type Speed = 1 | 0.5 | 0.25;
const SPEED_OPTIONS: SegmentOption<Speed>[] = [
  { value: 1, label: '1×', accessibilityLabel: 'Normal speed' },
  { value: 0.5, label: '0.5×', accessibilityLabel: 'Half speed' },
  { value: 0.25, label: '0.25×', accessibilityLabel: 'Quarter speed' },
];

// The user's own clip, full screen, with the skeleton the pose model found,
// stroke-by-stroke navigation and the selected stroke's measurements.
//
// Playback time lives in a PlaybackClock, not in this component's state, so
// playing the video does not re-render the screen; see playbackClock.ts.
export function ReplayScreen({ result, videoUri, target, onClose }: ReplayScreenProps) {
  const { video, swings, poseTrack } = result;
  const durationMs = Math.max(video.durationMs, 1);
  // Frame stepping needs the frame rate; without it the step buttons are hidden.
  const frameMs = video.fps > 0 ? 1000 / video.fps : null;

  const clock = useMemo(createPlaybackClock, []);
  const player = useVideoPlayer(videoUri, (newPlayer) => {
    newPlayer.loop = true;
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const [speed, setSpeed] = useState<Speed>(1);
  const [showSkeleton, setShowSkeleton] = useState(poseTrack !== null);
  const [selectedStroke, setSelectedStroke] = useState<number | null>(target?.stroke ?? null);
  const [, setMounted] = useState(false);

  // A short local file can be ready before the status listener is attached,
  // so the player's own status is read too (refreshed by this mount effect).
  useEffect(() => setMounted(true), []);
  const currentStatus = status === 'idle' || status === 'loading' ? player.status : status;
  const ready = currentStatus === 'readyToPlay';
  const failed = currentStatus === 'error';

  // While playing, copy the player's time into the clock once per display
  // frame (the time-update event is too coarse for the skeleton to stay on
  // the body). Nothing runs while paused.
  useEffect(() => {
    clock.set(player.currentTime * 1000);
    if (!isPlaying) {
      return;
    }
    let handle = 0;
    const tick = () => {
      clock.set(player.currentTime * 1000);
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [clock, isPlaying, player]);

  // The stroke on screen, re-evaluated per frame but only re-rendering this
  // screen when it changes. The last stroke stays selected in the gaps
  // between strokes, so its measurements remain visible.
  const activeStroke = useClockValue(clock, (ms) => activeSwing(swings, ms)?.number ?? null);
  useEffect(() => {
    if (activeStroke !== null) {
      setSelectedStroke(activeStroke);
    }
  }, [activeStroke]);

  const seek = useCallback(
    (targetMs: number) => {
      const clamped = Math.min(Math.max(targetMs, 0), durationMs);
      player.currentTime = clamped / 1000;
      clock.set(clamped);
    },
    [clock, durationMs, player],
  );

  // Open at the requested moment. The player ignores seeks until the clip is
  // ready, and later status changes must not jump back here.
  const openedAtTarget = useRef(false);
  useEffect(() => {
    if (ready && target && !openedAtTarget.current) {
      openedAtTarget.current = true;
      setSelectedStroke(target.stroke);
      seek(target.timeMs);
    }
  }, [ready, seek, target]);

  const seekFromTimeline = useCallback(
    (targetMs: number) => {
      seek(targetMs);
      setSelectedStroke(activeSwing(swings, targetMs)?.number ?? null);
    },
    [seek, swings],
  );

  function goToStroke(direction: -1 | 1) {
    const target = neighbourStroke(swings, selectedStroke, clock.get(), direction);
    if (target) {
      setSelectedStroke(target.number);
      seek(jumpTargetMs(swings, target.number));
    }
  }

  // One frame back or forward, paused. The target sits a quarter frame into
  // the frame so rounding cannot land on its neighbour.
  function stepFrame(direction: -1 | 1) {
    if (frameMs === null) {
      return;
    }
    player.pause();
    const index = Math.floor(clock.get() / frameMs + 0.5) + direction;
    seek(Math.max(index, 0) * frameMs + frameMs * 0.25);
  }

  function togglePlayback() {
    if (isPlaying) {
      player.pause();
    } else {
      player.play();
    }
  }

  function changeSpeed(next: Speed) {
    setSpeed(next);
    player.playbackRate = next;
  }

  const selectedSwing = swings.find((swing) => swing.number === selectedStroke) ?? null;
  const selectedConfidence = selectedSwing ? confidenceFor(result, selectedSwing.number) : null;
  const ordered = useMemo(() => [...swings].sort((a, b) => a.impactMs - b.impactMs), [swings]);
  const selectedIndex = selectedSwing ? ordered.indexOf(selectedSwing) : -1;
  const hasPrevious = neighbourStroke(swings, selectedStroke, clock.get(), -1) !== null;
  const hasNext = neighbourStroke(swings, selectedStroke, clock.get(), 1) !== null;

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close replay and return to results"
          onPress={onClose}
          hitSlop={spacing.sm}
          style={({ pressed }) => [styles.close, pressed && styles.pressed]}
        >
          <Feather name="chevron-down" size={24} color={colors.accent} />
          <Text style={styles.closeLabel}>Results</Text>
        </Pressable>
        <Text style={styles.strokeIndicator} accessibilityRole="header" numberOfLines={1}>
          {swings.length === 0
            ? 'No strokes detected'
            : selectedIndex >= 0
              ? `Stroke ${selectedIndex + 1} of ${swings.length}`
              : `${swings.length} ${swings.length === 1 ? 'stroke' : 'strokes'}`}
        </Text>
        {poseTrack ? (
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel="Skeleton overlay"
            accessibilityState={{ checked: showSkeleton }}
            onPress={() => setShowSkeleton((value) => !value)}
            hitSlop={spacing.sm}
            style={({ pressed }) => [styles.toggle, showSkeleton && styles.toggleOn, pressed && styles.pressed]}
          >
            <Feather name="activity" size={16} color={showSkeleton ? colors.onAccent : colors.textSecondary} />
            <Text style={[styles.toggleLabel, showSkeleton && styles.toggleLabelOn]}>Skeleton</Text>
          </Pressable>
        ) : (
          <View style={styles.togglePlaceholder} />
        )}
      </View>

      {/* The VideoView stays mounted whatever is drawn over it, so toggling the
          skeleton never reloads the video or moves its position. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? 'Pause video' : 'Play video'}
        onPress={togglePlayback}
        disabled={!ready}
        style={styles.stage}
      >
        <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} />
        {poseTrack && showSkeleton && ready && (
          <SkeletonOverlay
            clock={clock}
            track={poseTrack}
            videoWidth={video.width}
            videoHeight={video.height}
            highlightWrists={activeStroke !== null}
          />
        )}
        {ready && <ContactBadge clock={clock} result={result} />}
        {!ready && !failed && (
          <View style={styles.centered} pointerEvents="none">
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.stageText}>Loading video…</Text>
          </View>
        )}
        {failed && (
          <View style={styles.centered}>
            <EmptyState
              icon="video-off"
              title="Video can't be played"
              message="The clip could not be opened. It may have been removed from this device since the analysis. Your results are not affected."
            />
          </View>
        )}
        {/* Opened at a moment to look at: the hint would cover the player. */}
        {ready && !isPlaying && !target && (
          <View style={styles.playHint} pointerEvents="none">
            <Feather name="play" size={28} color={colors.textPrimary} />
          </View>
        )}
      </Pressable>

      <View style={styles.controls}>
        <ReplayTimeline
          clock={clock}
          durationMs={durationMs}
          swings={swings}
          selectedStroke={selectedStroke}
          disabled={!ready}
          onSeek={seekFromTimeline}
        />
        <ClockLabel clock={clock} durationMs={durationMs} />
        <View style={styles.transport}>
          <View style={styles.buttons}>
            <ControlButton
              icon="skip-back"
              label="Previous stroke"
              onPress={() => goToStroke(-1)}
              disabled={!ready || !hasPrevious}
            />
            {frameMs !== null && (
              <ControlButton
                icon="chevron-left"
                label="Previous frame"
                onPress={() => stepFrame(-1)}
                disabled={!ready}
              />
            )}
            <ControlButton
              icon={isPlaying ? 'pause' : 'play'}
              label={isPlaying ? 'Pause' : 'Play'}
              onPress={togglePlayback}
              disabled={!ready}
              primary
            />
            {frameMs !== null && (
              <ControlButton
                icon="chevron-right"
                label="Next frame"
                onPress={() => stepFrame(1)}
                disabled={!ready}
              />
            )}
            <ControlButton
              icon="skip-forward"
              label="Next stroke"
              onPress={() => goToStroke(1)}
              disabled={!ready || !hasNext}
            />
          </View>
        </View>
        <SegmentedControl
          options={SPEED_OPTIONS}
          value={speed}
          onChange={changeSpeed}
          accessibilityLabel="Playback speed"
        />
        {swings.length > 0 && (
          <View style={styles.confidence}>
            {selectedSwing && <ConfidenceBadge confidence={selectedConfidence} />}
          </View>
        )}
        {swings.length > 0 && (
          <StrokeMeasurementStrip
            swing={selectedSwing}
            racket={selectedSwing ? racketFor(result, selectedSwing.number) : null}
            hasRacketData={result.racket.length > 0}
          />
        )}
        {/* The warning takes the note's place, so the controls do not move when
            playback reaches a low-confidence stroke. */}
        {selectedConfidence?.level === 'low' ? (
          <Text style={[styles.note, styles.warning]} accessibilityRole="alert">
            {LOW_CONFIDENCE_WARNING}
          </Text>
        ) : (
          <Text style={styles.note}>
            {poseTrack
              ? 'The skeleton shows only joints the pose model saw clearly. Contact is estimated from peak wrist speed.'
              : 'No skeleton was returned for this analysis, so only the video is shown.'}
          </Text>
        )}
      </View>
    </View>
  );
}

// "Contact (est.)" over the video near each stroke's estimated contact.
function ContactBadge({ clock, result }: { clock: PlaybackClock; result: AnalysisResult }) {
  const atContact = useClockValue(clock, (ms) => {
    const swing = activeSwing(result.swings, ms);
    return swing !== null && Math.abs(ms - swing.impactMs) <= CONTACT_LABEL_MS;
  });
  if (!atContact) {
    return null;
  }
  return (
    <View style={styles.badge} pointerEvents="none">
      <Text style={styles.badgeText}>Contact (est.)</Text>
    </View>
  );
}

type ControlButtonProps = {
  icon: keyof typeof Feather.glyphMap;
  label: string;
  onPress: () => void;
  disabled: boolean;
  primary?: boolean;
};

function ControlButton({ icon, label, onPress, disabled, primary = false }: ControlButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      hitSlop={spacing.xs}
      style={({ pressed }) => [
        styles.control,
        primary && styles.controlPrimary,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Feather name={icon} size={primary ? 22 : 18} color={primary ? colors.onAccent : colors.textPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: spacing.md,
    paddingBottom: spacing.sm,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: layout.screenPadding,
    minHeight: layout.minTouchTarget,
  },
  close: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    minHeight: layout.minTouchTarget,
    minWidth: 96,
  },
  closeLabel: {
    ...typography.body,
    color: colors.accent,
  },
  strokeIndicator: {
    ...typography.label,
    color: colors.textPrimary,
    flexShrink: 1,
    textAlign: 'center',
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minWidth: 96,
    minHeight: 32,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceRaised,
  },
  toggleOn: {
    backgroundColor: colors.accent,
  },
  toggleLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  toggleLabelOn: {
    color: colors.onAccent,
  },
  togglePlaceholder: {
    minWidth: 96,
  },
  stage: {
    flex: 1,
    minHeight: 200,
    backgroundColor: colors.videoBackground,
  },
  centered: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: layout.screenPadding,
  },
  stageText: {
    ...typography.caption,
    color: colors.textSecondary,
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
    backgroundColor: colors.overlay,
  },
  badge: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.caution,
  },
  badgeText: {
    ...typography.caption,
    color: colors.onAccent,
  },
  controls: {
    gap: spacing.md,
    paddingHorizontal: layout.screenPadding,
  },
  confidence: {
    minHeight: 24,
  },
  warning: {
    color: colors.caution,
  },
  transport: {
    alignItems: 'center',
  },
  buttons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  control: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
  },
  controlPrimary: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.accent,
  },
  pressed: {
    opacity: 0.6,
  },
  disabled: {
    opacity: 0.35,
  },
  note: {
    ...typography.caption,
    color: colors.textTertiary,
  },
});
