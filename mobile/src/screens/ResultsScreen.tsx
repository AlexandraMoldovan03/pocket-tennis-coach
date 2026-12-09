import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { BackButton } from '../components/BackButton';
import { CameraViewCard } from '../components/CameraViewCard';
import { FeedbackSection } from '../components/FeedbackSection';
import { ReferenceCard } from '../components/ReferenceCard';
import { SkeletonPlayer } from '../components/SkeletonPlayer';
import { StatTile } from '../components/StatTile';
import { SwingCard } from '../components/SwingCard';
import { Button, EmptyState, Section } from '../components/ui';
import type { AnalysisResult } from '../features/analysis/types';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type ResultsScreenProps = {
  result: AnalysisResult;
  // The analysed video on this device; null for sessions opened from the history.
  videoUri: string | null;
  onBack: () => void;
  onNewVideo: () => void;
  // Opens the reference picker for this saved session.
  onCompareWithReference: () => void;
  // Opens the stroke picker for the side-by-side key-moment comparison.
  onCompareStrokes: () => void;
  onReferenceLabelChange: (label: string | null) => void;
};

const STROKE_LABELS = { forehand: 'Forehand', backhand: 'Backhand', serve: 'Serve' } as const;

export function ResultsScreen({
  result,
  videoUri,
  onBack,
  onNewVideo,
  onCompareWithReference,
  onCompareStrokes,
  onReferenceLabelChange,
}: ResultsScreenProps) {
  const { swings, video } = result;
  // The camera-view note is shown in the camera card rather than in the list.
  const cameraNote = result.feedback.find((item) => item.id === 'camera_view') ?? null;
  const feedback = result.feedback.filter((item) => item.id !== 'camera_view');
  const posePercent = video.frames > 0 ? Math.round((video.framesWithPose / video.frames) * 100) : 0;
  const averageSpeed =
    swings.length > 0
      ? swings.reduce((sum, swing) => sum + swing.peakWristSpeedMpsEst, 0) / swings.length
      : null;

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      // The reference name field sits low on the screen; keep it above the keyboard.
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
    >
      <BackButton onPress={onBack} accessibilityLabel="Back to video setup" />

      <View style={styles.hero}>
        <Text style={styles.eyebrow}>{STROKE_LABELS[result.strokeType]} analysis</Text>
        <Text style={styles.title} accessibilityRole="header">
          Your results
        </Text>
        <Text style={styles.description}>
          Analysed {(video.durationMs / 1000).toFixed(1)} s of video in{' '}
          {(result.processingMs / 1000).toFixed(1)} s.
        </Text>
      </View>

      <View style={styles.row}>
        <StatTile label="Swings" value={swings.length.toString()} />
        <StatTile label="Pose found" value={posePercent.toString()} unit="%" />
        <StatTile label="Avg wrist speed" value={averageSpeed?.toFixed(1) ?? null} unit="m/s" />
      </View>

      {videoUri && result.poseTrack && (
        <Section title="Replay">
          <SkeletonPlayer
            uri={videoUri}
            track={result.poseTrack}
            swings={swings}
            videoWidth={video.width}
            videoHeight={video.height}
            durationMs={video.durationMs}
          />
        </Section>
      )}

      <Section title="Feedback">
        <FeedbackSection feedback={feedback} />
      </Section>

      <Section title="Camera setup">
        <CameraViewCard camera={result.cameraView} note={cameraNote?.message ?? null} />
      </Section>

      {result.sessionId && (
        <Section title="Reference">
          <ReferenceCard
            key={result.sessionId}
            sessionId={result.sessionId}
            initialLabel={result.referenceLabel}
            onCompare={onCompareWithReference}
            onLabelChange={onReferenceLabelChange}
          />
        </Section>
      )}

      <Section title="Swings">
        {result.sessionId && swings.length > 0 && (
          <Button variant="secondary" label="Compare Strokes Side by Side" icon="layers" onPress={onCompareStrokes} />
        )}
        {swings.length === 0 ? (
          <EmptyState
            icon="search"
            message="No swings were detected. Make sure your whole body and racket arm are visible."
          />
        ) : (
          swings.map((swing) => (
            <SwingCard
              key={swing.number}
              swing={swing}
              racket={result.racket.find((item) => item.number === swing.number) ?? null}
              check={result.strokeChecks.find((item) => item.number === swing.number) ?? null}
            />
          ))
        )}
      </Section>

      <Text style={styles.disclaimer}>
        Measurements are estimated by MediaPipe from a single 2D video. Impact is approximated as
        the moment of peak wrist speed; the ball is not tracked. Racket values come from a box detector, in
        % of body height in the image, so they depend on the camera angle (most reliable from the side). Heuristic recommendations use
        thresholds that have not yet been validated by a coach.
      </Text>

      <Button variant="secondary" label="Analyze Another Video" icon="video" onPress={onNewVideo} />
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
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  disclaimer: {
    ...typography.caption,
    color: colors.textTertiary,
  },
});
