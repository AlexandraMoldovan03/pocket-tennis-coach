import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';

import { layout, spacing } from '../../theme/spacing';

type ScreenProps = {
  children: ReactNode;
  // Off for screens that manage their own list (FlatList) or fixed layout.
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  // Forwarded to the ScrollView, e.g. keyboard handling for forms.
  scrollProps?: Omit<ScrollViewProps, 'contentContainerStyle' | 'children'>;
};

// The standard screen body: consistent side insets, top spacing and gap between
// blocks. The safe area is provided by each route (src/navigation/RouteFrame).
export function Screen({ children, scroll = true, contentStyle, scrollProps }: ScreenProps) {
  if (!scroll) {
    return <View style={[styles.content, styles.fill, contentStyle]}>{children}</View>;
  }
  return (
    <ScrollView {...scrollProps} contentContainerStyle={[styles.content, contentStyle]}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    gap: spacing.xl,
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxxl,
  },
});
