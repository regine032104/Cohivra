import { activeProjectWork, searchWorkspace, space, type SearchResult } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { CreateMenu } from './CreateMenu';
import { Card, Empty, Group, Row, SearchField, T } from './ui';

import mark from '../../assets/ocean-mark.png';

export function BrandPanel({ title, note, children }: { title: string; note: string; children?: ReactNode }) {
  return <Card>
    <View style={styles.line}>
      <Image accessible={false} source={mark} style={styles.mark} />
      <T size="display" style={{ letterSpacing: -0.6 }}>{title}</T>
    </View>
    <T tone="muted">{note}</T>
    {children}
  </Card>;
}

export function HomeSearch({ now }: { now: Date }) {
  const { data } = useWorkspace();
  const [query, setQuery] = useState('');
  const results = query.trim() ? searchWorkspace(activeProjectWork(data), query) : [];
  function open({ id, label }: SearchResult) {
    setQuery('');
    switch (label) {
      case 'Project': return router.push({ pathname: '/tasks/overview', params: { project: id } });
      case 'QA ticket': return router.push({ pathname: '/ticket/[id]', params: { id } });
      case 'Task': return router.push({ pathname: '/task/[id]', params: { id } });
      case 'Meeting': return router.push({ pathname: '/meeting/[id]', params: { id } });
      default: return router.push({ pathname: '/document/[id]', params: { id } });
    }
  }
  return <>
    <View style={[styles.line,{paddingTop:10}]}>
      <Image accessibilityLabel="Cohivra" source={mark} style={styles.mark} />
      <View style={{ flex: 1 }}><SearchField label="Search projects, tasks, meetings…" value={query} onChangeText={setQuery} /></View>
    </View>
    <View style={[styles.line, { paddingVertical: space.xs }]}>
      <View style={{ flex: 1 }}>
        <T size="display" style={{ letterSpacing: -0.6 }}>Today</T>
        <T size="caption" tone="muted">{now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</T>
      </View>
      <CreateMenu />
    </View>

    {!!query.trim() && (results.length ?
      <Group>{results.map(r => <Row key={r.label + r.id} title={r.title} subtitle={r.label} onPress={() => open(r)} />)}</Group>
      : <Empty icon="search">No results for this title.</Empty>)}
  </>;
}

const styles = StyleSheet.create({
  mark: { height: 23, width: 21 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
