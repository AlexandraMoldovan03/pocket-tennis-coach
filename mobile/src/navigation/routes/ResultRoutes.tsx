import { ReplayScreen } from '../../screens/ReplayScreen';
import { ResultsScreen } from '../../screens/ResultsScreen';
import { colors } from '../../theme/colors';
import { RouteFrame } from '../RouteFrame';
import type { RootStackScreenProps } from '../types';
import { useStartAnalysis } from '../useStartAnalysis';

export function ResultsRoute({ navigation, route }: RootStackScreenProps<'Results'>) {
  const { result, videoUri } = route.params;
  const { start } = useStartAnalysis();
  const sessionId = result.sessionId;
  // Only an analysis made in this app session still has the clip: saved
  // sessions keep the measurements, not the video or the skeleton. Replay
  // also opens without a skeleton, showing the video alone.
  const canReplay = videoUri !== null;

  return (
    <RouteFrame>
      <ResultsScreen
        result={result}
        onBack={navigation.goBack}
        onNewVideo={start}
        onOpenReplay={canReplay ? (target) => navigation.navigate('Replay', { result, videoUri, target }) : null}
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
  const { result, videoUri, target } = route.params;

  return (
    <RouteFrame backgroundColor={colors.background}>
      <ReplayScreen result={result} videoUri={videoUri} target={target ?? null} onClose={navigation.goBack} />
    </RouteFrame>
  );
}
