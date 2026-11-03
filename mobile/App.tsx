import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import type { LocalVideo, StrokeType } from './src/features/video/types';
import { pickVideo } from './src/features/video/videoPicker';
import { HomeScreen } from './src/screens/HomeScreen';
import { VideoSetupScreen } from './src/screens/VideoSetupScreen';
import { colors } from './src/theme/colors';

// A typed screen state replaces a navigation library while the app has two screens.
type Screen = 'home' | 'videoSetup';

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [video, setVideo] = useState<LocalVideo | null>(null);
  const [strokeType, setStrokeType] = useState<StrokeType | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  // Guards against a second tap opening the library twice before state updates.
  const isPickingRef = useRef(false);

  async function selectVideo() {
    if (isPickingRef.current) {
      return;
    }
    isPickingRef.current = true;
    setIsPicking(true);
    setPickError(null);

    const result = await pickVideo();

    isPickingRef.current = false;
    setIsPicking(false);

    // Canceling keeps whatever was on screen before.
    if (result.status === 'selected') {
      setVideo(result.video);
      setScreen('videoSetup');
    } else if (result.status === 'error') {
      setPickError(result.message);
    }
  }

  function handleBack() {
    setScreen('home');
    setVideo(null);
    setStrokeType(null);
    setPickError(null);
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea}>
        {screen === 'videoSetup' && video ? (
          <VideoSetupScreen
            video={video}
            strokeType={strokeType}
            onStrokeTypeChange={setStrokeType}
            onChangeVideo={selectVideo}
            onBack={handleBack}
            isPicking={isPicking}
            errorMessage={pickError}
          />
        ) : (
          <HomeScreen onAnalyzePress={selectVideo} errorMessage={pickError} />
        )}
      </SafeAreaView>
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
