import { NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { RootNavigator } from './src/navigation/RootNavigator';
import { StrokeSelectionProvider } from './src/navigation/StrokeSelectionContext';
import { navigationTheme } from './src/navigation/theme';

export default function App() {
  return (
    <SafeAreaProvider>
      <StrokeSelectionProvider>
        <NavigationContainer theme={navigationTheme}>
          <RootNavigator />
        </NavigationContainer>
      </StrokeSelectionProvider>
      <StatusBar style="light" />
    </SafeAreaProvider>
  );
}
