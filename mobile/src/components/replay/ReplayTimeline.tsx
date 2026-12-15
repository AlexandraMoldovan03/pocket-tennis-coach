import { memo, useRef, useState } from 'react';
import { type GestureResponderEvent, StyleSheet, Text, View } from 'react-native';

import type { SwingResult } from '../../features/analysis/types';
import { type PlaybackClock, useClockValue } from '../../features/replay/playbackClock';
import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { tabularNumbers, typography } from '../../theme/typography';

type ReplayTimelineProps = {
  clock: PlaybackClock;
  durationMs: number;
  swings: SwingResult[];
  selectedStroke: number | null;
  disabled: boolean;
  // Called for a tap and continuously while dragging.
  onSeek: (timeMs: number) => void;
};

function formatClock(ms: number): string {
  const hundredths = Math.max(Math.floor(ms / 10), 0);
  const minutes = Math.floor(hundredths / 6000);
  const seconds = Math.floor((hundredths % 6000) / 100);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(hundredths % 100).padStart(2, '0')}`;
}

// The progress fill: the only part of the timeline that follows the clock.
function Progress({ clock, durationMs }: { clock: PlaybackClock; durationMs: number }) {
  // Whole thousandths of the bar are enough for a smooth fill.
  const permille = useClockValue(clock, (ms) => Math.round(Math.min(Math.max(ms / durationMs, 0), 1) * 1000));
  return <View style={[styles.progress, { width: `${permille / 10}%` }]} />;
}

// Elapsed time to the hundredth, so a single-frame step is visible even at
// high frame rates; re-rendered only when that hundredth changes.
export function ClockLabel({ clock, durationMs }: { clock: PlaybackClock; durationMs: number }) {
  const hundredths = useClockValue(clock, (ms) => Math.floor(ms / 10));
  return (
    <View
      style={styles.times}
      accessible
      accessibilityLabel={`${(hundredths / 100).toFixed(1)} of ${(durationMs / 1000).toFixed(1)} seconds`}
    >
      <Text style={styles.time}>{formatClock(hundredths * 10)}</Text>
      <Text style={styles.time}>{formatClock(durationMs)}</Text>
    </View>
  );
}

// A scrubber with one mark per detected stroke at its estimated contact. Tap
// or drag along it to move through the video; the selected stroke's mark is
// highlighted.
export const ReplayTimeline = memo(function ReplayTimeline({
  clock,
  durationMs,
  swings,
  selectedStroke,
  disabled,
  onSeek,
}: ReplayTimelineProps) {
  const [width, setWidth] = useState(0);
  const totalMs = Math.max(durationMs, 1);
  // The latest width, read inside the responder callbacks.
  const widthRef = useRef(0);

  function seekTo(event: GestureResponderEvent) {
    if (widthRef.current <= 0) {
      return;
    }
    const fraction = Math.min(Math.max(event.nativeEvent.locationX / widthRef.current, 0), 1);
    onSeek(fraction * totalMs);
  }

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Video timeline"
      accessibilityValue={{ min: 0, max: Math.round(totalMs / 1000), now: Math.round(clock.get() / 1000) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) =>
        onSeek(clock.get() + (event.nativeEvent.actionName === 'increment' ? 1000 : -1000))
      }
      onLayout={(event) => {
        widthRef.current = event.nativeEvent.layout.width;
        setWidth(event.nativeEvent.layout.width);
      }}
      onStartShouldSetResponder={() => !disabled}
      onMoveShouldSetResponder={() => !disabled}
      // Keep the drag even if the finger wanders off the bar vertically.
      onResponderTerminationRequest={() => false}
      onResponderGrant={seekTo}
      onResponderMove={seekTo}
      style={[styles.timeline, disabled && styles.disabled]}
    >
      <View style={styles.track}>
        <Progress clock={clock} durationMs={totalMs} />
      </View>
      {width > 0 &&
        swings.map((swing) => {
          const selected = swing.number === selectedStroke;
          return (
            <View
              key={swing.number}
              pointerEvents="none"
              style={[
                styles.tick,
                selected && styles.tickSelected,
                { left: Math.min(swing.impactMs / totalMs, 1) * width },
              ]}
            />
          );
        })}
    </View>
  );
});

const styles = StyleSheet.create({
  timeline: {
    height: 32,
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.4,
  },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
    overflow: 'hidden',
  },
  progress: {
    height: 4,
    backgroundColor: colors.accent,
  },
  tick: {
    position: 'absolute',
    top: 9,
    width: 3,
    height: 14,
    marginLeft: -1.5,
    borderRadius: radius.xs,
    backgroundColor: colors.textTertiary,
  },
  tickSelected: {
    top: 5,
    width: 5,
    height: 22,
    marginLeft: -2.5,
    backgroundColor: colors.caution,
  },
  times: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -spacing.xs,
  },
  time: {
    ...typography.caption,
    color: colors.textSecondary,
    ...tabularNumbers,
  },
});
