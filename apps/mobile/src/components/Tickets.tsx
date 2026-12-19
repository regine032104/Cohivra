import { activeProjectWork, ticketSummaryText, formatDate, isOverdue, memberName, priorityLabel, statusLabel } from '@cohivra/shared';
import { visibleTickets } from '../lib/tickets';
import { useWorkspace } from '@cohivra/shared/react';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { priorityColors, workColors } from '../lib/palette';
import { Pressable, View } from 'react-native';
import { ProjectSearchRow } from './Filters';
import { Pill } from './Board';
import { Button, Empty, Card, Screen, SearchField, T, useColors } from './ui';

export function Tickets({ tabs, projectPicker, project, status, onStatus }: {
  tabs: ReactNode; projectPicker: ReactNode; project: string; status: string; onStatus: (value: string) => void;
}) {
  const { data } = useWorkspace();
  const c = useColors(), statusColors = workColors(c);
  const [query, setQuery] = useState('');
  const filtering = !!(query || status);
  const shown = visibleTickets({ tasks: project ? data.tasks : activeProjectWork(data).tasks, pages: data.pages }, { project, status, priority: '', query });
  const open = (id: string) => router.push({ pathname: '/ticket/[id]', params: { id } });

  return (
    <Screen tools={<>
      {tabs}
      <ProjectSearchRow picker={projectPicker}
        search={(shown.length > 10 || !!query) && <SearchField label="Search tickets" value={query} onChangeText={setQuery} />} />
      {!!status && <Button kind="quiet" label="Show all tickets" onPress={() => { setQuery(''); onStatus(''); }} />}
    </>}>
      <T tone="muted" size="caption">{ticketSummaryText(shown)}</T>
      {shown.map(t => {
        const owner = data.projects.find(p=>p.id === t.project_id);
        return <Pressable key={t.id} accessibilityRole="button" onPress={() => open(t.id)} style={({pressed})=>({opacity:pressed?0.7:1})}>
          <Card edge={isOverdue(t) ? c.danger : statusColors[t.status].edge}>
            <View style={{flexDirection:'row', alignItems:'center', gap:10}}>
              <View style={{flex:1,gap:3}}>
                <T bold>{t.title}</T>
                <T tone="muted" size="caption">{[owner?.name, t.severity, t.blocked_reason && 'Blocked'].filter(Boolean).join(' · ')}</T>
              </View>
              <Pill label={statusLabel(t.status)} colors={statusColors[t.status]} />
            </View>
            <View style={{flexDirection:'row', alignItems:'center', justifyContent:'space-between'}}>
              <T tone="muted" size="caption">{owner?.key || 'QA'}-{t.number}</T>
              <Pill label={priorityLabel(t.priority)} colors={priorityColors(c)[t.priority]} />
            </View>
            <View style={{flexDirection:'row', alignItems:'center', gap:8}}>
              <T bold size="caption" style={{flex:1}}>{t.assignee_id ? memberName(data,t.assignee_id) : 'Unassigned'}</T>
              <T size="caption" tone={isOverdue(t)?'danger':'muted'}>{t.due_date ? formatDate(t.due_date+'T12:00') : 'No due date'}</T>
            </View>
          </Card>
        </Pressable>;
      })}
      {!shown.length && <Empty icon="pricetag-outline">{filtering ? 'No tickets match these filters.' : 'No QA tickets here yet.'}</Empty>}
    </Screen>
  );
}
