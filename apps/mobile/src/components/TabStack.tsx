import { space, type } from '@cohivra/shared';
import { Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { font } from '../lib/fonts';
import { HeaderFill, useColors } from './ui';

/** Only the root tab screens use the section banner. Detail screens keep
 * their native back buttons, and Home has its own larger search panel. */
export function TabStack({ title }: { title: string }) {
  const c = useColors();
  return (
    <Stack screenOptions={{
      headerTintColor: c.accent,
      headerTitleStyle: { color: c.ink, fontFamily: font.display, fontSize: type.title },
      headerStyle: { backgroundColor: c.surface },
      headerShadowVisible: false,
      contentStyle: { backgroundColor: c.canvas },
      header: ({ options }) => (
        <SafeAreaView edges={['top']} style={{ backgroundColor: c.canvas }}>
          <HeaderFill />
          <View style={styles.banner}>
            <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>{options.title ?? title}</Text>
            {options.headerRight && <View style={styles.action}>
              {options.headerRight({ tintColor: c.accent, canGoBack: false })}
            </View>}
          </View>
        </SafeAreaView>
      ),
    }}>
      <Stack.Screen name="index" options={{ title }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, marginHorizontal: space.lg,
    minHeight: 62,
    paddingVertical: space.sm,
  },
  title: { fontSize: type.display, fontFamily: font.display, flex: 1, letterSpacing: -0.6 },
  action: { maxWidth: '52%', minHeight: 44, minWidth: 44, justifyContent: 'center' },
});
