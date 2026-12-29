import { StyleSheet, View } from 'react-native';

import { cameraViewLabel } from '../../features/analysis/cameraViewPresentation';
import { allLowConfidence, confidenceSummary } from '../../features/analysis/confidencePresentation';
import { groupOf } from '../../features/analysis/feedbackPresentation';
import type { AnalysisResult } from '../../features/analysis/types';
import { spacing } from '../../theme/spacing';
import { StatusBadge } from '../ui';

type DataQualityRowProps = {
  result: AnalysisResult;
};

// What the recording gave the analysis to work with, from values the result
// already contains. The recording notes themselves are in the feedback list.
export function DataQualityRow({ result }: DataQualityRowProps) {
  const { video } = result;
  const notes = result.feedback.filter((item) => item.id !== 'camera_view' && groupOf(item) === 'limitation').length;
  const camera = result.cameraView;
  const confidence = confidenceSummary(result);

  return (
    <View style={styles.row} accessibilityLabel="Recording quality">
      <StatusBadge label={`${video.width} × ${video.height}`} icon="film" />
      {video.fps > 0 && <StatusBadge label={`${Math.round(video.fps)} fps`} />}
      {camera && <StatusBadge label={cameraViewLabel(camera.view)} icon="camera" />}
      {confidence && (
        <StatusBadge
          label={`Confidence: ${confidence}`}
          icon="shield"
          tone={allLowConfidence(result) ? 'caution' : 'neutral'}
        />
      )}
      <StatusBadge
        label={notes === 0 ? 'No recording notes' : `${notes} recording ${notes === 1 ? 'note' : 'notes'}`}
        icon={notes === 0 ? 'check' : 'info'}
        tone={notes === 0 ? 'neutral' : 'limitation'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
});
