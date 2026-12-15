import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  MEASUREMENT_GROUP_TITLES,
  summarizeMeasurements,
  type MeasurementGroup,
} from '../../features/analysis/measurements';
import type { AnalysisResult } from '../../features/analysis/types';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { EmptyState, ListGroup, Section } from '../ui';
import { MeasurementRow } from './MeasurementRow';

type MeasurementsSegmentProps = {
  result: AnalysisResult;
};

const GROUPS: MeasurementGroup[] = ['speed', 'body', 'timing', 'racket'];

export function MeasurementsSegment({ result }: MeasurementsSegmentProps) {
  const summaries = useMemo(() => summarizeMeasurements(result), [result]);
  const strokeCount = result.swings.length;

  if (strokeCount === 0) {
    return (
      <EmptyState
        icon="bar-chart-2"
        message="No strokes were detected, so there is nothing to measure. Make sure your whole body and racket arm are visible."
      />
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.intro}>
        Values from this video, estimated from a single 2D camera. Each dot is one stroke. No target ranges are shown:
        none have been validated for this app.
      </Text>
      {GROUPS.map((group) => {
        const rows = summaries.filter((summary) => summary.definition.group === group);
        if (rows.length === 0) {
          return null;
        }
        return (
          <Section key={group} title={MEASUREMENT_GROUP_TITLES[group]}>
            <ListGroup>
              {rows.map((summary) => (
                <MeasurementRow key={summary.definition.id} summary={summary} strokeCount={strokeCount} />
              ))}
            </ListGroup>
          </Section>
        );
      })}
      {result.racket.length === 0 && (
        <Text style={styles.intro}>Racket measurements are not available for this analysis.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xl,
  },
  intro: {
    ...typography.footnote,
    color: colors.textTertiary,
  },
});
