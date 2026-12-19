import { useWorkspace } from '@cohivra/shared/react';
import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { CreateMenu } from '../../../../components/CreateMenu';
import { ProjectList } from '../../../../components/ProjectOverview';

export default function Projects() {
  const { data } = useWorkspace();
  const asked = useLocalSearchParams<{ project?: string; view?: string; status?: string; due?: string; board?: string }>();
  if (asked.view === 'tasks' || asked.view === 'tickets' || asked.status || asked.due || asked.board || asked.project === 'all') {
    return <Redirect href={{ pathname: '/tasks/list', params: asked }} />;
  }
  if (asked.project) return <Redirect href={{ pathname: '/tasks/overview', params: { project: asked.project } }} />;
  return <>
    <Stack.Screen options={{ headerRight: () => <CreateMenu /> }} />
    <ProjectList projects={data.projects.filter(p => !p.archived_at)} open={project => router.push({ pathname: '/tasks/overview', params: { project } })} />
  </>;
}
