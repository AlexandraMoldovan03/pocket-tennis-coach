import { StyleSheet, Text, View } from 'react-native';

import { DominantHandControl } from '../../components/analyze/DominantHandControl';
import { FlowLayout } from '../../components/analyze/FlowLayout';
import { StrokeTypeList } from '../../components/analyze/StrokeTypeList';
import { VideoIssueList } from '../../components/analyze/VideoIssueList';
import { VideoThumbnail } from '../../components/analyze/VideoThumbnail';
import { Button, LargeTitle, Section } from '../../components/ui';
import type { DominantHand } from '../../features/analysis/types';
import { formatDuration, formatFileSize, formatResolution } from '../../features/video/formatMetadata';
import type { LocalVideo, StrokeType } from '../../features/video/types';
import type { VideoIssue } from '../../features/video/videoValidation';
import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { tabularNumbers, typography } from '../../theme/typography';

type AnalyzeReviewScreenProps = {
  video: LocalVideo;
  // Warnings only: a video with a blocking issue cannot reach this step.
  issues: VideoIssue[];
  strokeType: StrokeType;
  onStrokeTypeChange: (strokeType: StrokeType) => void;
  dominantHand: DominantHand;
  onDominantHandChange: (hand: DominantHand) => void;
  onChangeVideo: () => void;
  onStart: () => void;
  onBack: () => void;
  onCancel: () => void;
};

export function AnalyzeReviewScreen({
  video,
  issues,
  strokeType,
  onStrokeTypeChange,
  dominantHand,
  onDominantHandChange,
  onChangeVideo,
  onStart,
  onBack,
  onCancel,
}: AnalyzeReviewScreenProps) {
  const { metadata } = video;
  // The picker's file name is often a generated identifier, so the card shows the clip's facts instead.
  const duration = formatDuration(metadata.durationMs);
  const details = [formatResolution(metadata), formatFileSize(metadata.fileSizeBytes)]
    .filter((value): value is string => value !== null)
    .join(' · ');

  return (
    <FlowLayout
      step={3}
      onBack={onBack}
      onCancel={onCancel}
      footer={
        <>
          <Button label="Start Analysis" icon="activity" onPress={onStart} />
          <Text style={styles.note}>Analysed on your computer. Nothing is uploaded to the cloud.</Text>
        </>
      }
    >
      <LargeTitle title="Review" />

      <Section title="Video">
        <View style={styles.videoCard}>
          <VideoThumbnail uri={video.uri} width={60} height={80} />
          <View style={styles.videoText}>
            <Text style={styles.videoName} numberOfLines={1}>
              {duration ? `${duration} clip` : 'Selected clip'}
            </Text>
            {details.length > 0 && <Text style={styles.videoFacts}>{details}</Text>}
          </View>
          <Button variant="plain" label="Change" onPress={onChangeVideo} accessibilityLabel="Change video" />
        </View>
        <VideoIssueList issues={issues} />
      </Section>

      <Section title="Stroke" footer="Only forehands can be analysed for now.">
        <StrokeTypeList value={strokeType} onChange={onStrokeTypeChange} />
      </Section>

      <Section title="Racket hand" footer="The arm and knee on this side are measured.">
        <DominantHandControl value={dominantHand} onChange={onDominantHandChange} />
      </Section>
    </FlowLayout>
  );
}

const styles = StyleSheet.create({
  videoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  videoText: {
    flex: 1,
    gap: spacing.xxs,
  },
  videoName: {
    ...typography.headline,
    color: colors.textPrimary,
  },
  videoFacts: {
    ...typography.footnote,
    ...tabularNumbers,
    color: colors.textSecondary,
  },
  note: {
    ...typography.footnote,
    color: colors.textTertiary,
    textAlign: 'center',
  },
});
