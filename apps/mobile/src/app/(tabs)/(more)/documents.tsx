import { documentProjects } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { personalDocuments } from '../../../lib/personalDocuments';
import { Filter } from '../../../components/Filters';
import { Button, T, Empty, Group, IconTile, Row, Screen, SearchField } from '../../../components/ui';
import { WorkspaceFiles } from '../../../components/WorkspaceFiles';
import { Written } from '../../../components/Written';

export default function Documents() {
  const { data } = useWorkspace();
  const asked = useLocalSearchParams<{ view?: string; project?: string }>();
  const view = asked.view === 'files' ? 'files' : 'documents';
  const project = data.projects.find(p => p.id === asked.project)?.id ?? '';
  const [query,setQuery] = useState('');
  const key = 'cohivra:folders:'+data.workspace.id+':'+data.userId;
  const [saved,setSaved] = useState<{key:string; ids:string[]}>();
  useEffect(()=>{
    let active = true;
    void AsyncStorage.getItem(key).then(value=>{
      const ids = JSON.parse(value || '[]');
      if (active && Array.isArray(ids)) setSaved({key,ids});
    }).catch(()=>{});
    return ()=>{active=false;};
  },[key]);
  const remembered = saved?.key===key ? saved.ids : [];
  async function remember(id:string) {
    const ids = [...remembered,id];
    setSaved({key,ids});
    await AsyncStorage.setItem(key,JSON.stringify(ids));
  }
  const back = <Button label="All project folders" kind="quiet" onPress={() => router.setParams({ project: '', view:'documents' })} />;
  if (view === 'files') return <WorkspaceFiles project={project} controls={<>
    {back}
    {data.projects.length > 1 && <Filter plain label="Project" value={project} onChange={id => router.setParams({ project: id })}
      options={[{ id: '', label: 'All projects' }, ...data.projects.map(p => ({ id: p.id, label: p.name }))]} />}
  </>} />;
  if (project) return <Written key={project} project={project} controls={back} remembered={remembered} remember={remember} />;
  const { archived, projects } = documentProjects(data, new Set(data.projects.filter(p=>p.archived_at).map(p=>p.id)));
  const visible = projects.filter(p=>p.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <><Stack.Screen options={{ title: 'Documents', headerRight: () => null }} /><Screen tools={<>
    <T tone="muted" size="caption">Your files and folders, organized by project.</T>
    {(projects.length>10 || !!query) && <SearchField label="Search projects" value={query} onChangeText={setQuery} />}
  </>}>
    {visible.length ? <Group>{visible.map(p => {
      const {pages,documents,tree}=personalDocuments(data,p.id,remembered);
      const n=pages.length+documents.length;
      return <Row key={p.id} leading={<IconTile name="folder-outline" />} title={p.name}
        subtitle={n+(n===1?' file':' files')+' · '+tree.length+(tree.length===1?' folder':' folders')+(archived.has(p.id)?' · Archived':'')}
        onPress={() => router.setParams({ project: p.id })} />;
    })}</Group> : <Empty icon="folder-outline">{projects.length?'No matching projects.':'Create a project to see its folder here.'}</Empty>}
    <Button label="Workspace files and links" kind="quiet" onPress={()=>router.setParams({view:'files'})} />
  </Screen></>;
}
