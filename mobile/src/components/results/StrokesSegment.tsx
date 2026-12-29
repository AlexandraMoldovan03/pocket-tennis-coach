import { StyleSheet, Text, View } from 'react-native';

import { confidenceFor } from '../../features/analysis/confidencePresentation';
import { racketFor } from '../../features/analysis/measurements';
import type { AnalysisResult } from '../../features/analysis/types';
import { strokeTarget, type ReplayTarget } from '../../features/replay/feedbackTarget';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { SwingCard } from '../SwingCard';
import { Button, EmptyState } from '../ui';

type StrokesSegmentProps = {
  result: AnalysisResult;
  onCompareStrokes: () => void;
  // Null when there is no clip to replay.
  onOpenReplay: ((target: ReplayTarget) => void) | null;
};

export function StrokesSegment({ result, onCompareStrokes, onOpenReplay }: StrokesSegmentProps) {
  const { swings } = result;

  if (swings.length === 0) {
    return (
      <EmptyState
        icon="search"
        message="No strokes were detected. Make sure your whole body and racket arm are visible."
      />
    );
  }

  const confirmed = result.strokeChecks.filter((check) => check.status === 'confirmed').length;
  const hidden = result.strokeChecks.filter((check) => check.status === 'wrist_hidden').length;
  const summary = [
    `${swings.length} ${swings.length === 1 ? 'stroke' : 'strokes'} detected`,
    result.strokeChecks.length > 0 ? `${confirmed} with racket path confirmed` : null,
    hidden > 0 ? `${hidden} with the wrist hidden` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.container}>
      <Text style={styles.summary}>{summary}</Text>
      {result.sessionId && (
        <Button variant="secondary" label="Compare Strokes Side by Side" icon="layers" onPress={onCompareStrokes} />
      )}
      {swings.map((swing) => (
        <SwingCard
          key={swing.number}
          swing={swing}
          racket={racketFor(result, swing.number)}
          check={result.strokeChecks.find((item) => item.number === swing.number) ?? null}
          confidence={confidenceFor(result, swing.number)}
          onReplay={onOpenReplay ? () => onOpenReplay(strokeTarget(result, swing.number)) : undefined}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  summary: {
    ...typography.footnote,
    color: colors.textSecondary,
  },
});
