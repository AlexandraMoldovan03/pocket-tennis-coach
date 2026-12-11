import { ScrollView, StyleSheet } from 'react-native';

import { SkeletonPlayer } from '../../components/SkeletonPlayer';
import { CloseButton } from '../../components/CloseButton';
import { LargeTitle } from '../../components/ui';
import { ResultsScreen } from '../../screens/ResultsScreen';
import { colors } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { RouteFrame } from '../RouteFrame';
import type { RootStackScreenProps } from '../types';
import { useStartAnalysis } from '../useStartAnalysis';

export function ResultsRoute({ navigation, route }: RootStackScreenProps<'Results'>) {
  const { result, videoUri } = route.params;
  const { start } = useStartAnalysis();
  const sessionId = result.sessionId;
  // Only an analysis made in this app session has both the clip and the pose track.
  const canReplay = videoUri !== null && result.poseTrack !== null && result.poseTrack !== undefined;

  return (
    <RouteFrame>
      <ResultsScreen
        result={result}
        onBack={navigation.goBack}
        onNewVideo={start}
        onOpenReplay={canReplay ? () => navigation.navigate('Replay', { result, videoUri }) : null}
        onCompareWithReference={() => sessionId && navigation.navigate('ReferencePicker', { sessionId })}
        onCompareStrokes={() => sessionId && navigation.navigate('StrokePicker', { session: result })}
        onReferenceLabelChange={(label) =>
          navigation.setParams({ result: { ...result, referenceLabel: label } })
        }
      />
    </RouteFrame>
  );
}

// Full-screen replay, presented over Results; closing it returns to the same scroll position.
export function ReplayRoute({ navigation, route }: RootStackScreenProps<'Replay'>) {
  const { result, videoUri } = route.params;
  const { video, swings, poseTrack } = result;

  return (
    <RouteFrame backgroundColor={colors.background}>
      <ScrollView contentContainerStyle={styles.replay}>
        <CloseButton onPress={navigation.goBack} accessibilityLabel="Close replay" />
        <LargeTitle eyebrow="Replay" title="Skeleton overlay" />
        {poseTrack && (
          <SkeletonPlayer
            uri={videoUri}
            track={poseTrack}
            swings={swings}
            videoWidth={video.width}
            videoHeight={video.height}
            durationMs={video.durationMs}
          />
        )}
      </ScrollView>
    </RouteFrame>
  );
}

const styles = StyleSheet.create({
  replay: {
    gap: spacing.xl,
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
  },
});
