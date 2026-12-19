import { Stack } from 'expo-router';
import { HeaderFill, useColors } from '../../../components/ui';
import { font } from '../../../lib/fonts';

export const unstable_settings = { initialRouteName: 'tasks' };

export default function Layout() {
  const c = useColors();
  return <Stack screenOptions={{
    headerBackground: () => <HeaderFill />, headerShadowVisible: false, headerTintColor: c.accent,
    headerTitleStyle: { color: c.accent, fontFamily: font.semibold, fontSize: 16 },
  }}>
    <Stack.Screen name="tasks" options={{ headerShown: false }} />
    <Stack.Screen name="task/[id]" options={{ title: 'Tasks' }} />
    <Stack.Screen name="ticket/[id]" options={{ title: 'QA tickets' }} />
  </Stack>;
}
