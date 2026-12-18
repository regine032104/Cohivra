import { brand, radius, searchWorkspace, space, type SearchResult } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Empty, Group, Row, SearchField, T } from './ui';
import corner from '../../assets/corner.png';
import mark from '../../assets/cohivra-mark.png';

export function BrandPanel({ title, note, children }: { title: string; note: string; children?: ReactNode }) {
  return <View style={styles.panel}>
    <Image accessible={false} source={corner} style={styles.corner} />
    <Image accessible={false} source={mark} style={styles.mark} />
    <View style={{ gap: space.xs }}>
      <T size="display" style={{ color: brand.onCharcoal, fontWeight: '700', letterSpacing: -0.6 }}>{title}</T>
      <T size="caption" style={{ color: brand.caption }}>{note}</T>
    </View>
    {children}
  </View>;
}

export function HomeSearch({ now }: { now: Date }) {
  const { data } = useWorkspace();
  const [query, setQuery] = useState('');
  const results = query.trim() ? searchWorkspace(data, query) : [];
  function open({ id, label }: SearchResult) {
    setQuery('');
    switch (label) {
      case 'Project': return router.navigate({ pathname: '/tasks', params: { project: id, view: 'tasks', board: 'table', status: '', priority: '', due: '', person: '' } });
      case 'QA ticket': return router.push({ pathname: '/ticket/[id]', params: { id } });
      case 'Task': return router.push({ pathname: '/task/[id]', params: { id } });
      case 'Meeting': return router.push({ pathname: '/meeting/[id]', params: { id } });
      default: return router.push({ pathname: '/document/[id]', params: { id } });
    }
  }
  return <>
    <BrandPanel title="Today" note={now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}>
      <SearchField label="Search workspace" value={query} onChangeText={setQuery} />
    </BrandPanel>
    {!!query.trim() && (results.length ?
      <Group>{results.map(r => <Row key={r.label + r.id} title={r.title} subtitle={r.label} onPress={() => open(r)} />)}</Group>
      : <Empty icon="search">No results for this title.</Empty>)}
  </>;
}

const styles = StyleSheet.create({
  panel: { backgroundColor: brand.charcoal, borderRadius: radius.hero, padding: space.lg, gap: space.lg, overflow: 'hidden' },
  mark: { height: 30, width: 30 },
  corner: { position: 'absolute', right: 0, top: 0, width: 144, height: 54 },
});
