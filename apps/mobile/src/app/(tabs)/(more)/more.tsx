import { useWorkspace } from '@cohivra/shared/react';
import { router } from 'expo-router';
import { Image, View } from 'react-native';
import { Button, Group, Heading, IconTile, Row, Screen } from '../../../components/ui';

export default function More() {
  const { data, store } = useWorkspace();
  const me = data.members.find(member => member.user_id === data.userId);
  const photo = (me as { web_avatar?: string } | undefined)?.web_avatar;
  return <Screen>
    <Heading>Quick links</Heading>
    <Group>
      <Row leading={<IconTile name="checkbox-outline" />} title="Tasks" onPress={() => router.navigate('/tasks/list?view=tasks&project=all')} />
      <Row leading={<IconTile name="ticket-outline" />} title="QA tickets" onPress={() => router.navigate('/tasks/list?view=tickets&project=all&ticketStatus=')} />
      <Row leading={<IconTile name="document-text-outline" />} title="Documents" onPress={() => router.push('/documents')} />
      <Row leading={<IconTile name="calendar-outline" />} title="Meeting minutes" onPress={() => router.navigate('/meetings?view=minutes')} />
    </Group>
    <View style={{marginVertical:12}}><Button label="Group chat" kind="quiet" onPress={()=>router.push('/chat')} /></View>
    <Heading>Account</Heading>
    <Group>
      <Row title={me?.full_name || 'My profile'} subtitle={store.mode==='cloud' ? me?.email || data.workspace.name : 'Saved on this device only'}
        leading={photo?.startsWith('data:image/jpeg;base64,/9j/') ?
          <Image source={{ uri: photo }} style={{width:44,height:44,borderRadius:22}} /> : <IconTile name="person-outline" />}
        onPress={()=>router.push('/settings')} />
      <Row leading={<IconTile name="settings-outline" />} title="Settings" onPress={()=>router.push('/settings')} />
    </Group>
  </Screen>;
}
