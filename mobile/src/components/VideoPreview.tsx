import Feather from '@expo/vector-icons/Feather';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type VideoPreviewProps = {
  uri: string;
  // Width / height of the video, when known. Portrait clips are letterboxed
  // inside a 3:4 frame so the preview never pushes the controls off screen.
  aspectRatio: number | null;
};

const MIN_ASPECT_RATIO = 3 / 4;
const DEFAULT_ASPECT_RATIO = 16 / 9;

// The player reads the local file directly; the parent remounts this component
// (via `key`) when the video changes, so each player is released with it.
export function VideoPreview({ uri, aspectRatio }: VideoPreviewProps) {
  const player = useVideoPlayer(uri, (newPlayer) => {
    newPlayer.loop = true;
  });
  const { status, error } = useEvent(player, 'statusChange', { status: player.status });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });

  const frameAspectRatio = Math.max(aspectRatio ?? DEFAULT_ASPECT_RATIO, MIN_ASPECT_RATIO);
  const hasError = status === 'error';

  function togglePlayback() {
    if (isPlaying) {
      player.pause();
    } else {
      player.play();
    }
  }

  return (
    <View style={styles.container}>
      <View style={[styles.frame, { aspectRatio: frameAspectRatio }]}>
        {!hasError && (
          <VideoView
            player={player}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            nativeControls
          />
        )}
        {status === 'loading' && (
          <View style={styles.overlay} pointerEvents="none">
            <ActivityIndicator color={colors.accent} />
          </View>
        )}
        {hasError && (
          <View style={styles.overlay} accessibilityRole="alert">
            <Feather name="alert-circle" size={28} color={colors.textSecondary} />
            <Text style={styles.errorTitle}>This video can't be played</Text>
            <Text style={styles.errorMessage}>
              {error?.message ?? 'The format may not be supported.'} Try choosing a different video.
            </Text>
          </View>
        )}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? 'Pause video' : 'Play video'}
        disabled={status !== 'readyToPlay'}
        onPress={togglePlayback}
        style={({ pressed }) => [
          styles.playButton,
          pressed && styles.playButtonPressed,
          status !== 'readyToPlay' && styles.playButtonDisabled,
        ]}
      >
        <Feather name={isPlaying ? 'pause' : 'play'} size={18} color={colors.textPrimary} />
        <Text style={styles.playLabel}>{isPlaying ? 'Pause' : 'Play'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  frame: {
    width: '100%',
    backgroundColor: colors.videoBackground,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
    backgroundColor: colors.surface,
  },
  errorTitle: {
    ...typography.label,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  errorMessage: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  playButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.xl,
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  playButtonPressed: {
    backgroundColor: colors.border,
  },
  playButtonDisabled: {
    opacity: 0.4,
  },
  playLabel: {
    ...typography.label,
    color: colors.textPrimary,
  },
});
