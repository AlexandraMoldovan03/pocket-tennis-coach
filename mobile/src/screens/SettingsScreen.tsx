import Constants from 'expo-constants';
import { useCallback, useEffect, useState } from 'react';

import { ListGroup, ListRow, Screen, Section, StatusBadge } from '../components/ui';
import { getApiUrl } from '../features/analysis/analysisClient';
import { checkServerStatus, type ServerStatus } from '../features/settings/serverStatus';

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

// App and analysis-server information. Everything shown is read live; nothing is stored.
export function SettingsScreen() {
  const [server, setServer] = useState<ServerStatus>({ status: 'checking' });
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
        footer="Strokes are measured for a right-handed player. Backhands and serves are currently measured with the forehand rules."
      >
        <ListGroup>
          <ListRow title="Version" value={Constants.expoConfig?.version ?? '–'} />
        </ListGroup>
      </Section>
    </Screen>
  );
}
