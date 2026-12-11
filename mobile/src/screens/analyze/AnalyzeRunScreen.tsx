import type Feather from '@expo/vector-icons/Feather';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { FlowLayout } from '../../components/analyze/FlowLayout';
import { Button, ErrorState, LargeTitle, ListGroup, ListRow, ProgressBar, Section } from '../../components/ui';
import { formatFileSize } from '../../features/video/formatMetadata';
import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { tabularNumbers, typography } from '../../theme/typography';

export type RunState =
  // Sent, with no upload progress reported (the case in Expo Go).
  | { phase: 'working'; elapsedSeconds: number; fileSizeBytes: number | null }
  | { phase: 'uploading'; sentBytes: number; totalBytes: number | null }
  | { phase: 'processing'; elapsedSeconds: number }
  | { phase: 'error'; message: string }
  | { phase: 'done' };

type AnalyzeRunScreenProps = {
  state: RunState;
  onStop: () => void;
  onRetry: () => void;
  onBackToReview: () => void;
};

// The knowledge sources of the Blackboard pipeline (ml/blackboard/pipeline.py), grouped and in order.
const PIPELINE: { icon: keyof typeof Feather.glyphMap; title: string; subtitle: string }[] = [
  { icon: 'user', title: 'Pose detection', subtitle: 'Body landmarks in every frame' },
  { icon: 'zap', title: 'Stroke detection', subtitle: 'Swings found from wrist speed' },
  { icon: 'camera', title: 'Camera angle and racket', subtitle: 'How you face the camera; racket path' },
  { icon: 'activity', title: 'Biomechanics', subtitle: 'Joint angles and speeds per stroke' },
  { icon: 'message-square', title: 'Feedback', subtitle: 'Strengths, improvements, measurement notes' },
];

function formatElapsed(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, '0')}`;
}

function UploadStatus({ sentBytes, totalBytes }: { sentBytes: number; totalBytes: number | null }) {
  const sent = formatFileSize(sentBytes);
  if (totalBytes === null) {
    return (
      <View style={styles.status}>
        <View style={styles.statusRow}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.statusTitle}>Uploading video</Text>
        </View>
        <Text style={styles.statusDetail}>{sent} sent</Text>
      </View>
    );
  }
  const fraction = sentBytes / totalBytes;
  return (
    <View style={styles.status} accessibilityLiveRegion="polite">
      <View style={styles.statusRow}>
        <Text style={styles.statusTitle}>Uploading video</Text>
        <Text style={styles.percent}>{Math.round(fraction * 100)}%</Text>
      </View>
      <ProgressBar value={fraction} accessibilityLabel="Upload progress" />
      <Text style={styles.statusDetail}>
        {sent} of {formatFileSize(totalBytes)} to your computer
      </Text>
    </View>
  );
}

function WorkingStatus({ elapsedSeconds, fileSizeBytes }: { elapsedSeconds: number; fileSizeBytes: number | null }) {
  const size = formatFileSize(fileSizeBytes);
  return (
    <View style={styles.status} accessibilityLiveRegion="polite">
      <View style={styles.statusRow}>
        <ActivityIndicator color={colors.accent} />
        <Text style={styles.statusTitle}>Uploading and analyzing</Text>
      </View>
      <Text style={styles.statusDetail}>
        {formatElapsed(elapsedSeconds)} elapsed{size ? ` · ${size} clip` : ''} · longer clips take longer
      </Text>
    </View>
  );
}

function ProcessingStatus({ elapsedSeconds }: { elapsedSeconds: number }) {
  return (
    <View style={styles.status} accessibilityLiveRegion="polite">
      <View style={styles.statusRow}>
        <ActivityIndicator color={colors.accent} />
        <Text style={styles.statusTitle}>Analyzing on your computer</Text>
      </View>
      <Text style={styles.statusDetail}>
        {formatElapsed(elapsedSeconds)} since sent · longer clips take longer
      </Text>
    </View>
  );
}

export function AnalyzeRunScreen({ state, onStop, onRetry, onBackToReview }: AnalyzeRunScreenProps) {
  const isRunning = state.phase === 'working' || state.phase === 'uploading' || state.phase === 'processing';

  return (
    <FlowLayout
      step={4}
      footer={
        isRunning ? (
          <Button variant="secondary" label="Stop Analysis" icon="x" onPress={onStop} />
        ) : state.phase === 'error' ? (
          <Button variant="secondary" label="Back to Review" icon="chevron-left" onPress={onBackToReview} />
        ) : undefined
      }
    >
      <LargeTitle title={state.phase === 'error' ? 'Analysis stopped' : 'Analyzing'} />

      {state.phase === 'working' && (
        <WorkingStatus elapsedSeconds={state.elapsedSeconds} fileSizeBytes={state.fileSizeBytes} />
      )}
      {state.phase === 'uploading' && <UploadStatus sentBytes={state.sentBytes} totalBytes={state.totalBytes} />}
      {state.phase === 'processing' && <ProcessingStatus elapsedSeconds={state.elapsedSeconds} />}
      {state.phase === 'done' && (
        <View style={styles.status}>
          <View style={styles.statusRow}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.statusTitle}>Opening your results…</Text>
          </View>
        </View>
      )}
      {state.phase === 'error' && (
        <ErrorState title="The analysis did not finish" message={state.message} onRetry={onRetry} />
      )}

      {state.phase !== 'error' && (
        <Section title="What the server does" footer="In this order. The server does not report which step is running.">
          <ListGroup>
            {PIPELINE.map((step) => (
              <ListRow key={step.title} icon={step.icon} title={step.title} subtitle={step.subtitle} />
            ))}
          </ListGroup>
        </Section>
      )}
    </FlowLayout>
  );
}

const styles = StyleSheet.create({
  status: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  statusTitle: {
    ...typography.headline,
    flex: 1,
    color: colors.textPrimary,
  },
  percent: {
    ...typography.headline,
    ...tabularNumbers,
    color: colors.accent,
  },
  statusDetail: {
    ...typography.footnote,
    ...tabularNumbers,
    color: colors.textSecondary,
  },
});
