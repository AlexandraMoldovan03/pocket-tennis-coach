import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppHeader } from '../components/AppHeader';
import { CourtIllustration } from '../components/CourtIllustration';
import { ProgressCard, type ProgressState } from '../components/ProgressCard';
import { Button, Section } from '../components/ui';
import { listSessions } from '../features/sessions/sessionsClient';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type HomeScreenProps = {
  onAnalyzePress: () => void;
  onHistoryPress: () => void;
  onSettingsPress: () => void;
};

export function HomeScreen({ onAnalyzePress, onHistoryPress, onSettingsPress }: HomeScreenProps) {
  const [progress, setProgress] = useState<ProgressState>({ status: 'loading' });

  // Reloaded every time Home is shown, so a new analysis appears right away.
  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      listSessions().then((result) => {
        if (isActive) {
          setProgress(
            result.status === 'success' ? { status: 'ready', sessions: result.data } : { status: 'unavailable' },
          );
        }
      });
      return () => {
        isActive = false;
      };
    }, []),
  );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <AppHeader onSettingsPress={onSettingsPress} />

      <View style={styles.hero}>
        <Text style={styles.eyebrow}>Forehand technique</Text>
        <Text style={styles.headline} accessibilityRole="header">
          Train smarter.{'\n'}
          <Text style={styles.headlineAccent}>Play better.</Text>
        </Text>
        <Text style={styles.description}>
          Film your forehand and get clear, explainable feedback on your form.
        </Text>
      </View>

      <CourtIllustration />

      <View style={styles.action}>
        <Button label="Analyze My Stroke" icon="arrow-right" onPress={onAnalyzePress} />
      </View>

      <Section title="Your progress">
        <ProgressCard state={progress} onPress={onHistoryPress} />
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: spacing.xxl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  hero: {
    gap: spacing.md,
  },
  eyebrow: {
    ...typography.eyebrow,
    color: colors.accent,
  },
  headline: {
    ...typography.display,
    color: colors.textPrimary,
  },
  headlineAccent: {
    color: colors.accent,
  },
  description: {
    ...typography.body,
    color: colors.textSecondary,
  },
  action: {
    gap: spacing.md,
  },
});
