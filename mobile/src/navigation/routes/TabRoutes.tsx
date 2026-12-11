import { useState } from 'react';

import { getSession } from '../../features/sessions/sessionsClient';
import { HistoryScreen } from '../../screens/HistoryScreen';
import { HomeScreen } from '../../screens/HomeScreen';
import { ProgressScreen } from '../../screens/ProgressScreen';
import { RouteFrame } from '../RouteFrame';
import type { MainTabScreenProps } from '../types';

const TAB_EDGES = ['top', 'right', 'left'] as const;

export function HomeRoute({ navigation }: MainTabScreenProps<'Home'>) {
  return (
    <RouteFrame edges={[...TAB_EDGES]}>
      <HomeScreen
        onAnalyzePress={() => navigation.navigate('AnalyzeGuide')}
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
