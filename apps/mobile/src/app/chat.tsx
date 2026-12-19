import Ionicons from '@expo/vector-icons/Ionicons';
import { CHAT_HISTORY, CHAT_LENGTH, initials, memberName, type ChatMessage } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import { router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator, FlatList, Image, Keyboard, KeyboardAvoidingView, Pressable, ScrollView,
  StyleSheet, Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Canvas, useColors, type IconName } from '../components/ui';
import { font } from '../lib/fonts';
import { useChat } from '../lib/useChat';
import { insetFill } from '../lib/palette';

const emoji = ['👍','❤️','😂','😮','😢','🙏','👏','🎉','🔥','💯','✅','👀','😊','🙌','🤝','💡'];
const back = () => router.canGoBack() ? router.back() : router.replace('/');

function Grid({ color }: { color: string }) {
  const { width, height } = useWindowDimensions();
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    {Array.from({ length: Math.ceil(width / 34) }, (_, i) =>
      <View key={'v'+i} style={{ position:'absolute', left: i*34, top:0, bottom:0, width:StyleSheet.hairlineWidth, backgroundColor:color }} />)}
    {Array.from({ length: Math.ceil(height / 34) }, (_, i) =>
      <View key={'h'+i} style={{ position:'absolute', top: i*34, left:0, right:0, height:StyleSheet.hairlineWidth, backgroundColor:color }} />)}
  </View>;
}

function Avatar({ name, photo, size = 32 }: { name: string; photo?: string; size?: number }) {
  const c = useColors();
  const shape = { width:size, height:size, borderRadius:size/2 };
  return photo?.startsWith('data:image/jpeg;base64,/9j/')
    ? <Image source={{ uri: photo }} style={shape} />
    : <View style={[styles.center, shape, { backgroundColor:c.accent }]}>
        <Text style={{ fontFamily:font.bold, fontSize:size*0.38, color:c.accentInk }}>{initials(name) || '?'}</Text>
      </View>;
}

function Action({ name, label, onPress, color, disabled }: {
  name: IconName; label: string; onPress: () => void; color: string; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.center, styles.action, { opacity:disabled ? 0.4 : pressed ? 0.55 : 1 }]}>
    <Ionicons name={name} size={24} color={color} />
  </Pressable>;
}

function together(a: ChatMessage, b?: ChatMessage) {
  if (!b || a.author_id !== b.author_id) return false;
  const first = new Date(a.created_at), second = new Date(b.created_at);
  return first.toDateString() === second.toDateString() && Math.abs(+first - +second) < 300000;
}

