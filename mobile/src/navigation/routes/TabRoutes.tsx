import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { getSession } from '../../features/sessions/sessionsClient';
import { usePreferences } from '../../features/settings/preferences';
import { HistoryScreen } from '../../screens/HistoryScreen';
import { HomeScreen } from '../../screens/HomeScreen';
import { ProgressScreen } from '../../screens/ProgressScreen';
import { RouteFrame } from '../RouteFrame';
import type { MainTabScreenProps } from '../types';
import { useStartAnalysis } from '../useStartAnalysis';

const TAB_EDGES = ['top', 'right', 'left'] as const;

export function HomeRoute({ navigation }: MainTabScreenProps<'Home'>) {
  const { hidesFilmingGuide } = usePreferences();
  const { start, isPicking, errorMessage } = useStartAnalysis();

  // Without the guide the picker opens straight from Home, which has no place
  // of its own for a picker error.
  useEffect(() => {
    if (errorMessage) {
      Alert.alert('Could not open the video', errorMessage);
    }
  }, [errorMessage]);

  function analyze() {
    if (!hidesFilmingGuide) {
      navigation.navigate('AnalyzeGuide');
    } else if (!isPicking) {
      start();
    }
  }

  return (
    <RouteFrame edges={[...TAB_EDGES]}>
      <HomeScreen
        onAnalyzePress={analyze}
        onHistoryPress={() => navigation.navigate('History')}
        onSettingsPress={() => navigation.navigate('Settings')}
      />
    </RouteFrame>
  );
}

export function ProgressRoute({ navigation }: MainTabScreenProps<'Progress'>) {
  return (
    <RouteFrame edges={[...TAB_EDGES]}>
      <ProgressScreen onOpenHistory={() => navigation.navigate('History')} />
    </RouteFrame>
  );
}

export function HistoryRoute({ navigation }: MainTabScreenProps<'History'>) {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function openSession(id: string) {
    setErrorMessage(null);
    const result = await getSession(id);
    if (result.status === 'success') {
      navigation.navigate('Results', { result: result.data, videoUri: null });
    } else {
      setErrorMessage(result.message);
    }
  }

  return (
    <RouteFrame edges={[...TAB_EDGES]}>
      <HistoryScreen
        onOpenSession={openSession}
        onCompare={(firstId, secondId) => navigation.navigate('Compare', { firstId, secondId })}
        errorMessage={errorMessage}
      />
    </RouteFrame>
  );
}
