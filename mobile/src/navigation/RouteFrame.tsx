import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

import { colors } from '../theme/colors';

type RouteFrameProps = {
  children: ReactNode;
  // Tab screens leave the bottom to the tab bar; screens under a native header leave the top to it.
  edges?: Edge[];
  backgroundColor?: string;
};

const ALL_EDGES: Edge[] = ['top', 'right', 'bottom', 'left'];

// Keeps a route's content clear of the notch, home indicator and Android system bars.
// Uses the window's insets rather than a self-measuring SafeAreaView: inside a
// full-screen modal that one could report no top inset, putting content under
// the status bar. Every route either fills the window or (Settings, a sheet)
// leaves its top edge out, so the window's insets are the right ones.
export function RouteFrame({ children, edges = ALL_EDGES, backgroundColor = colors.background }: RouteFrameProps) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.frame,
        {
          backgroundColor,
          paddingTop: edges.includes('top') ? insets.top : 0,
          paddingRight: edges.includes('right') ? insets.right : 0,
          paddingBottom: edges.includes('bottom') ? insets.bottom : 0,
          paddingLeft: edges.includes('left') ? insets.left : 0,
        },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    flex: 1,
  },
});
