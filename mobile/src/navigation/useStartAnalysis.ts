import { StackActions, useNavigation } from '@react-navigation/native';
import { useCallback } from 'react';

import { useVideoPicker } from '../features/video/useVideoPicker';
import { useStrokeSelection } from './StrokeSelectionContext';

// Picks a video and opens the "Choose video" step with it. Used by the guidance
// step and by "Analyze another video" on Results: when that step is already in the
// stack, the app returns to it with the new video instead of stacking a second flow.
export function useStartAnalysis() {
  const navigation = useNavigation();
  const { pick, isPicking, errorMessage } = useVideoPicker();
  const { setSelection } = useStrokeSelection();

  const start = useCallback(async () => {
    const video = await pick();
    if (!video) {
      return;
    }
    setSelection([]);
    const routes = navigation.getState()?.routes ?? [];
    if (routes.some((route) => route.name === 'AnalyzeSelect')) {
      navigation.dispatch(StackActions.popTo('AnalyzeSelect', { video }));
    } else {
      navigation.navigate('AnalyzeSelect', { video });
    }
  }, [navigation, pick, setSelection]);

  return { start, isPicking, errorMessage };
}