export default function Chat() {
  const c = useColors();
  const { data, canEdit } = useWorkspace();
  const { messages, offline, refresh, send, sending, failed, local, avatar } = useChat();
  const [draft, setDraft] = useState('');
  const [panel, setPanel] = useState<'emoji' | 'members' | 'mention' | 'search' | null>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const list = useRef<FlatList<ChatMessage>>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const searching = panel === 'search';
  const filter = searching ? query.trim().toLowerCase() : '';
  const rows = messages?.filter(m => !filter || m.body.toLowerCase().includes(filter) ||
    memberName(data, m.author_id).toLowerCase().includes(filter)).reverse() ?? [];
  const group = data.workspace.name;
  const count = data.members.length + (data.members.length === 1 ? ' member' : ' members');
  const people = data.members.map(member => {
    const photo = (member as {web_avatar?: string}).web_avatar;
    const mention = panel === 'mention';
    return <Pressable key={member.user_id} disabled={!mention} onPress={() => {
      setDraft(text => (text + (text && !text.endsWith(' ') ? ' ' : '') + '@' + member.full_name + ' ').slice(0,CHAT_LENGTH));
      setPanel(null);
      input.current?.focus();
    }} style={[styles.row, { paddingVertical:7, gap:10 }]}>
      <Avatar name={member.full_name} photo={photo} />
      <Text numberOfLines={1} style={[styles.label, { flex:1, color:c.ink }]}>{member.full_name}</Text>
      <Text style={[styles.small, { color:c.muted }]}>{member.position || member.role}</Text>
    </Pressable>;
  });
  function toggle(next: typeof panel) {
    Keyboard.dismiss();
    setPanel(panel === next ? null : next);
    if (next === 'search') setQuery('');
  }
  async function submit() {
    if (await send(draft.trim() || '👍')) {
      setDraft('');
      setPanel(null);
      list.current?.scrollToOffset({ offset:0 });
    }
  }
  function bubble({ item, index }: { item: ChatMessage; index: number }) {
    const own = item.author_id === data.userId;
    const person = data.members.find(m => m.user_id === item.author_id);
    const name = memberName(data, item.author_id);
    const older = rows[index + 1];
    const first = !together(item, older);
    const last = !together(item, rows[index - 1]);
    const date = new Date(item.created_at);
    const newDay = !older || date.toDateString() !== new Date(older.created_at).toDateString();
    const time = date.toLocaleTimeString(undefined, { hour:'numeric', minute:'2-digit' });
    return <View>
      {newDay && <Text style={[styles.small, styles.date, { color:c.muted, backgroundColor:c.surface }]}>
        {date.toDateString() === new Date().toDateString() ? 'Today' : date.toLocaleDateString(undefined, { month:'short', day:'numeric', year:'numeric' })}
      </Text>}
      <View style={[styles.row, { justifyContent: own ? 'flex-end' : 'flex-start', alignItems:'flex-end', marginTop:first ? 12 : 2 }]}>
        {!own && <View style={{ width:39 }}>{last && <Avatar name={name} photo={(person as { web_avatar?: string } | undefined)?.web_avatar} />}</View>}
        <View style={{ maxWidth:'79%', alignItems:own ? 'flex-end' : 'flex-start' }}>
          {!own && first && <Text style={[styles.small, { marginLeft:10, marginBottom:3, color:c.muted }]}>{name}</Text>}
          <Pressable accessibilityLabel={name + ', ' + time + ', ' + item.body} accessibilityRole="button"
            onPress={() => setSelected(current => current === item.id ? '' : item.id)}
            style={[styles.bubble, { backgroundColor:own ? c.accentSoft : c.sunken },
              own ? { borderTopRightRadius:first ? 20 : 5, borderBottomRightRadius:last ? 20 : 5 }
                : { borderTopLeftRadius:first ? 20 : 5, borderBottomLeftRadius:last ? 20 : 5 }]}>
            <Text style={[styles.body, { color:c.ink }]}>{item.body}</Text>
          </Pressable>
          {(last || selected === item.id) && <Text style={[styles.small, { color:c.muted, marginTop:3, marginHorizontal:7 }]}>{time}</Text>}
        </View>
      </View>
    </View>;
  }
  return <SafeAreaView style={{ flex:1, backgroundColor:c.surface }}>
    <KeyboardAvoidingView behavior="padding" style={{ flex:1 }}>
      <View style={[styles.row, styles.header, { borderColor:c.line }]}>
        <Action name="arrow-back" label="Back" color={c.accent} onPress={back} />
        <Pressable accessibilityRole="button" accessibilityLabel={'Group members of ' + group} onPress={() => toggle('members')}
          style={[styles.row, { flex:1, gap:10 }]}>
          <Avatar name={group} photo={avatar} size={40} />
          <View style={{ flex:1 }}>
            <View style={styles.row}>
              <Text numberOfLines={1} style={[styles.title, { color:c.ink, flexShrink:1 }]}>{group}</Text>
              <Ionicons name={panel === 'members' ? 'chevron-up' : 'chevron-down'} size={14} color={c.accent} />
            </View>
            <Text numberOfLines={1} style={[styles.small, { color:c.muted }]}>{local ? 'Only on this device' : count}</Text>
          </View>
        </Pressable>
        <Action name={searching ? 'close' : 'search'} label={searching ? 'Close search' : 'Search messages'} color={c.accent} onPress={() => toggle('search')} />
      </View>
      {searching && <TextInput autoFocus placeholder="Search recent messages" accessibilityLabel="Search recent messages"
        placeholderTextColor={c.muted} style={[styles.input, { margin:8, color:c.ink, backgroundColor:insetFill(c) }]} value={query} onChangeText={setQuery} />}
      {panel === 'members' && <ScrollView style={styles.panel}>{people}</ScrollView>}
      <View style={{ flex:1, overflow:'hidden', backgroundColor:c.canvas }}>
        <Canvas />
        <Grid color={insetFill(c)} />
        {offline && <Pressable accessibilityRole="button" onPress={refresh} style={[styles.center, { padding:10, backgroundColor:c.surface }]}>
          <Text style={[styles.label, { color:c.danger }]}>Couldn’t load chat. Tap to retry.</Text>
        </Pressable>}
        {rows.length ? <FlatList ref={list} inverted data={rows} renderItem={bubble} keyExtractor={m => m.id}
          contentContainerStyle={{ padding:12 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          ListFooterComponent={messages?.length === CHAT_HISTORY ? <Text style={[styles.small, { textAlign:'center', color:c.muted }]}>Last {CHAT_HISTORY} messages</Text> : undefined} />
          : !messages ? !offline && <ActivityIndicator style={{ flex:1 }} color={c.accent} />
          : <View style={[styles.center, { flex:1, paddingHorizontal:24, gap:9 }]}>
              <Avatar name={group} photo={avatar} size={66} />
              <Text style={[styles.title, { color:c.ink }]}>{filter ? 'No matches' : group}</Text>
              <Text style={[styles.label, { color:c.muted, textAlign:'center' }]}>{filter ? 'Try a different name or word.' :
                local ? 'Messages stay on this device.' : 'Group chat · Visible to all workspace members'}</Text>
            </View>}
      </View>
      {failed && <Text accessibilityRole="alert" style={[styles.small, { color:c.danger, padding:8 }]}>Message not sent. Check your connection and try again.</Text>}
      {!canEdit ? <Text style={[styles.label, { color:c.muted, padding:16, textAlign:'center' }]}>You have read-only access to this chat.</Text> :
        <View style={[styles.row, styles.composer, { borderColor:c.line }]}>
          <Action name="at" label="Mention a member" onPress={() => toggle('mention')} color={c.accent} disabled={sending} />
          <View style={[styles.row, { flex:1, backgroundColor:insetFill(c), borderRadius:23 }]}>
            <TextInput ref={input} accessibilityLabel="Message" placeholder="Message" placeholderTextColor={c.muted}
              multiline maxLength={CHAT_LENGTH} value={draft} onChangeText={setDraft} editable={!sending}
              onFocus={() => setPanel(null)} style={[styles.input, { flex:1, color:c.ink }]} />
            <Action name={panel === 'emoji' ? 'close' : 'happy'} label="Emoji" color={c.accent} disabled={sending} onPress={() => toggle('emoji')} />
          </View>
          {sending ? <ActivityIndicator style={styles.action} color={c.accent} /> :
            <Action name={draft.trim() ? 'send' : 'thumbs-up'} label={draft.trim() ? 'Send message' : 'Send thumbs up'}
              color={c.accent} disabled={!messages || (!!draft && !draft.trim())} onPress={submit} />}
        </View>}
      {panel === 'mention' && canEdit && <ScrollView style={styles.panel} keyboardShouldPersistTaps="handled">{people}</ScrollView>}
      {panel === 'emoji' && canEdit && <View style={[styles.row, { flexWrap:'wrap', justifyContent:'center', paddingBottom:8 }]}>
        {emoji.map(symbol => <Pressable key={symbol} accessibilityRole="button" disabled={sending} style={[styles.center, styles.action]}
          onPress={() => setDraft(text => text.length + symbol.length <= CHAT_LENGTH ? text + symbol : text)}>
          <Text style={{ fontSize:24 }}>{symbol}</Text>
        </Pressable>)}
      </View>}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  row: { flexDirection:'row', alignItems:'center' },
  center: { alignItems:'center', justifyContent:'center' },
  action: { width:44, height:44 },
  header: { minHeight:64, paddingRight:6, borderBottomWidth:StyleSheet.hairlineWidth },
  title: { fontFamily:font.bold, fontSize:18, marginRight:4 },
  label: { fontFamily:font.medium, fontSize:14 },
  small: { fontFamily:font.medium, fontSize:12 },
  body: { fontFamily:font.regular, fontSize:16, lineHeight:22 },
  date: { alignSelf:'center', marginTop:10, paddingHorizontal:12, paddingVertical:4, borderRadius:14, overflow:'hidden' },
  bubble: { borderRadius:20, paddingHorizontal:14, paddingVertical:9 },
  panel: { maxHeight:190, paddingHorizontal:16, flexGrow:0 },
  composer: { borderTopWidth:StyleSheet.hairlineWidth, paddingHorizontal:3, paddingVertical:7 },
  input: { minHeight:44, maxHeight:118, borderRadius:22, paddingHorizontal:14, paddingVertical:9, fontFamily:font.regular, fontSize:16 },
});

