import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps, NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { AnalysisResult } from '../features/analysis/types';
import type { LocalVideo, StrokeType } from '../features/video/types';

// The three main sections, shown with the tab bar.
export type MainTabParamList = {
  Home: undefined;
  Progress: undefined;
  History: undefined;
};

// Everything above the tabs. Params hold plain JSON only, so the state stays serializable.
export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList>;
  // The Analyze flow, one route per step. Its route names all start with
  // "Analyze", which is how Cancel finds the steps to leave.
  AnalyzeGuide: undefined;
  AnalyzeSelect: { video: LocalVideo };
  AnalyzeReview: { video: LocalVideo };
  AnalyzeRun: { video: LocalVideo; strokeType: StrokeType };
  // videoUri is set only for an analysis made in this app session: saved sessions
  // keep no video and no pose track, so they cannot be replayed.
  Results: { result: AnalysisResult; videoUri: string | null };
  Replay: { result: AnalysisResult; videoUri: string };
  Compare: { firstId: string; secondId: string };
  StrokePicker: { session: AnalysisResult };
  StrokeCompare: undefined;
  ReferencePicker: { sessionId: string };
  Reference: { sessionId: string; referenceId: string };
  Settings: undefined;
};

export type RootStackScreenProps<T extends keyof RootStackParamList> = NativeStackScreenProps<
  RootStackParamList,
  T
>;

export type MainTabScreenProps<T extends keyof MainTabParamList> = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, T>,
  RootStackScreenProps<keyof RootStackParamList>
>;

// Types useNavigation() without a generic anywhere in the app.
declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
