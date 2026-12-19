import { Stack } from 'expo-router';
import { HeaderFill, useColors } from '../../../components/ui';
import { font } from '../../../lib/fonts';

export const unstable_settings = { initialRouteName: 'meetings' };

export default function Layout() {
  const c = useColors();
  return <Stack screenOptions={{
    headerBackground: () => <HeaderFill />, headerShadowVisible: false, headerTintColor: c.accent,
    headerTitleStyle: { color: c.accent, fontFamily: font.semibold, fontSize: 16 },
  }}>
    <Stack.Screen name="meetings" options={{ headerShown: false }} />
    <Stack.Screen name="meeting/[id]" options={{ title: 'Meetings' }} />
  </Stack>;
}
