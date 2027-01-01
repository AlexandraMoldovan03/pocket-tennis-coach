import Constants from 'expo-constants';
import { useCallback, useEffect, useState } from 'react';
import { Switch } from 'react-native';

import { WatchRecordingsSection } from '../components/WatchRecordingsSection';
import { DominantHandControl } from '../components/analyze/DominantHandControl';
import { ListGroup, ListRow, Screen, Section, StatusBadge } from '../components/ui';
import { getApiUrl } from '../features/analysis/analysisClient';
import { setPreference, usePreferences } from '../features/settings/preferences';
import { checkServerStatus, type ServerStatus } from '../features/settings/serverStatus';
import { colors } from '../theme/colors';

function statusBadge(state: ServerStatus) {
  switch (state.status) {
    case 'checking':
      return <StatusBadge label="Checking…" tone="neutral" />;
    case 'online':
      return <StatusBadge label="Connected" tone="strength" />;
    case 'noAddress':
      return <StatusBadge label="No address" tone="caution" />;
    case 'unreachable':
      return <StatusBadge label="Not reachable" tone="caution" />;
  }
}

function modelValue(state: ServerStatus, available: (online: Extract<ServerStatus, { status: 'online' }>) => boolean) {
  if (state.status !== 'online') {
    return '–';
  }
  return available(state) ? 'Installed' : 'Missing';
}

// The choices remembered on this device, and live analysis-server information.
export function SettingsScreen() {
  const [server, setServer] = useState<ServerStatus>({ status: 'checking' });
  const { dominantHand, hidesFilmingGuide } = usePreferences();
  const apiUrl = getApiUrl();

  const refresh = useCallback(async () => {
    setServer({ status: 'checking' });
    setServer(await checkServerStatus());
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <Screen>
      <Section title="Your racket hand" footer="Used for the next analyses. Saved sessions do not change.">
        <DominantHandControl value={dominantHand} onChange={(hand) => setPreference('dominantHand', hand)} />
      </Section>

      <Section title="Recording">
        <ListGroup>
          <ListRow
            title="Show filming guide"
            subtitle="Tips before you choose a video."
            hasInteractiveAccessory
            accessory={
              <Switch
                value={!hidesFilmingGuide}
                onValueChange={(shows) => setPreference('hidesFilmingGuide', !shows)}
                trackColor={{ true: colors.accent }}
                accessibilityLabel="Show filming guide"
              />
            }
          />
        </ListGroup>
      </Section>

      <WatchRecordingsSection />

      <Section
        title="Analysis server"
        footer="Videos are analysed on your computer. Nothing is uploaded to the cloud."
      >
        <ListGroup>
          <ListRow title="Address" value={apiUrl ?? 'Unknown'} />
          <ListRow title="Status" accessory={statusBadge(server)} onPress={refresh} />
          <ListRow title="Pose model" value={modelValue(server, (s) => s.poseModel)} />
          <ListRow title="Racket model" value={modelValue(server, (s) => s.racketModel)} />
        </ListGroup>
      </Section>

      <Section
        title="About"
        footer="Backhands and serves are currently measured with the forehand rules."
      >
        <ListGroup>
          <ListRow title="Version" value={Constants.expoConfig?.version ?? '–'} />
        </ListGroup>
      </Section>
    </Screen>
  );
}
