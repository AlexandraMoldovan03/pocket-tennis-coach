import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';

import { EmptyState, ErrorState, LargeTitle, ListGroup, ListRow, LoadingState, Screen, Section } from '../components/ui';
import { formatSessionDate, strokeLabel } from '../features/sessions/formatSession';
import { listSessions } from '../features/sessions/sessionsClient';
import type { SessionSummary } from '../features/sessions/types';

type ProgressScreenProps = {
  onOpenHistory: () => void;
};

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; sessions: SessionSummary[] };

// Per-session values from the saved analyses, newest first. The server has no
// trend endpoint yet, so this lists what each session measured without combining them.
export function ProgressScreen({ onOpenHistory }: ProgressScreenProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  const load = useCallback(async () => {
    const result = await listSessions();
    setState(
      result.status === 'success'
        ? { status: 'ready', sessions: result.data }
        : { status: 'error', message: result.message },
    );
  }, []);

  // Refreshed each time the tab is shown, so a new analysis appears without a restart.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <Screen>
      <LargeTitle eyebrow="Progress" title="Session by session" />
      {state.status === 'loading' && <LoadingState message="Loading saved analyses…" />}
      {state.status === 'error' && (
        <ErrorState
          message={state.message}
          onRetry={() => {
            setState({ status: 'loading' });
            load();
          }}
        />
      )}
      {state.status === 'ready' && state.sessions.length === 0 && (
        <EmptyState icon="bar-chart-2" title="No analyses yet" message="Your first analysis will appear here." />
      )}
      {state.status === 'ready' && state.sessions.length > 0 && (
        <Section
          title="Peak wrist speed"
          footer="Median per session, estimated from the pose. Compare sessions filmed from the same position."
        >
          <ListGroup>
            {state.sessions.map((session) => (
              <ListRow
                key={session.id}
                title={session.referenceLabel ?? formatSessionDate(session.createdAt)}
                subtitle={`${strokeLabel(session.strokeType)} · ${session.swingCount} ${session.swingCount === 1 ? 'swing' : 'swings'}`}
                value={
                  session.medianPeakWristSpeedMps === null ? '–' : `${session.medianPeakWristSpeedMps.toFixed(1)} m/s`
                }
              />
            ))}
          </ListGroup>
        </Section>
      )}
      {state.status === 'ready' && state.sessions.length >= 2 && (
        <ListGroup>
          <ListRow
            title="Compare two sessions"
            subtitle="Choose them in History"
            icon="git-pull-request"
            onPress={onOpenHistory}
          />
        </ListGroup>
      )}
    </Screen>
  );
}
