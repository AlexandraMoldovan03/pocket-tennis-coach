import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { useReduceMotion } from './useReduceMotion';

type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  closeLabel?: string;
};

// A native iOS page sheet (swipe down to dismiss) for secondary detail such as
// data-quality notes or settings. With Reduce Motion on it fades instead of sliding.
export function Sheet({ visible, onClose, title, children, closeLabel = 'Done' }: SheetProps) {
  const reduceMotion = useReduceMotion();
  return (
    <Modal
      visible={visible}
      onRequestClose={onClose}
      animationType={reduceMotion ? 'fade' : 'slide'}
      presentationStyle="pageSheet"
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
            {title}
          </Text>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={spacing.sm} style={styles.close}>
            <Text style={styles.closeLabel}>{closeLabel}</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // The grouped background, so ListGroups and other surfaces inside stand out.
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: layout.screenPadding,
    borderBottomColor: colors.border,
    borderBottomWidth: layout.hairline,
  },
  title: {
    ...typography.headline,
    flex: 1,
    color: colors.textPrimary,
  },
  close: {
    minHeight: layout.minTouchTarget,
    justifyContent: 'center',
  },
  closeLabel: {
    ...typography.headline,
    color: colors.accent,
  },
  content: {
    gap: spacing.lg,
    padding: layout.screenPadding,
    paddingBottom: spacing.xxxl,
  },
});
