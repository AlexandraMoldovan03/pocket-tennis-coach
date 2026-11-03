import Feather from '@expo/vector-icons/Feather';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SecondaryButton } from '../components/SecondaryButton';
import { StrokeSelector } from '../components/StrokeSelector';
import { VideoDetails } from '../components/VideoDetails';
import { VideoPreview } from '../components/VideoPreview';
import type { LocalVideo, StrokeType } from '../features/video/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type VideoSetupScreenProps = {
  video: LocalVideo;
  strokeType: StrokeType | null;
  onStrokeTypeChange: (strokeType: StrokeType) => void;
  onChangeVideo: () => void;
  onBack: () => void;
  isPicking: boolean;
  errorMessage: string | null;
};

export function VideoSetupScreen({
  video,
  strokeType,
  onStrokeTypeChange,
  onChangeVideo,
  onBack,
  isPicking,
  errorMessage,
}: VideoSetupScreenProps) {
  const { width, height } = video.metadata;
  const aspectRatio = width !== null && height !== null ? width / height : null;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to home"
          onPress={onBack}
          hitSlop={spacing.sm}
          style={({ pressed }) => [styles.backButton, pressed && styles.backButtonPressed]}
        >
          <Feather name="chevron-left" size={22} color={colors.textPrimary} />
          <Text style={styles.backLabel}>Back</Text>
        </Pressable>
      </View>

      <View style={styles.hero}>
        <Text style={styles.eyebrow}>Video setup</Text>
        <Text style={styles.title} accessibilityRole="header">
          Review your clip
        </Text>
        <Text style={styles.description}>
          Check the video and tell us which stroke it shows. The file stays on your phone.
        </Text>
      </View>

      <VideoPreview key={video.uri} uri={video.uri} aspectRatio={aspectRatio} />

      <VideoDetails metadata={video.metadata} />

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Stroke type</Text>
        <StrokeSelector value={strokeType} onChange={onStrokeTypeChange} />
      </View>

      <View style={styles.section}>
        <SecondaryButton
          label={isPicking ? 'Opening library…' : 'Change Video'}
          icon="refresh-cw"
          onPress={onChangeVideo}
          disabled={isPicking}
        />
        {errorMessage && (
          <Text style={styles.notice} accessibilityRole="alert">
            {errorMessage}
          </Text>
        )}
        <Text style={styles.notice}>
          Stroke analysis is not available yet. It will arrive in a future version.
        </Text>
      </View>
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
  topBar: {
    flexDirection: 'row',
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 44,
    paddingLeft: spacing.sm,
    paddingRight: spacing.lg,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  backButtonPressed: {
    backgroundColor: colors.surfaceRaised,
  },
  backLabel: {
    ...typography.label,
    fontSize: 15,
    color: colors.textPrimary,
  },
  hero: {
    gap: spacing.sm,
  },
  eyebrow: {
    ...typography.eyebrow,
    color: colors.accent,
  },
  title: {
    ...typography.display,
    fontSize: 32,
    lineHeight: 38,
    color: colors.textPrimary,
  },
  description: {
    ...typography.body,
    color: colors.textSecondary,
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.title,
    color: colors.textPrimary,
  },
  notice: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
