import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors } from '../theme/colors';

type RouteFrameProps = {
  children: ReactNode;
  // Tab screens leave the bottom to the tab bar; screens under a native header leave the top to it.
  edges?: Edge[];
  backgroundColor?: string;
};

const ALL_EDGES: Edge[] = ['top', 'right', 'bottom', 'left'];

// Keeps a route's content clear of the notch, home indicator and Android system bars.
// SafeAreaView measures its own position, so it is also correct inside sheets and modals.
export function RouteFrame({ children, edges = ALL_EDGES, backgroundColor = colors.background }: RouteFrameProps) {
  return <SafeAreaView edges={edges} style={[styles.frame, { backgroundColor }]}>{children}</SafeAreaView>;
}

const styles = StyleSheet.create({
  frame: {
    flex: 1,
  },
});
