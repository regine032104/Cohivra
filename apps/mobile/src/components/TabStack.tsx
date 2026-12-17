import { brand, radius, space, type } from '@cohivra/shared';
import { Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { font } from '../lib/fonts';
import { useColors } from './ui';

/** Only the root tab screens use the section banner. Detail screens keep
 * their native back buttons, and Home has its own larger search panel. */
export function TabStack({ title }: { title: string }) {
  const c = useColors();
  return (
    <Stack screenOptions={{
      headerTintColor: c.accent,
      headerTitleStyle: { color: c.ink, fontFamily: font.bold, fontSize: type.title },
      headerStyle: { backgroundColor: c.surface },
      headerShadowVisible: false,
      contentStyle: { backgroundColor: c.canvas },
      header: title === 'Home' ? undefined : ({ options }) => (
        <SafeAreaView edges={['top']} style={{ backgroundColor: c.canvas }}>
          <View style={styles.banner}>
            <Text accessibilityRole="header" style={styles.title}>{options.title ?? title}</Text>
            {options.headerRight && <View style={[styles.action, { backgroundColor: c.surface }]}>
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
    backgroundColor: brand.charcoal, borderRadius: radius.lg, minHeight: 68,
    paddingLeft: space.lg, paddingRight: space.md, paddingVertical: space.sm,
  },
  title: { color: brand.onCharcoal, fontSize: type.display, fontFamily: font.bold, flex: 1, letterSpacing: -0.6 },
  action: { borderRadius: radius.md, maxWidth: '52%', paddingHorizontal: space.xs, minHeight: 44, minWidth: 44, justifyContent: 'center' },
});
