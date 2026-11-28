import * as Notifications from 'expo-notifications';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, Pressable, AppState as RNAppState, Platform, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTheme } from '../components/theme';
import { ToastHost } from '../components/ui';
import { loadModels, startDownloads } from '../lib/models';
import { maybeThink, scheduleNudges } from '../lib/proactive';
import { getState, hydrate, setState, useHydrated } from '../lib/store';
import { MemoryToastHost } from '../components/MemoryToast';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

export default function RootLayout() {
  const hydrated = useHydrated();
  const t = useTheme();

  useEffect(() => {
    hydrate().then(() => {
      // on-device models: load what's on the phone; after onboarding, finish any download that
      // was left (on Wi-Fi) in the background
      loadModels()
        .then(() => (getState().onboarded ? startDownloads({ wifiOnly: true }) : undefined))
        .catch(() => {});
      onForeground();
    });
    const sub = RNAppState.addEventListener('change', (s) => s === 'active' && onForeground());
    return () => sub.remove();
  }, []);

  if (!hydrated) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}>
        <ActivityIndicator color={t.accent} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }}>
        <Stack.Screen name="(main)" />
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        <Stack.Screen name="capture" options={sheet([0.55, 0.9])} />
        <Stack.Screen name="dictate" options={{ presentation: Platform.OS === 'web' ? 'modal' : 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="menu" options={sheet([0.6, 0.9])} />
        <Stack.Screen name="tasks" options={sheet([0.7, 0.95])} />
        <Stack.Screen name="avatar" options={{ presentation: Platform.OS === 'web' ? 'modal' : 'fullScreenModal', gestureEnabled: false }} />
      </Stack>
      <ToastHost />
      <MemoryToastHost />
    </SafeAreaProvider>
  );
}

/** Bottom sheets on phones; the web build has no form sheets, so use a regular modal there. */
function sheet(detents: number[]) {
  return Platform.OS === 'web'
    ? ({ presentation: 'modal', headerShown: false } as const)
    : ({ presentation: 'formSheet', sheetAllowedDetents: detents, headerShown: false } as const);
}

/** When the user comes back: maybe the companion had a thought; refresh scheduled nudges. */
function onForeground() {
  const s = getState();
  if (!s.onboarded) return;
  maybeThink();
  setState({ lastActiveAt: Date.now() });
  scheduleNudges().catch(() => {});
}

/**
 * If a screen hits an error, show a gentle message with a way back instead of closing the app
 * (expo-router uses this for every route under this layout).
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14, backgroundColor: t.bg }}>
      <Text style={{ fontSize: 22, fontWeight: '700', color: t.text, textAlign: 'center' }}>Something went wrong</Text>
      <Text style={{ fontSize: 15, color: t.sub, textAlign: 'center' }}>{error.message}</Text>
      <Pressable onPress={retry} accessibilityRole="button" style={{ marginTop: 8, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 24, backgroundColor: t.accent }}>
        <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '600' }}>Try again</Text>
      </Pressable>
    </View>
  );
}
