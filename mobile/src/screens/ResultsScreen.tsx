import Feather from '@expo/vector-icons/Feather';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { BackButton } from '../components/BackButton';
import { CameraViewCard } from '../components/CameraViewCard';
import { FeedbackSection } from '../components/FeedbackSection';
import { ReferenceCard } from '../components/ReferenceCard';
import { LowConfidenceWarning } from '../components/ConfidenceBadge';
import { DataQualityRow } from '../components/results/DataQualityRow';
import { MeasurementsSegment } from '../components/results/MeasurementsSegment';
import { StrokeKindsSection } from '../components/results/StrokeKindsSection';
import { StrokesSegment } from '../components/results/StrokesSegment';
import { TakeawayList } from '../components/results/TakeawayList';
import { StatTile } from '../components/StatTile';
import { Button, Section, SegmentedControl, useReduceMotion, type SegmentOption } from '../components/ui';
import { allLowConfidence } from '../features/analysis/confidencePresentation';
import { groupOf, pickTakeaways } from '../features/analysis/feedbackPresentation';
import { averageWristSpeed, summarizeStrokeKinds } from '../features/analysis/strokeKinds';
import type { AnalysisResult } from '../features/analysis/types';
import type { ReplayTarget } from '../features/replay/feedbackTarget';
import { formatSessionDate } from '../features/sessions/formatSession';
import { formatDuration } from '../features/video/formatMetadata';
import { colors } from '../theme/colors';
import { motion } from '../theme/motion';
import { layout, radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type ResultsScreenProps = {
  result: AnalysisResult;
  // Opens the full-screen replay; null when there is nothing to replay (saved
  // sessions keep neither the video nor the pose track). Without a target it
  // starts at the beginning of the clip.
  onOpenReplay: ((target?: ReplayTarget) => void) | null;
  onBack: () => void;
  onNewVideo: () => void;
  // Opens the reference picker for this saved session.
  onCompareWithReference: () => void;
  // Opens the stroke picker for the side-by-side key-moment comparison.
  onCompareStrokes: () => void;
  onReferenceLabelChange: (label: string | null) => void;
};

type Segment = 'overview' | 'strokes' | 'measurements';

const STROKE_LABELS = { forehand: 'Forehand', backhand: 'Backhand', serve: 'Serve' } as const;

export function ResultsScreen({
  result,
  onOpenReplay,
  onBack,
  onNewVideo,
  onCompareWithReference,
  onCompareStrokes,
  onReferenceLabelChange,
}: ResultsScreenProps) {
  const { swings, video } = result;
  const [segment, setSegment] = useState<Segment>('overview');
  const reduceMotion = useReduceMotion();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollY = useRef(0);
  const segmentTop = useRef(0);
  const fade = useRef(new Animated.Value(1)).current;

  // The camera-view note is shown in the camera card rather than in the list.
  const cameraNote = result.feedback.find((item) => item.id === 'camera_view') ?? null;
  // With every stroke at low confidence, only the recording notes are shown:
  // sessions saved before the score existed can still carry technique items.
  const insufficientData = allLowConfidence(result);
  const feedback = useMemo(
    () =>
      result.feedback.filter(
        (item) => item.id !== 'camera_view' && (!insufficientData || groupOf(item) === 'limitation'),
      ),
    [insufficientData, result.feedback],
  );
  const takeaways = useMemo(() => pickTakeaways(feedback), [feedback]);
  const posePercent = video.frames > 0 ? Math.round((video.framesWithPose / video.frames) * 100) : null;
  const strokeKinds = useMemo(() => summarizeStrokeKinds(result), [result]);
  // Movements that were not recognised as a stroke would pull the average down.
  const averageSpeed = averageWristSpeed(swings.filter((swing) => swing.strokeKind !== 'unclassified'));
  const meta = [
    result.createdAt ? formatSessionDate(result.createdAt) : null,
    `${formatDuration(video.durationMs) ?? `${(video.durationMs / 1000).toFixed(1)} s`} clip`,
    `analysed in ${(result.processingMs / 1000).toFixed(1)} s`,
  ]
    .filter(Boolean)
    .join(' · ');

  const segments: SegmentOption<Segment>[] = [
    { value: 'overview', label: 'Overview' },
    { value: 'strokes', label: 'Strokes', accessibilityLabel: `Strokes, ${swings.length}` },
    { value: 'measurements', label: 'Measurements' },
  ];

  function changeSegment(next: Segment) {
    setSegment(next);
    // Keep the segment control in view when switching from far down the page.
    if (scrollY.current > segmentTop.current) {
      scrollRef.current?.scrollTo({ y: segmentTop.current, animated: !reduceMotion });
    }
  }

  // A short fade between segments; none with Reduce Motion.
  useEffect(() => {
    if (reduceMotion) {
      fade.setValue(1);
      return;
    }
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: motion.standard, useNativeDriver: true }).start();
  }, [segment, reduceMotion, fade]);

  return (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={styles.content}
      onScroll={(event) => {
        scrollY.current = event.nativeEvent.contentOffset.y;
      }}
      scrollEventThrottle={64}
      // The reference name field sits low on the screen; keep it above the keyboard.
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
    >
      <BackButton onPress={onBack} accessibilityLabel="Back" />

      <View style={styles.hero}>
        <Text style={styles.eyebrow}>{STROKE_LABELS[result.strokeType]} analysis</Text>
        <Text style={styles.title} accessibilityRole="header">
          Your results
        </Text>
        <Text style={styles.meta}>{meta}</Text>
      </View>

      <View style={styles.overview}>
        <View style={styles.row}>
          <StatTile label="Strokes" value={swings.length.toString()} />
          <StatTile label="Body detected" value={posePercent?.toString() ?? null} unit="%" />
          <StatTile label="Avg wrist speed" value={averageSpeed?.toFixed(1) ?? null} unit="m/s" />
        </View>
        <DataQualityRow result={result} />
        {insufficientData && <LowConfidenceWarning />}
        {onOpenReplay ? (
          <Button variant="secondary" label="Watch Replay" icon="play-circle" onPress={() => onOpenReplay()} />
        ) : (
          // Saved sessions keep the measurements but not the clip, so there is
          // nothing to play: say so instead of showing a broken player.
          <View style={styles.replayUnavailable} accessible>
            <Feather name="video-off" size={16} color={colors.textTertiary} />
            <Text style={styles.replayUnavailableText}>
              Replay is available only right after an analysis. Saved sessions keep the measurements, not the
              video or the skeleton.
            </Text>
          </View>
        )}
      </View>

      <View
        onLayout={(event) => {
          segmentTop.current = Math.max(0, event.nativeEvent.layout.y - spacing.sm);
        }}
      >
        <SegmentedControl
          options={segments}
          value={segment}
          onChange={changeSegment}
          accessibilityLabel="Results view"
        />
      </View>

      <Animated.View style={[styles.segment, { opacity: fade }]}>
        {segment === 'overview' && (
          <>
            {strokeKinds && <StrokeKindsSection kinds={strokeKinds} />}

            {takeaways.length > 0 && (
              <Section
                title="Key takeaways"
                footer="From the app's rule-based analysis of your measurements, not from a trained technique-classification model."
              >
                <TakeawayList result={result} takeaways={takeaways} onOpenReplay={onOpenReplay} />
              </Section>
            )}

            <Section title="Technical feedback">
              <FeedbackSection result={result} feedback={feedback} onOpenReplay={onOpenReplay} />
            </Section>

            <Section title="Camera setup">
              <CameraViewCard camera={result.cameraView} note={cameraNote?.message ?? null} />
            </Section>

            {result.sessionId && (
              <Section title="Reference">
                <ReferenceCard
                  key={result.sessionId}
                  sessionId={result.sessionId}
                  initialLabel={result.referenceLabel}
                  onCompare={onCompareWithReference}
                  onLabelChange={onReferenceLabelChange}
                />
              </Section>
            )}
          </>
        )}
        {segment === 'strokes' && (
          <StrokesSegment result={result} onCompareStrokes={onCompareStrokes} onOpenReplay={onOpenReplay} />
        )}
        {segment === 'measurements' && <MeasurementsSegment result={result} />}
      </Animated.View>

      <Text style={styles.disclaimer}>
        Measurements are estimated by MediaPipe from a single 2D video. Contact is taken from the sound
        of the hit when it is clear, otherwise from peak wrist speed; the ball is not tracked. Forehand or backhand comes from the direction your racket arm turns around your body. A range under an angle
        shows how much it changes if contact was slightly earlier or later. Racket values come from a box detector, in % of body height in the image,
        so they depend on the camera angle (most reliable from the side). Feedback comes from fixed rules whose
        thresholds have not yet been validated by a coach.
      </Text>

      <Button variant="secondary" label="Analyze Another Video" icon="video" onPress={onNewVideo} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  replayUnavailable: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  replayUnavailableText: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
  },
  content: {
    flexGrow: 1,
    gap: spacing.xl,
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
  },
  hero: {
    gap: spacing.xs,
  },
  eyebrow: {
    ...typography.eyebrow,
    color: colors.accent,
  },
  title: {
    ...typography.title1,
    color: colors.textPrimary,
  },
  meta: {
    ...typography.footnote,
    color: colors.textSecondary,
  },
  overview: {
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  segment: {
    gap: spacing.xl,
  },
  disclaimer: {
    ...typography.caption,
    color: colors.textTertiary,
  },
});
