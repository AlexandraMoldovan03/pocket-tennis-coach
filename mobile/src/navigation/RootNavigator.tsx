import Feather from '@expo/vector-icons/Feather';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Pressable, StyleSheet, Text } from 'react-native';

import { SettingsScreen } from '../screens/SettingsScreen';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { RouteFrame } from './RouteFrame';
import { useReduceMotion } from '../components/ui';
import { AnalyzeGuideRoute, AnalyzeReviewRoute, AnalyzeRunRoute, AnalyzeSelectRoute } from './routes/AnalyzeRoutes';
import {
  CompareRoute,
  ReferencePickerRoute,
  ReferenceRoute,
  StrokeCompareRoute,
  StrokePickerRoute,
} from './routes/CompareRoutes';
import { ReplayRoute, ResultsRoute } from './routes/ResultRoutes';
import { HistoryRoute, HomeRoute, ProgressRoute } from './routes/TabRoutes';
import type { MainTabParamList, RootStackParamList, RootStackScreenProps } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

const TAB_ICONS: Record<keyof MainTabParamList, keyof typeof Feather.glyphMap> = {
  Home: 'home',
  Progress: 'trending-up',
  History: 'clock',
};

// The tab bar belongs to the three main sections only. Every other screen is pushed
// on the root stack above it, so the bar is hidden there by construction.
function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarIcon: ({ color, size }) => <Feather name={TAB_ICONS[route.name]} size={size} color={color} />,
      })}
    >
      <Tab.Screen name="Home" component={HomeRoute} />
      <Tab.Screen name="Progress" component={ProgressRoute} />
      <Tab.Screen name="History" component={HistoryRoute} />
    </Tab.Navigator>
  );
}

function SettingsRoute() {
  return (
    <RouteFrame edges={['right', 'bottom', 'left']}>
      <SettingsScreen />
    </RouteFrame>
  );
}

function DoneButton({ navigation }: Pick<RootStackScreenProps<'Settings'>, 'navigation'>) {
  return (
    <Pressable accessibilityRole="button" onPress={navigation.goBack} hitSlop={spacing.sm}>
      <Text style={styles.done}>Done</Text>
    </Pressable>
  );
}

export function RootNavigator() {
  const reduceMotion = useReduceMotion();
  // Steps of the Analyze flow slide natively, or cross-fade when Reduce Motion is on.
  const stepAnimation = reduceMotion ? 'fade' : 'default';
  return (
    <Stack.Navigator
      screenOptions={{
        // Screens keep their own Back buttons; the native swipe-back and Android back still work.
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="MainTabs" component={MainTabs} />
      <Stack.Screen name="AnalyzeGuide" component={AnalyzeGuideRoute} options={{ animation: stepAnimation }} />
      <Stack.Screen name="AnalyzeSelect" component={AnalyzeSelectRoute} options={{ animation: stepAnimation }} />
      <Stack.Screen name="AnalyzeReview" component={AnalyzeReviewRoute} options={{ animation: stepAnimation }} />
      <Stack.Screen
        name="AnalyzeRun"
        component={AnalyzeRunRoute}
        // Leaving goes through Stop Analysis, so a stray swipe cannot cancel an upload.
        options={{ animation: stepAnimation, gestureEnabled: false }}
      />
      <Stack.Screen name="Results" component={ResultsRoute} />
      <Stack.Screen name="Compare" component={CompareRoute} />
      <Stack.Screen name="StrokePicker" component={StrokePickerRoute} />
      <Stack.Screen name="StrokeCompare" component={StrokeCompareRoute} />
      <Stack.Screen name="ReferencePicker" component={ReferencePickerRoute} />
      <Stack.Screen name="Reference" component={ReferenceRoute} />
      <Stack.Screen
        name="Replay"
        component={ReplayRoute}
        // Full screen on iOS, so a swipe on the video scrubber cannot dismiss it by accident.
        options={{ presentation: 'fullScreenModal' }}
      />
      <Stack.Screen
        name="Settings"
        component={SettingsRoute}
        options={({ navigation }) => ({
          presentation: 'modal',
          headerShown: true,
          title: 'Settings',
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.accent,
          headerTitleStyle: { color: colors.textPrimary },
          headerShadowVisible: false,
          headerRight: () => <DoneButton navigation={navigation} />,
        })}
      />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  done: {
    ...typography.headline,
    color: colors.accent,
  },
});
