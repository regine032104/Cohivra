import { useFonts } from 'expo-font';
import { type } from '@cohivra/shared';
import { faces, font } from '../lib/fonts';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Gate } from '../components/Gate';
import { BarButton, useColors } from '../components/ui';

const SHEETS = [['new-project', 'New project'], ['new-meeting', 'New meeting']] as const;

export default function RootLayout() {
  const dark = useColorScheme() === 'dark';
  const c = useColors();
  const [loaded, error] = useFonts(faces);
  if (!loaded && !error) return null;
  const base = dark ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, primary: c.accent, background: c.canvas, card: c.surface, text: c.ink, border: c.line } };
  return (
    <SafeAreaProvider>
      <ThemeProvider value={theme}>
        <StatusBar style="auto" />
        <Gate>
          <Stack screenOptions={{ headerTintColor: c.accent, headerTitleStyle: { color: c.ink, fontFamily: font.bold, fontSize: type.title }, headerShadowVisible: false, headerBackButtonDisplayMode: 'minimal' }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="task/[id]" options={{ title: 'Task' }} />
            <Stack.Screen name="ticket/[id]" options={{ title: 'QA ticket' }} />
            <Stack.Screen name="document/[id]" options={{ title: 'Document' }} />
            <Stack.Screen name="meeting/[id]" options={{ title: 'Meeting' }} />
            <Stack.Screen name="settings" options={{ title: 'Settings' }} />
            {SHEETS.map(([name, title]) => (
              <Stack.Screen key={name} name={name} options={{ title, presentation: 'modal', headerLeft: () => <BarButton label="Cancel" onPress={() => router.back()} /> }} />
            ))}
          </Stack>
        </Gate>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
