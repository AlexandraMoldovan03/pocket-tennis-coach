import { StyleSheet, Text, View } from 'react-native';

import { formatDuration, formatFileSize, formatResolution } from '../features/video/formatMetadata';
import type { VideoMetadata } from '../features/video/types';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type VideoDetailsProps = {
  metadata: VideoMetadata;
};

// Values come straight from the picker; anything the OS did not report is shown
// as unavailable rather than estimated.
export function VideoDetails({ metadata }: VideoDetailsProps) {
  const items = [
    { label: 'Duration', value: formatDuration(metadata.durationMs) },
    { label: 'Resolution', value: formatResolution(metadata) },
    { label: 'Size', value: formatFileSize(metadata.fileSizeBytes) },
  ];

  return (
    <View style={styles.container}>
      {items.map((item) => (
        <View key={item.label} style={styles.item}>
          <Text style={styles.label}>{item.label}</Text>
          <Text style={[styles.value, item.value === null && styles.valueMissing]} numberOfLines={1}>
            {item.value ?? 'N/A'}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  item: {
    flex: 1,
    gap: spacing.xs,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  label: {
    ...typography.eyebrow,
    color: colors.textTertiary,
  },
  value: {
    ...typography.label,
    fontSize: 15,
    color: colors.textPrimary,
  },
  valueMissing: {
    color: colors.textTertiary,
  },
});
