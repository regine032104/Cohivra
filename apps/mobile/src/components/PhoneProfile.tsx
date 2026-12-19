import { initials, syncLabel } from '@cohivra/shared';
import { useWorkspace } from '@cohivra/shared/react';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { useState } from 'react';
import { Image, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { Button, Card, Fact, Input, T, useColors } from './ui';
import ThumbnailDom from './ThumbnailDom';

export function PhoneProfile() {
  const { data, sync, store, fail, refresh } = useWorkspace();
  const me = data.members.find(m=>m.user_id===data.userId);
  const c = useColors();
  const saved = (me as {web_avatar?:string} | undefined)?.web_avatar;
  const [source,setSource] = useState('');
  const [photo,setPhoto] = useState<string|null|undefined>();
  const [busy,setBusy] = useState(false);
  const [name,setName] = useState(me?.full_name ?? '');
  const [position,setPosition] = useState(me?.position ?? '');
  const uri = photo === undefined ? saved : photo;
  const dirty = photo !== undefined || name.trim() !== me?.full_name || position.trim() !== (me?.position ?? '');
  const online = store.mode==='cloud' && !!supabase;

  async function choose() {
    try {
      const result = await launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:[1,1],base64:true,quality:0.8});
      if (result.canceled) return;
      const file = result.assets[0];
      if (!file.base64 || file.base64.length > 14_000_000) throw new Error('Choose an image under 10 MB.');
      setSource('data:image/jpeg;base64,'+file.base64);
    } catch (error) { fail(error); }
  }

  async function save() {
    if (!online || !supabase || !name.trim() || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc('save_web_profile',{
        target_workspace:data.workspace.id,target_user:data.userId,new_name:name.trim(),new_position:position.trim(),
        change_photo:photo!==undefined,new_photo:photo??null,
      });
      if (error) throw new Error(error.message);
      await refresh();
      setPhoto(undefined);
    } catch (error) { fail(error); } finally { setBusy(false); }
  }

  return <Card>
    <View style={{flexDirection:'row',gap:14,alignItems:'center'}}>
      {uri?.startsWith('data:image/jpeg;base64,') ? <Image source={{uri}} style={{width:70,height:70,borderRadius:35}} />
        : <View style={{width:70,height:70,borderRadius:35,backgroundColor:c.accentSoft,justifyContent:'center',alignItems:'center'}}><T tone="accent" size="title">{initials(me?.full_name || 'You')}</T></View>}
      <View style={{flex:1,alignItems:'flex-start',gap:6}}>
        <T size="lead" bold>{me?.full_name || 'My profile'}</T>
        <T size="caption" tone="muted">{online ? me?.email : 'Saved on this device only'}</T>
        {online && <T size="caption" tone="muted">{syncLabel[sync]}</T>}
        {online && <Button label={source?'Preparing photo…':uri?'Change photo':'Upload photo'} kind="quiet" disabled={busy||!!source} onPress={()=>void choose()} />}
      </View>
    </View>
    {!!source && <View style={{height:1,overflow:'hidden'}}>
      <ThumbnailDom dom={{style:{height:1,width:1}}} source={source} done={async url=>{
        setSource('');
        if (url) setPhoto(url);
        else fail(new Error('Could not prepare this photo. Choose a different picture.'));
      }} />
    </View>}
    {online && <>
      {uri && <Button label="Remove photo" kind="quiet" disabled={busy||!!source} onPress={()=>setPhoto(null)} />}
      <Input label="Display name" maxLength={100} editable={!busy} value={name} onChangeText={setName} />
      <Input label="Position" maxLength={100} editable={!busy} placeholder="Job title" value={position} onChangeText={setPosition} />
      <T tone="muted" size="caption">Changes are visible to members of {data.workspace.name}.</T>
      <View style={{alignSelf:'flex-end'}}><Button label={busy?'Saving…':'Save changes'} disabled={busy||!!source||!dirty||!name.trim()} onPress={()=>void save()} /></View>
    </>}
    <Fact label="Workspace" value={data.workspace.name} />
    <Fact label="Role" value={me?.role ?? 'Member'} />
  </Card>;
}
