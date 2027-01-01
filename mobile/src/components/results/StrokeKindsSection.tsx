import { STROKE_KIND_PRESENTATION, type StrokeKindSummary } from '../../features/analysis/strokeKinds';
import { colors } from '../../theme/colors';
import { ListGroup, ListRow, Section } from '../ui';

function speedText({ kind, averageSpeedMps, fastestSpeedMps, count }: StrokeKindSummary): string {
  if (kind === 'unclassified') {
    return 'A serve, a movement without a hit, or an arm that was hard to see.';
  }
  const average = averageSpeedMps.toFixed(1);
  return count === 1
    ? `Wrist speed ${average} m/s`
    : `Wrist speed: average ${average}, fastest ${fastestSpeedMps.toFixed(1)} m/s`;
}

// How many strokes of each kind the clip has, and how fast the wrist moved.
export function StrokeKindsSection({ kinds }: { kinds: StrokeKindSummary[] }) {
  const hasBackhand = kinds.some(({ kind }) => kind === 'backhand');
  return (
    <Section
      title="Stroke count"
      footer={`${
        hasBackhand ? 'Backhand recognition is experimental: it has not been tested on filmed backhands yet. ' : ''
      }Speeds are estimates for your wrist, not for the racket or the ball.`}
    >
      <ListGroup>
        {kinds.map((summary) => {
          const { plural, icon } = STROKE_KIND_PRESENTATION[summary.kind];
          return (
            <ListRow
              key={summary.kind}
              icon={icon}
              iconColor={summary.kind === 'unclassified' ? colors.textTertiary : undefined}
              title={plural}
              subtitle={speedText(summary)}
              value={summary.count.toString()}
            />
          );
        })}
      </ListGroup>
    </Section>
  );
}
