import { useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { workSummary, dashboard, formatDate, formatDateTime, isOverdue, isTicket, localDate, progress, STATUSES, type Project } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import { gauge, glass, glassLine, header, panelShadow } from '../lib/palette';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CreateMenu } from './CreateMenu';
import { Button, Empty, Screen, Segmented, T, useColors, type IconName } from './ui';

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const dark = useColorScheme() === 'dark', c = useColors();
  return <LinearGradient colors={dark ? glass.dark : glass.light} locations={[0,0.7,1]}
    start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
    style={[styles.panel, { borderColor: glassLine(c), boxShadow: panelShadow(c) }]}>
    <View style={styles.line}>
      <T size="lead" style={{ fontWeight: '700', letterSpacing: -0.35, flexShrink: 1 }}>{title}</T>
      {action}
    </View>
    {children}
  </LinearGradient>;
}

function Jump({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="link" hitSlop={9} onPress={onPress}>
    <T size="caption" tone="accent" bold>{label} →</T>
  </Pressable>;
}

function LinkRow({ label, onPress, icon, note, late }: {
  label: string; onPress: () => void; icon?: IconName; note?: string; late?: boolean;
}) {
  const c = useColors();
  return <Pressable accessibilityRole="link" onPress={onPress} style={({pressed}) => [styles.row, { borderColor: c.line, opacity: pressed ? 0.55 : 1 }]}>
    {icon && <Ionicons name={icon} size={16} color={c.accent} />}
    <View style={{ flex: 1 }}>
      <T style={{ fontSize: 14, fontWeight: '600' }}>{label}</T>
      {note && <T size="caption" tone={late ? 'danger' : 'muted'}>{note}</T>}
    </View>
    <Ionicons name="chevron-forward" size={15} color={c.ink} />
  </Pressable>;
}

function Meter({ value }: { value: number }) {
  const c = useColors();
  return <View accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:value}}
    style={{ height: 6, borderRadius: 4, overflow: 'hidden', backgroundColor: c.sunken }}>
    <LinearGradient colors={gauge} start={{x:0,y:0}} end={{x:1,y:0}}
      style={{ height: 6, width: (value + '%') as `${number}%` }} />
  </View>;
}

export function ProjectList({ projects, open }: { projects: Project[]; open: (id: string) => void }) {
  const { data } = useWorkspace();
  const [layout,setLayout] = useState<'list'|'cards'>('list');
  return <Screen tools={!!projects.length && <View style={{flexDirection:'row',alignItems:'center',gap:10}}>
    <View style={{flex:1}}><Segmented label="View" value={layout} onChange={setLayout} options={[{id:'list',label:'List'},{id:'cards',label:'Cards'}]} /></View>
    <Button label="Task list" kind="quiet" onPress={()=>router.push('/tasks/list?project=all')} />
  </View>}>
    {!projects.length && <Empty icon="folder-outline">Create a project to get started.</Empty>}
    {projects.map(p => {
      const tasks = data.tasks.filter(t => t.project_id === p.id);
      const percent = progress(tasks);
      const overdue = tasks.filter(t=>isOverdue(t)).length;
      if (layout === 'list') return <Pressable key={p.id} accessibilityRole="link" onPress={()=>open(p.id)}>
        <Panel title={p.name} action={<T size="caption" tone="accent" bold>{p.key}</T>}>
          {!!p.description && <T size="caption" tone="muted">{p.description}</T>}
          <View style={styles.line}>
            <T tone="muted" size="caption">{p.archived_at ? 'Archived' : p.due_date ? formatDate(p.due_date+'T12:00') : 'No due date'}</T>
            <T size="caption" bold>{tasks.length} work items</T>
            {!!overdue && <T size="caption" tone="danger">{overdue} overdue</T>}
          </View>
          <View style={styles.line}><View style={{flex:1}}><Meter value={percent} /></View><T size="caption">{percent}%</T></View>
        </Panel>
      </Pressable>;
      return <Pressable key={p.id} accessibilityRole="link" onPress={() => open(p.id)}>
        <Panel title={p.name} action={<T tone="accent" size="caption" bold>Open →</T>}>
          <T size="caption" tone="muted">{p.archived_at ? 'Archived' : p.description?.trim() || p.key}</T>
          <Meter value={percent} />
          <View style={styles.line}>
            <T size="caption">{tasks.length} work items</T>
            <T size="caption" bold>{percent}% complete</T>
          </View>
        </Panel>
      </Pressable>;
    })}
  </Screen>;
}

