import { StyleSheet, Text, View } from 'react-native';

import { FlowLayout } from '../../components/analyze/FlowLayout';
import { VideoIssueList } from '../../components/analyze/VideoIssueList';
import { VideoDetails } from '../../components/VideoDetails';
import { VideoPreview } from '../../components/VideoPreview';
import { Button, LargeTitle } from '../../components/ui';
import type { LocalVideo } from '../../features/video/types';
import { hasBlockingIssue, type VideoIssue } from '../../features/video/videoValidation';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

type AnalyzeSelectScreenProps = {
  video: LocalVideo;
  issues: VideoIssue[];
  onReplace: () => void;
  onContinue: () => void;
  onBack: () => void;
  onCancel: () => void;
  isPicking: boolean;
  errorMessage: string | null;
};

export function AnalyzeSelectScreen({
  video,
  issues,
  onReplace,
  onContinue,
  onBack,
  onCancel,
  isPicking,
  errorMessage,
}: AnalyzeSelectScreenProps) {
  const { width, height } = video.metadata;
  const aspectRatio = width !== null && height !== null ? width / height : null;
  const blocked = hasBlockingIssue(issues);

  return (
    <FlowLayout
      step={2}
      onBack={onBack}
      onCancel={onCancel}
      footer={
        <Button
          label="Continue"
          icon="arrow-right"
          onPress={onContinue}
          disabled={blocked}
          accessibilityHint={blocked ? 'Choose another video first' : undefined}
        />
      }
    >
      <LargeTitle title="Your video" />
      <VideoPreview key={video.uri} uri={video.uri} aspectRatio={aspectRatio} />
      <VideoDetails metadata={video.metadata} />
      <VideoIssueList issues={issues} />
      <View style={styles.replace}>
        <Button
          variant={blocked ? 'secondary' : 'plain'}
          label="Replace Video"
          icon="refresh-cw"
          onPress={onReplace}
          loading={isPicking}
        />
        {errorMessage && (
          <Text style={styles.error} accessibilityRole="alert">
            {errorMessage}
          </Text>
        )}
      </View>
    </FlowLayout>
  );
}

const styles = StyleSheet.create({
  replace: {
    gap: spacing.sm,
  },
  error: {
    ...typography.footnote,
    color: colors.danger,
    textAlign: 'center',
  },
});
