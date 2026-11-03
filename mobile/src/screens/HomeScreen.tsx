import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppHeader } from '../components/AppHeader';
import { CourtIllustration } from '../components/CourtIllustration';
import { PrimaryButton } from '../components/PrimaryButton';
import { ProgressCard } from '../components/ProgressCard';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type HomeScreenProps = {
  onAnalyzePress: () => void;
  errorMessage: string | null;
};

export function HomeScreen({ onAnalyzePress, errorMessage }: HomeScreenProps) {
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <AppHeader />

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
        <PrimaryButton label="Analyze My Stroke" icon="arrow-right" onPress={onAnalyzePress} />
        {errorMessage && (
          <Text style={styles.notice} accessibilityRole="alert">
            {errorMessage}
          </Text>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Your progress</Text>
        <ProgressCard />
      </View>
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
  notice: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  section: {
    gap: spacing.lg,
  },
  sectionTitle: {
    ...typography.title,
    color: colors.textPrimary,
  },
});
