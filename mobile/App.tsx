import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { analyzeVideo } from './src/features/analysis/analysisClient';
import type { AnalysisResult } from './src/features/analysis/types';
import type { LocalVideo, StrokeType } from './src/features/video/types';
import { pickVideo } from './src/features/video/videoPicker';
import { getSession } from './src/features/sessions/sessionsClient';
import type { StrokeSelection } from './src/features/sessions/types';
import { CompareScreen } from './src/screens/CompareScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { ReferenceCompareScreen } from './src/screens/ReferenceCompareScreen';
import { ReferencePickerScreen } from './src/screens/ReferencePickerScreen';
import { ResultsScreen } from './src/screens/ResultsScreen';
import { StrokePickerScreen } from './src/screens/StrokePickerScreen';
import { StrokeStackScreen } from './src/screens/StrokeStackScreen';
import { VideoSetupScreen } from './src/screens/VideoSetupScreen';
import { colors } from './src/theme/colors';

// A typed screen state replaces a navigation library while the app has few screens.
type Screen =
  | 'home'
  | 'videoSetup'
  | 'results'
  | 'history'
  | 'compare'
  | 'referencePicker'
  | 'referenceCompare'
  | 'strokePicker'
  | 'strokeStack';
// Where Back on the results screen returns to.
type ResultsOrigin = 'videoSetup' | 'history';

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [video, setVideo] = useState<LocalVideo | null>(null);
  const [strokeType, setStrokeType] = useState<StrokeType | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [resultsOrigin, setResultsOrigin] = useState<ResultsOrigin>('videoSetup');
  const [compareIds, setCompareIds] = useState<[string, string] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [referenceId, setReferenceId] = useState<string | null>(null);
  // Strokes chosen for the key-moment comparison; kept while moving between sessions.
  const [strokeSelection, setStrokeSelection] = useState<StrokeSelection[]>([]);
  // Guards against a second tap opening the library twice before state updates.
  const isPickingRef = useRef(false);
  const analysisAbortRef = useRef<AbortController | null>(null);

  async function selectVideo() {
    if (isPickingRef.current) {
      return;
    }
    isPickingRef.current = true;
    setIsPicking(true);
    setErrorMessage(null);

    const result = await pickVideo();

    isPickingRef.current = false;
    setIsPicking(false);

    // Canceling keeps whatever was on screen before.
    if (result.status === 'selected') {
      setVideo(result.video);
      setAnalysis(null);
      setScreen('videoSetup');
    } else if (result.status === 'error') {
      setErrorMessage(result.message);
    }
  }

  async function startAnalysis() {
    if (!video || !strokeType || isAnalyzing) {
      return;
    }
    const controller = new AbortController();
    analysisAbortRef.current = controller;
    setIsAnalyzing(true);
    setErrorMessage(null);

    const result = await analyzeVideo(video, strokeType, controller.signal);

    analysisAbortRef.current = null;
    setIsAnalyzing(false);
    if (result.status === 'success') {
      setAnalysis(result.result);
      setResultsOrigin('videoSetup');
      setScreen('results');
    } else if (result.status === 'error') {
      setErrorMessage(result.message);
    }
  }

  function cancelAnalysis() {
    analysisAbortRef.current?.abort();
  }

  function handleStrokeTypeChange(newStrokeType: StrokeType) {
    setStrokeType(newStrokeType);
    setAnalysis(null);
  }

  async function openSession(id: string) {
    setHistoryError(null);
    const result = await getSession(id);
    if (result.status === 'success') {
      setAnalysis(result.data);
      setResultsOrigin('history');
      setScreen('results');
    } else {
      setHistoryError(result.message);
    }
  }

  function openComparison(firstId: string, secondId: string) {
    setCompareIds([firstId, secondId]);
    setScreen('compare');
  }

  function goHome() {
    cancelAnalysis();
    setScreen('home');
    setVideo(null);
    setStrokeType(null);
    setAnalysis(null);
    setErrorMessage(null);
    setStrokeSelection([]);
  }

  function renderScreen() {
    if (screen === 'results' && analysis) {
      return (
        <ResultsScreen
          result={analysis}
          videoUri={resultsOrigin === 'videoSetup' ? (video?.uri ?? null) : null}
          onBack={() => setScreen(resultsOrigin === 'history' ? 'history' : 'videoSetup')}
          onNewVideo={selectVideo}
          onCompareWithReference={() => setScreen('referencePicker')}
          onCompareStrokes={() => setScreen('strokePicker')}
          onReferenceLabelChange={(label) =>
            setAnalysis((current) => (current ? { ...current, referenceLabel: label } : current))
          }
        />
      );
    }
    if (screen === 'strokePicker' && analysis?.sessionId) {
      return (
        <StrokePickerScreen
          currentSession={analysis}
          selection={strokeSelection}
          onSelectionChange={setStrokeSelection}
          onBack={() => setScreen('results')}
          onCompare={() => setScreen('strokeStack')}
        />
      );
    }
    if (screen === 'strokeStack' && strokeSelection.length >= 2) {
      return <StrokeStackScreen selection={strokeSelection} onBack={() => setScreen('strokePicker')} />;
    }
    if (screen === 'referencePicker' && analysis?.sessionId) {
      return (
        <ReferencePickerScreen
          sessionId={analysis.sessionId}
          onBack={() => setScreen('results')}
          onSelect={(id) => {
            setReferenceId(id);
            setScreen('referenceCompare');
          }}
        />
      );
    }
    if (screen === 'referenceCompare' && analysis?.sessionId && referenceId) {
      return (
        <ReferenceCompareScreen
          sessionId={analysis.sessionId}
          referenceId={referenceId}
          onBack={() => setScreen('referencePicker')}
        />
      );
    }
    if (screen === 'compare' && compareIds) {
      return (
        <CompareScreen
          firstId={compareIds[0]}
          secondId={compareIds[1]}
          onBack={() => setScreen('history')}
        />
      );
    }
    if (screen === 'history') {
      return (
        <HistoryScreen
          onBack={goHome}
          onOpenSession={openSession}
          onCompare={openComparison}
          errorMessage={historyError}
        />
      );
    }
    if (screen === 'videoSetup' && video) {
      return (
        <VideoSetupScreen
          video={video}
          strokeType={strokeType}
          onStrokeTypeChange={handleStrokeTypeChange}
          onChangeVideo={selectVideo}
          onBack={goHome}
          onAnalyze={startAnalysis}
          onCancelAnalysis={cancelAnalysis}
          isPicking={isPicking}
          isAnalyzing={isAnalyzing}
          errorMessage={errorMessage}
        />
      );
    }
    return (
      <HomeScreen
        onAnalyzePress={selectVideo}
        onHistoryPress={() => {
          setHistoryError(null);
          setScreen('history');
        }}
        errorMessage={errorMessage}
      />
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea}>{renderScreen()}</SafeAreaView>
      <StatusBar style="light" />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
