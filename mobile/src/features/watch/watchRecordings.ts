import { requireOptionalNativeModule, type NativeModule } from 'expo';
import { useCallback, useEffect, useState } from 'react';

// Motion recordings made by the watch app (targets/watch) and saved on this
// phone by the native module in modules/watch-recordings.

export type WatchRecording = {
  name: string;
  uri: string;
  sizeBytes: number;
  // The rest is null when the file could not be read.
  drill: string | null;
  source: string | null;
  startedAtMs: number | null;
  durationS: number | null;
  motionSamples: number | null;
};

export type WatchStatus = { isPaired: boolean; isWatchAppInstalled: boolean };

declare class WatchRecordingsModule extends NativeModule<{ onChange: () => void }> {
  getStatus(): WatchStatus;
  list(): Promise<WatchRecording[]>;
  delete(name: string): Promise<void>;
}

// Null in Expo Go and on Android, which do not contain the native module.
const native = requireOptionalNativeModule<WatchRecordingsModule>('WatchRecordings');

export const isWatchSupported = native !== null;

const DRILL_LABELS: Record<string, string> = {
  mixed: 'Mixed strokes',
  forehand_topspin: 'Forehand topspin',
  forehand_slice: 'Forehand slice',
  backhand_topspin: 'Backhand topspin',
  backhand_slice: 'Backhand slice',
  serve: 'Serve',
  no_strokes: 'No strokes',
};

export function drillLabel(recording: WatchRecording): string {
  return DRILL_LABELS[recording.drill ?? ''] ?? 'Recording';
}

export function deleteWatchRecording(name: string): Promise<void> {
  return native ? native.delete(name) : Promise.resolve();
}

export function useWatchRecordings() {
  const [status, setStatus] = useState<WatchStatus>({ isPaired: false, isWatchAppInstalled: false });
  const [recordings, setRecordings] = useState<WatchRecording[]>([]);

  const refresh = useCallback(async () => {
    if (native) {
      setStatus(native.getStatus());
      setRecordings(await native.list());
    }
  }, []);

  useEffect(() => {
    refresh();
    const subscription = native?.addListener('onChange', refresh);
    return () => subscription?.remove();
  }, [refresh]);

  return { status, recordings, refresh };
}
