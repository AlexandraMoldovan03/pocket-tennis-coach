import type Feather from '@expo/vector-icons/Feather';
import { StyleSheet, Switch, Text } from 'react-native';

import { CameraSetupIllustration } from '../../components/analyze/CameraSetupIllustration';
import { DominantHandControl } from '../../components/analyze/DominantHandControl';
import { FlowLayout } from '../../components/analyze/FlowLayout';
import { Button, LargeTitle, ListGroup, ListRow, Section } from '../../components/ui';
import type { DominantHand } from '../../features/analysis/types';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';

type AnalyzeGuideScreenProps = {
  dominantHand: DominantHand;
  onDominantHandChange: (hand: DominantHand) => void;
  hidesGuide: boolean;
  onHidesGuideChange: (hides: boolean) => void;
  onChooseVideo: () => void;
  onCancel: () => void;
  isPicking: boolean;
  errorMessage: string | null;
};

const TIPS: { icon: keyof typeof Feather.glyphMap; title: string; subtitle: string }[] = [
  { icon: 'video', title: 'Film from the side', subtitle: 'Or at an angle from the front. Side-on is the most reliable.' },
  { icon: 'maximize', title: 'You and the racket in frame', subtitle: 'Head to feet, with room for the full swing.' },
  { icon: 'smartphone', title: 'Keep the phone fixed', subtitle: 'Use a stand or lean it on something. Do not pan.' },
  { icon: 'zap', title: '120 fps if you can', subtitle: 'Use Slo-mo, or at least 60 fps. The contact is easier to find.' },
  { icon: 'sun', title: 'Good lighting', subtitle: 'Avoid filming against the light.' },
  { icon: 'film', title: '1080p or higher', subtitle: 'Below 720p, landmarks are less precise.' },
  { icon: 'repeat', title: 'Several complete strokes', subtitle: 'From racket back to follow-through.' },
  { icon: 'users', title: 'Nothing in the way', subtitle: 'No people or objects between you and the camera.' },
];

export function AnalyzeGuideScreen({
  dominantHand,
  onDominantHandChange,
  hidesGuide,
  onHidesGuideChange,
  onChooseVideo,
  onCancel,
  isPicking,
  errorMessage,
}: AnalyzeGuideScreenProps) {
  return (
    <FlowLayout
      step={1}
      onCancel={onCancel}
      footer={
        <>
          <Button label="Choose Video" icon="arrow-right" onPress={onChooseVideo} loading={isPicking} />
          {errorMessage && (
            <Text style={styles.error} accessibilityRole="alert">
              {errorMessage}
            </Text>
          )}
        </>
      }
    >
      <LargeTitle title="Record a good clip" subtitle="A clear video gives clear measurements." />
      <CameraSetupIllustration />
      <Section title="Your racket hand" footer="The arm and knee on this side are measured.">
        <DominantHandControl value={dominantHand} onChange={onDominantHandChange} />
      </Section>
      <ListGroup>
        {TIPS.map((tip) => (
          <ListRow key={tip.title} icon={tip.icon} title={tip.title} subtitle={tip.subtitle} />
        ))}
      </ListGroup>
      <ListGroup>
        <ListRow
          title="Don't show again"
          subtitle="You can turn the guide back on in Settings."
          hasInteractiveAccessory
          accessory={
            <Switch
              value={hidesGuide}
              onValueChange={onHidesGuideChange}
              trackColor={{ true: colors.accent }}
              accessibilityLabel="Don't show this guide again"
            />
          }
        />
      </ListGroup>
    </FlowLayout>
  );
}

const styles = StyleSheet.create({
  error: {
    ...typography.footnote,
    color: colors.danger,
    textAlign: 'center',
  },
});
