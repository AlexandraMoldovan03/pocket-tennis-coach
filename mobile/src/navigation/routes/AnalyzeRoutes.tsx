import { StackActions, usePreventRemove } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { analyzeVideo } from '../../features/analysis/analysisClient';
import type { AnalysisResult } from '../../features/analysis/types';
import { setPreference, usePreferences } from '../../features/settings/preferences';
import type { LocalVideo, StrokeType } from '../../features/video/types';
import { useVideoPicker } from '../../features/video/useVideoPicker';
import { validateVideo } from '../../features/video/videoValidation';
import { AnalyzeGuideScreen } from '../../screens/analyze/AnalyzeGuideScreen';
import { AnalyzeReviewScreen } from '../../screens/analyze/AnalyzeReviewScreen';
import { AnalyzeRunScreen, type RunState } from '../../screens/analyze/AnalyzeRunScreen';
import { AnalyzeSelectScreen } from '../../screens/analyze/AnalyzeSelectScreen';
import { RouteFrame } from '../RouteFrame';
import type { RootStackScreenProps } from '../types';
import { useStartAnalysis } from '../useStartAnalysis';

type FlowNavigation = RootStackScreenProps<'AnalyzeGuide'>['navigation'];

// Cancel leaves every Analyze step at once and returns to where the flow began
// (Home, or the Results it was started from).
function useExitFlow(navigation: Pick<FlowNavigation, 'getState' | 'dispatch'>) {
  return useCallback(() => {
    const routes = navigation.getState().routes;
    let count = 0;
    for (let index = routes.length - 1; index >= 0 && routes[index].name.startsWith('Analyze'); index -= 1) {
      count += 1;
    }
    if (count > 0) {
      navigation.dispatch(StackActions.pop(count));
    }
  }, [navigation]);
}

export function AnalyzeGuideRoute({ navigation }: RootStackScreenProps<'AnalyzeGuide'>) {
  const { start, isPicking, errorMessage } = useStartAnalysis();
  const { dominantHand, hidesFilmingGuide } = usePreferences();
  const exitFlow = useExitFlow(navigation);
  return (
    <RouteFrame>
      <AnalyzeGuideScreen
        dominantHand={dominantHand}
        onDominantHandChange={(hand) => setPreference('dominantHand', hand)}
        hidesGuide={hidesFilmingGuide}
        onHidesGuideChange={(hides) => setPreference('hidesFilmingGuide', hides)}
        onChooseVideo={start}
        onCancel={exitFlow}
        isPicking={isPicking}
        errorMessage={errorMessage}
      />
    </RouteFrame>
  );
}

export function AnalyzeSelectRoute({ navigation, route }: RootStackScreenProps<'AnalyzeSelect'>) {
  const [video, setVideo] = useState<LocalVideo>(route.params.video);
  const picker = useVideoPicker();
  const exitFlow = useExitFlow(navigation);
  const issues = useMemo(() => validateVideo(video), [video]);

  // "Analyze another video" on Results returns here with a new video.
  useEffect(() => {
    setVideo(route.params.video);
  }, [route.params.video]);

  async function replace() {
    const picked = await picker.pick();
    if (picked) {
      setVideo(picked);
    }
  }

  return (
    <RouteFrame>
      <AnalyzeSelectScreen
        video={video}
        issues={issues}
        onReplace={replace}
        onContinue={() => navigation.navigate('AnalyzeReview', { video })}
        onBack={navigation.goBack}
        onCancel={exitFlow}
        isPicking={picker.isPicking}
        errorMessage={picker.errorMessage}
      />
    </RouteFrame>
  );
}

