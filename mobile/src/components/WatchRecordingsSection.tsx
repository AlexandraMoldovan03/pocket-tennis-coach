import { ActionSheetIOS, Alert, Platform, Share } from 'react-native';

import {
  deleteWatchRecording,
  drillLabel,
  isWatchSupported,
  useWatchRecordings,
  type WatchRecording,
  type WatchStatus,
} from '../features/watch/watchRecordings';
import { ListGroup, ListRow, Section } from './ui';

function statusText({ isPaired, isWatchAppInstalled }: WatchStatus): string {
  if (!isPaired) {
    return 'No watch paired';
  }
  return isWatchAppInstalled ? 'Ready' : 'App not on watch';
}

function details({ durationS, sizeBytes, startedAtMs, source }: WatchRecording): string {
  if (durationS === null || startedAtMs === null) {
    return 'This file could not be read.';
  }
  const seconds = Math.round(durationS);
  return [
    new Date(startedAtMs).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }),
    `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`,
    `${(sizeBytes / 1_000_000).toFixed(1)} MB`,
    ...(source === 'simulated' ? ['simulated, not real data'] : []),
  ].join(' · ');
}

// Motion recordings received from the watch app. Sharing sends the raw file to
// the computer (AirDrop), where the stroke recognition is being developed.
export function WatchRecordingsSection() {
  const { status, recordings, refresh } = useWatchRecordings();

  if (Platform.OS !== 'ios') {
    return null;
  }
  if (!isWatchSupported) {
    return (
      <Section title="Apple Watch" footer="Not available in Expo Go: the watch app needs the installed version of this app.">
        <ListGroup>
          <ListRow title="Watch app" value="Not available" />
        </ListGroup>
      </Section>
    );
  }

  function confirmDelete(recording: WatchRecording) {
    Alert.alert('Delete this recording?', 'It is removed from this iPhone and cannot be recovered.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteWatchRecording(recording.name)
            .catch(() => Alert.alert('The recording could not be deleted.'))
            .finally(refresh);
        },
      },
    ]);
  }

  function openActions(recording: WatchRecording) {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: drillLabel(recording),
        options: ['Share File', 'Delete', 'Cancel'],
        destructiveButtonIndex: 1,
        cancelButtonIndex: 2,
        userInterfaceStyle: 'dark',
      },
      (index) => {
        if (index === 0) {
          Share.share({ url: recording.uri }).catch(() => Alert.alert('The file could not be shared.'));
        } else if (index === 1) {
          confirmDelete(recording);
        }
      },
    );
  }

  return (
    <Section
      title="Apple Watch"
      footer="Recordings of your wrist movement, for developing stroke recognition. They stay on this iPhone until you share or delete them."
    >
      <ListGroup>
        <ListRow title="Watch app" value={statusText(status)} />
        {recordings.map((recording) => (
          <ListRow
            key={recording.name}
            icon="activity"
            title={drillLabel(recording)}
            subtitle={details(recording)}
            onPress={() => openActions(recording)}
          />
        ))}
      </ListGroup>
    </Section>
  );
}
