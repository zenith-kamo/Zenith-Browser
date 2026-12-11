import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { bootApp } from '@/features/boot';
import { useTheme } from '@/theme/use-theme';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const { palette, isDark } = useTheme();

  useEffect(() => {
    bootApp().finally(() => {
      void SplashScreen.hideAsync();
    });
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: palette.background }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.background },
          animation: Platform.OS === 'ios' ? 'default' : 'fade',
          gestureEnabled: true,
        }}
      >
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Screen name="browser" options={{ animation: 'none', gestureEnabled: false }} />
        <Stack.Screen name="tabs" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="profiles" options={{ sheetAllowedDetents: [0.75, 1], presentation: 'formSheet' }} />
        <Stack.Screen name="profile" options={{ presentation: 'formSheet' }} />
        <Stack.Screen name="bookmarks" options={{ presentation: 'card' }} />
        <Stack.Screen name="history" options={{ presentation: 'card' }} />
        <Stack.Screen name="downloads" options={{ presentation: 'card' }} />
        <Stack.Screen name="settings" options={{ presentation: 'card' }} />
        <Stack.Screen name="search-engines" options={{ presentation: 'card' }} />
        <Stack.Screen name="site-settings" options={{ presentation: 'card' }} />
        <Stack.Screen name="reader" />
      </Stack>
    </GestureHandlerRootView>
  );
}