export function AnalyzeReviewRoute({ navigation, route }: RootStackScreenProps<'AnalyzeReview'>) {
  const { video } = route.params;
  const [strokeType, setStrokeType] = useState<StrokeType>('forehand');
  const { dominantHand } = usePreferences();
  const exitFlow = useExitFlow(navigation);
  const warnings = useMemo(() => validateVideo(video).filter((issue) => issue.severity === 'warning'), [video]);
  // A double tap must not start two analyses.
  const isStartingRef = useRef(false);

  useEffect(() => navigation.addListener('focus', () => {
    isStartingRef.current = false;
  }), [navigation]);

  function start() {
    if (isStartingRef.current) {
      return;
    }
    isStartingRef.current = true;
    navigation.navigate('AnalyzeRun', { video, strokeType, dominantHand });
  }

  return (
    <RouteFrame>
      <AnalyzeReviewScreen
        video={video}
        issues={warnings}
        strokeType={strokeType}
        onStrokeTypeChange={setStrokeType}
        dominantHand={dominantHand}
        onDominantHandChange={(hand) => setPreference('dominantHand', hand)}
        onChangeVideo={navigation.goBack}
        onStart={start}
        onBack={navigation.goBack}
        onCancel={exitFlow}
      />
    </RouteFrame>
  );
}

// Starts the upload as soon as it opens. Results replaces this screen only after
// the server has returned a complete analysis, so Back from Results lands on Review.
export function AnalyzeRunRoute({ navigation, route }: RootStackScreenProps<'AnalyzeRun'>) {
  const { video, strokeType, dominantHand } = route.params;
  const fileSizeBytes = video.metadata.fileSizeBytes;
  const [state, setState] = useState<RunState>({ phase: 'working', elapsedSeconds: 0, fileSizeBytes });
  const abortRef = useRef<AbortController | null>(null);
  const resultRef = useRef<AnalysisResult | null>(null);
  const isRunning = state.phase === 'working' || state.phase === 'uploading' || state.phase === 'processing';
  const startedAtRef = useRef(Date.now());

  const run = useCallback(async () => {
    if (abortRef.current) {
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    startedAtRef.current = Date.now();
    setState({ phase: 'working', elapsedSeconds: 0, fileSizeBytes });
    let isProcessing = false;

    const result = await analyzeVideo(video, strokeType, dominantHand, controller.signal, (progress) => {
      if (progress.stage === 'uploading') {
        setState({ phase: 'uploading', sentBytes: progress.sentBytes, totalBytes: progress.totalBytes });
      } else if (!isProcessing) {
        isProcessing = true;
        setState({ phase: 'processing', elapsedSeconds: Math.floor((Date.now() - startedAtRef.current) / 1000) });
      }
    });

    abortRef.current = null;
    if (result.status === 'success') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      resultRef.current = result.result;
      setState({ phase: 'done' });
    } else if (result.status === 'error') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setState({ phase: 'error', message: result.message });
    }
    // 'canceled' only happens when the user stopped it, and the screen is already leaving.
  }, [dominantHand, fileSizeBytes, strokeType, video]);

  useEffect(() => {
    run();
    return () => abortRef.current?.abort();
  }, [run]);

  // Opens Results once the render with phase 'done' has switched off the leave
  // confirmation below; replacing in the same tick would trigger it.
  const isDone = state.phase === 'done';
  useEffect(() => {
    if (isDone && resultRef.current) {
      navigation.dispatch(StackActions.replace('Results', { result: resultRef.current, videoUri: video.uri }));
    }
  }, [isDone, navigation, video.uri]);

  // Real time since the analysis was sent; the server reports no processing progress.
  const showsElapsed = state.phase === 'working' || state.phase === 'processing';
  useEffect(() => {
    if (!showsElapsed) {
      return;
    }
    const timer = setInterval(() => {
      const elapsedSeconds = Math.floor((Date.now() - startedAtRef.current) / 1000);
      setState((current) =>
        current.phase === 'working' || current.phase === 'processing' ? { ...current, elapsedSeconds } : current,
      );
    }, 1000);
    return () => clearInterval(timer);
  }, [showsElapsed]);

  // Android back (and any other removal) asks before throwing away a running analysis.
  usePreventRemove(isRunning, ({ data }) => {
    Alert.alert('Stop waiting for results?', 'The app stops waiting. If the video was already sent, your computer may still finish the analysis and save it to History.', [
      { text: 'Keep Analyzing', style: 'cancel' },
      {
        text: 'Stop',
        style: 'destructive',
        onPress: () => {
          abortRef.current?.abort();
          navigation.dispatch(data.action);
        },
      },
    ]);
  });

  return (
    <RouteFrame>
      <AnalyzeRunScreen
        state={state}
        onStop={navigation.goBack}
        onRetry={run}
        onBackToReview={navigation.goBack}
      />
    </RouteFrame>
  );
}

