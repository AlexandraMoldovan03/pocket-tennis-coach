import type Feather from '@expo/vector-icons/Feather';
import { StyleSheet, Text } from 'react-native';

import { CameraSetupIllustration } from '../../components/analyze/CameraSetupIllustration';
import { FlowLayout } from '../../components/analyze/FlowLayout';
import { Button, LargeTitle, ListGroup, ListRow } from '../../components/ui';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';

type AnalyzeGuideScreenProps = {
  onChooseVideo: () => void;
  onCancel: () => void;
  isPicking: boolean;
  errorMessage: string | null;
};

const TIPS: { icon: keyof typeof Feather.glyphMap; title: string; subtitle: string }[] = [
  { icon: 'video', title: 'Film from the side', subtitle: 'Angles are most reliable side-on.' },
  { icon: 'maximize', title: 'Whole body in frame', subtitle: 'Head to feet, racket included.' },
  { icon: 'smartphone', title: 'Keep the camera still', subtitle: 'Use a stand or lean the phone on something.' },
  { icon: 'sun', title: 'Good lighting', subtitle: 'Avoid filming against the light.' },
  { icon: 'film', title: '1080p or higher', subtitle: 'Below 720p, landmarks are less precise.' },
  { icon: 'repeat', title: 'Several complete strokes', subtitle: 'From racket back to follow-through.' },
  { icon: 'users', title: 'Nothing in the way', subtitle: 'No people or objects between you and the camera.' },
];

export function AnalyzeGuideScreen({ onChooseVideo, onCancel, isPicking, errorMessage }: AnalyzeGuideScreenProps) {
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
      <ListGroup>
        {TIPS.map((tip) => (
          <ListRow key={tip.title} icon={tip.icon} title={tip.title} subtitle={tip.subtitle} />
        ))}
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
