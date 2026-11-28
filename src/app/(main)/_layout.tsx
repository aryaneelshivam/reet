import { Redirect, Stack } from 'expo-router';
import { useTheme } from '../../components/theme';
import { useStore } from '../../lib/store';

/** Home is the character; everything else is a page pushed on top of it (from the menu). */
export default function MainLayout() {
  const onboarded = useStore((s) => s.onboarded);
  const t = useTheme();
  if (!onboarded) return <Redirect href="/onboarding" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg }, animation: 'slide_from_right' }} />;
}
