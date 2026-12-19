import { useWorkspace } from '@cohivra/shared/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { OptionSheet } from './Board';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text } from 'react-native';
import { font } from '../lib/fonts';
import { useTheme } from '../lib/theme';
import { ActionFill, useColors } from './ui';

const actions = [
  { id: 'project', label: 'New project' },
  { id: 'ticket', label: 'New ticket' },
  { id: 'meeting', label: 'New meeting' },
  { id: 'task', label: 'New task' },
] as const;

export function CreateTrigger({open,onPress}:{open:boolean;onPress:()=>void}) {
  const c = useColors();
  const color = useTheme().accent === 'blue' ? '#fff' : c.accentInk;
  return <Pressable accessibilityRole="button" accessibilityLabel="Create" accessibilityState={{ expanded: open }}
      onPress={onPress} hitSlop={5}
      style={({pressed}) => ({ minHeight:40, borderRadius:22, overflow:'hidden', flexDirection:'row',
        alignItems:'center', gap:5, paddingHorizontal:11, opacity:pressed ? 0.8 : 1,
        backgroundColor:c.accent,boxShadow:'inset 0 1px 3px #aee5ffad, 0 5px 14px -4px #1955ee8a' })}>
      <ActionFill />
      <Ionicons name="add" size={16} color={color} />
      <Text style={{color,fontSize:14,fontFamily:font.bold}}>Create</Text>
      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={12} color={color} />
    </Pressable>;
}

export function CreateMenu({ project = '' }: { project?: string }) {
  const { data, canEdit } = useWorkspace();
  const [open, setOpen] = useState(false);
  if (!canEdit) return null;
  const hasProject = data.projects.some(p => !p.archived_at);
  return <>
    <CreateTrigger open={open} onPress={() => setOpen(true)} />
    {open && <OptionSheet title="Create" onClose={() => setOpen(false)}
      options={actions.filter(action => action.id !== 'task' || hasProject)}
      onPick={kind => {
        if (kind === 'project') router.push('/new-project');
        else if (kind === 'meeting') router.push({ pathname: '/new-meeting', params: { project } });
        else router.push({ pathname: '/new-task', params: { project, kind } });
      }} />}
  </>;
}