function useProject() {
  const { data } = useWorkspace();
  const { project: id } = useLocalSearchParams<{ project?: string }>();
  const project = data.projects.find(p => p.id === id);
  const tasks = data.tasks.filter(t => t.project_id === id);
  return { data, project, tasks };
}

function projects() {
  router.dismissTo('/tasks');
}

function MissingProject() {
  return <SafeAreaView style={{ flex: 1 }} edges={['top']}><Screen>
    <Jump label="Projects" onPress={projects} />
    <Empty icon="folder-outline">This project is no longer available.</Empty>
  </Screen></SafeAreaView>;
}

export function ProjectOverview() {
  const { data, project, tasks } = useProject();
  const c = useColors();
  const dark = useColorScheme() === 'dark';
  if (!project) return <MissingProject />;
  const owners = new Set(tasks.map(t => t.assignee_id));
  const members = data.members.filter(m => owners.has(m.user_id));
  const percent = progress(tasks);
  const upcoming = dashboard(data).upcoming.filter(m => m.project_id === project.id);
  const due = tasks.filter(t => t.status !== 'done' && t.due_date).sort((a,b) => a.due_date!.localeCompare(b.due_date!));
  const params = { project: project.id };
  const meetings = (view: 'meetings' | 'minutes') => router.navigate({ pathname: '/meetings', params: { ...params, view } });
  const list = (view: 'tasks' | 'tickets') => router.push({ pathname: '/tasks/list', params: { ...params, view } });

  return <View style={{ flex: 1 }}>
    <LinearGradient colors={dark ? header.dark : header.light}
      start={{x:0,y:0}} end={{x:1,y:0.6}} style={{ borderBottomWidth: 1, borderColor: dark ? c.line : '#fff' }}>
      <SafeAreaView edges={['top']} style={{ paddingHorizontal:16, paddingBottom:11, paddingTop:6 }}>
        <Pressable onPress={projects} accessibilityRole="link" style={styles.back}>
          <Ionicons name="chevron-back" size={16} color={c.accent} />
          <T tone="accent" bold style={{ fontSize:14 }}>Projects</T>
        </Pressable>
        <View style={styles.line}>
          <View style={{ flex:1, gap:2 }}>
            <T size="display" style={{letterSpacing:-0.7}}>{project.name}</T>
            <T size="caption" tone="muted">{project.description?.trim() || project.key}</T>
          </View>
          <View style={{flexDirection:'row', alignItems:'center'}}>
            {members.slice(0, 3).map(m => {
              const photo = (m as {web_avatar?: string}).web_avatar;
              return <View key={m.id} accessible accessibilityLabel={m.full_name} style={[styles.avatar,{backgroundColor:c.accentSoft,borderColor:c.surface}]}>
                {photo?.startsWith('data:image/') ? <Image source={{uri:photo}} style={StyleSheet.absoluteFill} />
                  : <T tone="accent" bold style={{fontSize:11}}>{m.full_name.slice(0,1).toUpperCase()}</T>}
              </View>;
            })}
            {members.length > 3 && <T size="caption" tone="muted">+{members.length-3}</T>}
          </View>
          <CreateMenu project={project.id} />
        </View>
      </SafeAreaView>
    </LinearGradient>
    <Screen>
      <View style={{gap:18}}>
        {workSummary(tasks).blocked.map(t => <T key={t.id} tone="danger">Blocked · {t.title} — {t.blocked_reason}</T>)}
        <Panel title="Overall progress including QA" action={project.due_date &&
          <View style={{backgroundColor:c.sunken,borderRadius:7,paddingHorizontal:8,paddingVertical:5}}>
            <T tone="muted" size="caption" bold>Due {formatDate(project.due_date+'T12:00')}</T>
          </View>}>
          <Meter value={percent} />
          <View style={styles.line}>
            <T style={{fontSize:14,flexShrink:1}}>{workSummary(tasks).label}</T>
            <T bold style={{fontSize:14}}>{percent}%</T>
          </View>
          <View style={{borderTopWidth:1,borderColor:c.line,marginTop:6,paddingTop:14,alignItems:'flex-start'}}>
            <Jump label="View report" onPress={() => router.push({ pathname: '/tasks/report', params })} />
          </View>
        </Panel>
        <Panel title="Task deadlines" action={<Jump label="All tasks" onPress={() => list('tasks')} />}>
          {!due.length && <T tone="muted" style={{fontSize:14}}>No open tasks with deadlines.</T>}
          {due.slice(0,6).map(t => <LinkRow key={t.id} label={t.title} icon="time-outline" late={isOverdue(t,localDate())}
            note={formatDate(t.due_date!+'T12:00')} onPress={() => router.push({pathname:isTicket(t)?'/ticket/[id]':'/task/[id]',params:{id:t.id}})} />)}
        </Panel>
        <Panel title="Upcoming meetings" action={<Jump label="All meetings" onPress={() => meetings('meetings')} />}>
          {!upcoming.length && <T tone="muted" style={{fontSize:14}}>No scheduled meetings.</T>}
          {upcoming.slice(0,4).map(m => <LinkRow key={m.id} label={m.title} note={formatDateTime(m.starts_at)}
            onPress={() => router.push({pathname:'/meeting/[id]',params:{id:m.id}})} />)}
        </Panel>
        <Panel title="Project resources">
          <View>
            <LinkRow icon="document-text-outline" label="Project documents" onPress={() => router.push({pathname:'/documents',params:{...params,view:'documents'}})} />
            <LinkRow icon="calendar-outline" label="Meeting minutes" onPress={() => meetings('minutes')} />
            <LinkRow icon="ticket-outline" label="QA tickets" onPress={() => list('tickets')} />
          </View>
        </Panel>
      </View>
    </Screen>
  </View>;
}

