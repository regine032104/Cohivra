import { HeaderFill } from '../../../../components/ui';
import { Stack } from 'expo-router';
import { font } from '../../../../lib/fonts';
import { useColors } from '../../../../components/ui';

export const unstable_settings = { initialRouteName: 'index' };

export default function Layout() {
  const c = useColors();
  return <Stack screenOptions={{ headerShadowVisible: false, headerBackground: () => <HeaderFill />, headerTintColor: c.accent,
    headerTitleStyle: { fontFamily: font.display, fontSize: 23, color: c.ink },
    headerBackButtonDisplayMode: 'minimal' }}>
    <Stack.Screen name="index" options={{ title: 'Projects' }} />
    <Stack.Screen name="overview" options={{ headerShown: false }} />
    <Stack.Screen name="list" options={{ title: 'Tasks' }} />
    <Stack.Screen name="report" options={{ title: 'Reports' }} />
  </Stack>;
}
