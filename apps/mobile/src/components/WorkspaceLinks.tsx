import { router } from 'expo-router';
import { glassLine } from '../lib/palette';
import { Pressable, StyleSheet, View } from 'react-native';
import { GlassFill, IconTile, T, useColors } from './ui';

const links = [
  { title: 'Projects', icon: 'folder-outline', href: '/tasks' },
  { title: 'Tasks', icon: 'checkbox-outline', href: '/tasks/list?project=all&view=tasks' },
  { title: 'Team Hub', icon: 'megaphone-outline', href: '/meetings' },
  { title: 'QA tickets', icon: 'ticket-outline', href: '/tasks/list?project=all&view=tickets&ticketStatus=' },
] as const;

export function WorkspaceLinks() {
  const borderColor = glassLine(useColors());
  return <View style={styles.grid}>
    {links.map(({ title, icon, href }) => (
      <Pressable key={title} accessibilityRole="link" onPress={() => router.navigate(href)}
        style={({ pressed }) => [styles.link, { borderColor, opacity: pressed ? .7 : 1 }]}>
        <GlassFill />
        <IconTile name={icon} />
        <T bold style={{ flex: 1, fontSize: 14 }}>{title}</T>
      </Pressable>
    ))}
  </View>;
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  link: {
    flexBasis: '46%', flexGrow: 1, minHeight: 62, overflow: 'hidden',
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 8,
    borderWidth: 1, borderRadius: 16,
  },
});
