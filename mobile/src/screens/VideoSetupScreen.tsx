import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BackButton } from '../components/BackButton';
import { StrokeSelector } from '../components/StrokeSelector';
import { VideoDetails } from '../components/VideoDetails';
import { VideoPreview } from '../components/VideoPreview';
import { Button, Section } from '../components/ui';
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
  onAnalyze: () => void;
  onCancelAnalysis: () => void;
  isPicking: boolean;
  isAnalyzing: boolean;
  errorMessage: string | null;
};

export function VideoSetupScreen({
  video,
  strokeType,
  onStrokeTypeChange,
  onChangeVideo,
  onBack,
  onAnalyze,
  onCancelAnalysis,
  isPicking,
  isAnalyzing,
  errorMessage,
}: VideoSetupScreenProps) {
  const { width, height } = video.metadata;
  const aspectRatio = width !== null && height !== null ? width / height : null;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <BackButton onPress={onBack} accessibilityLabel="Back to home" />

      <View style={styles.hero}>
        <Text style={styles.eyebrow}>Video setup</Text>
        <Text style={styles.title} accessibilityRole="header">
          Review your clip
        </Text>
        <Text style={styles.description}>
          Check the video and tell us which stroke it shows. It is analysed on your computer, not
          in the cloud.
        </Text>
      </View>

      <VideoPreview key={video.uri} uri={video.uri} aspectRatio={aspectRatio} />

      <VideoDetails metadata={video.metadata} />

      <Section title="Stroke type">
        <StrokeSelector value={strokeType} onChange={onStrokeTypeChange} />
      </Section>

      <View style={styles.section}>
        {isAnalyzing ? (
          <View style={styles.progressCard} accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.accent} />
            <View style={styles.progressText}>
              <Text style={styles.progressTitle}>Analyzing your stroke…</Text>
              <Text style={styles.progressMessage}>
                Uploading and detecting body landmarks. Longer clips take longer.
              </Text>
            </View>
          </View>
        ) : (
          <Button
            label="Analyze Stroke"
            icon="activity"
            onPress={onAnalyze}
            disabled={strokeType === null}
          />
        )}
        {isAnalyzing ? (
          <Button variant="secondary" label="Cancel" icon="x" onPress={onCancelAnalysis} />
        ) : (
          <Button variant="secondary"
            label={isPicking ? 'Opening library…' : 'Change Video'}
            icon="refresh-cw"
            onPress={onChangeVideo}
            disabled={isPicking}
          />
        )}
        {errorMessage && (
          <Text style={styles.error} accessibilityRole="alert">
            {errorMessage}
          </Text>
        )}
        {strokeType === null && !isAnalyzing && (
          <Text style={styles.notice}>Select a stroke type to start the analysis.</Text>
        )}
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
  progressCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: 56,
    padding: spacing.lg,
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  progressText: {
    flex: 1,
    gap: spacing.xs,
  },
  progressTitle: {
    ...typography.label,
    color: colors.textPrimary,
  },
  progressMessage: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  error: {
    ...typography.caption,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  notice: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