export function ProjectReport() {
  const { data, project, tasks } = useProject();
  if (!project) return <MissingProject />;
  const tickets = tasks.filter(isTicket);
  const meetings = data.meetings.filter(m=>m.project_id===project.id && m.status!=='cancelled');
  const minutes = meetings.filter(m=>data.pages.some(p=>p.meeting_id===m.id && p.kind==='mom'));
  const documents = data.pages.filter(p=>p.project_id===project.id && !p.meeting_id && !p.task_id);
  const complete = (items: typeof tasks) => items.length ? items.filter(t=>t.status==='done').length+' / '+items.length : 'None';
  return <Screen>
    <Panel title={project.name}>
      {Object.entries({'Tasks complete':complete(tasks.filter(t => !isTicket(t))),'Blocked work items':workSummary(tasks).blocked.length,'QA resolved':complete(tickets),'Meetings':meetings.length,
        'Overdue':tasks.filter(t=>isOverdue(t,localDate())).length,'Meeting minutes':minutes.length,'Standalone documents':documents.length})
        .map(([label,value]) => <View key={label} style={styles.line}><T>{label}</T><T bold>{value}</T></View>)}
    </Panel>
    <Panel title="Work items by status including QA">
      {STATUSES.map(s => {
        const count = tasks.filter(t => t.status===s.id).length;
        return <View key={s.id} style={{gap:6}}>
          <View style={styles.line}><T>{s.label}</T><T bold>{count}</T></View>
          <Meter value={tasks.length ? Math.round(100*count/tasks.length) : 0} />
        </View>;
      })}
    </Panel>
  </Screen>;
}

const styles = StyleSheet.create({
  line: {flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  back: {flexDirection:'row',alignItems:'center',alignSelf:'flex-start',gap:2,minHeight:46,marginLeft:-4},
  panel: {padding:15,gap:12,borderRadius:16,borderWidth:1},
  row: {minHeight:48,flexDirection:'row',gap:10,alignItems:'center',borderBottomWidth:StyleSheet.hairlineWidth,paddingVertical:8},
  avatar: {width:28,height:28,marginLeft:-5,borderWidth:1,borderRadius:14,overflow:'hidden',alignItems:'center',justifyContent:'center'},
});
