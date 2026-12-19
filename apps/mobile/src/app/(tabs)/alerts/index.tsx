import { View } from 'react-native';
import { useState } from 'react';
import { AlertRow, useAlerts } from '../../../components/Alerts';
import { Button, Empty, Group, Screen, Segmented, T } from '../../../components/ui';

export default function Notifications() {
  const [filter, setFilter] = useState<'all'|'unread'>('all');
  const { items, unread, markRead, error } = useAlerts();
  const visible = filter === 'all' ? items : items?.filter(item => !item.read_at);
  return <Screen tools={<View style={{flexDirection:"row", alignItems:"center", gap:8}}>
    <View style={{flex:1}}>
    <Segmented label="Show" options={[{id:'all',label:'All'}, {id:'unread',label:'Unread (' + unread + ')'}]} value={filter} onChange={setFilter} /></View>
    {!!unread && <Button label="✓  Mark all read" kind="quiet" onPress={() => void markRead()} />}
  </View>}>
    {error && <T tone="danger">{error}</T>}
    {!error && !visible && <T tone="muted">Loading notifications…</T>}
    {visible?.length === 0 && <Empty icon="notifications-outline">{filter === 'all' ? 'No notifications yet.' : 'You’re all caught up.'}</Empty>}
    <Group>{visible?.map(item => <AlertRow key={item.id} item={item} />)}</Group>
  </Screen>;
}
