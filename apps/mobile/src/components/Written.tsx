import { folderDestination, reservedFolderName, formatBytes, formatDate } from '@cohivra/shared';
import * as DocumentPicker from 'expo-document-picker';
import { personalDocuments, documentTemplates } from '../lib/personalDocuments';
import { CreateTrigger } from './CreateMenu';
import { useWorkspace } from '@cohivra/shared/react';
import { Stack } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { openDocument, pickDocument, useDocument } from '../lib/documents';
import { archiveDocument, sendFile } from '../lib/files';
import { OptionSheet } from './Board';
import Converter, { type Job, type JobResult } from './Converter';

import { Button, Card, Input, Empty, Group, IconTile, Row, Screen, SearchField, T } from './ui';

export function Written({ controls, project, remembered, remember }: {
  controls: ReactNode; project: string; remembered: string[]; remember: (id:string)=>Promise<void>;
}) {
  const { data, fail, canEdit, store, insert } = useWorkspace();
  const { create } = useDocument();
  const [query, setQuery] = useState('');
  const [folder,setFolder] = useState<string|null>(null);
  const [name,setName] = useState<string|null>(null);
  const [busy,setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [job, setJob] = useState<Job | null>(null);
  const [note, setNote] = useState('');
  const originalFile = useRef<NonNullable<Awaited<ReturnType<typeof pickDocument>>> | null>(null);
  const {pages,documents,tree} = personalDocuments(data,project,remembered);
  const current = tree.find(f=>f.id===folder);
  const parent = current?.id ?? null;
  const q = query.trim().toLowerCase();
  const folders = tree.filter(f=>f.parent_id===parent && f.name.toLowerCase().includes(q));
  const shown = [
    ...pages.map(p=>({id:'page'+p.id, folder:p.folder_id, title:p.title, modified:p.updated_at, subtitle:formatDate(p.updated_at),
      icon:'document-text-outline' as const, open:()=>openDocument(p.id)})),
    ...documents.map(d=>({id:'file'+d.id, folder:d.folder_id, title:d.name, modified:d.created_at, subtitle:formatBytes(d.size_bytes),
      icon:'attach-outline' as const, open:()=>void sendFile(store,'documents',d.path,d.name,d.mime).catch(fail)})),
  ].filter(item=>(item.folder??null)===parent && item.title.toLowerCase().includes(q))
    .sort((a,b)=>b.modified.localeCompare(a.modified));

  function browse(id:string|null) {
    setFolder(id);
    setQuery('');
    setName(null);
  }

  async function makeFolder() {
    if (!name?.trim() || busy) return;
    setBusy(true);
    try {
      if (reservedFolderName(name)) throw new Error('Choose a different folder name.');
      const parent_id = await folderDestination(store,data,project,parent);
      const created = await insert('document_folders',{name:name.trim(),parent_id});
      if (created) {
        setName(null);
        setQuery('');
        await remember(created.id);
      }
    } catch(error) { fail(error); } finally { setBusy(false); }
  }

  async function start(choice: string) {
    if (choice==='folder') return setName('');
    if (choice==='upload') {
      setBusy(true);
      try {
        const result = await DocumentPicker.getDocumentAsync({ multiple:true, copyToCacheDirectory:true });
        const versions = new Map<string,number>();
        for (const file of result.assets ?? []) {
          const row = await archiveDocument(store,data,file,project,versions.get(file.name));
          const saved = await insert('documents',{ ...row, folder_id:parent });
          if (!saved) break;
          versions.set(file.name,saved.version);
          setQuery('');
        }
      } catch(error) { fail(error); } finally { setBusy(false); }
      return;
    }
    if (choice === 'import') {
      // The menu has to finish closing before iPhone can open the file list.
      await new Promise((r) => setTimeout(r, 400));
      try {
        const file = await pickDocument();
        if (file) {
          originalFile.current = file;
          setNote(`Opening ${file.name}…`);
          setJob({ key: Date.now(), kind: 'import', name: file.name, base64: file.base64 });
        }
      } catch (e) { fail(e); }
      return;
    }
    const template = documentTemplates.find((t) => t.id === choice)!;
    const page = await create({ title: template.id === 'blank' ? 'Untitled document' : template.label, kind: template.kind, project_id: project, folder_id:parent }, template.body());
    if (page) openDocument(page.id);
  }
  async function imported(result: JobResult) {
    setJob(null);
    const file = originalFile.current;
    originalFile.current = null;
    setNote(result.imported?.notes.join(' ') ?? '');
    if (!result.imported) return fail(new Error(result.error ?? 'That file could not be opened.'));
    const page = await create({ title: result.imported.title, kind: 'doc', project_id: project, folder_id:parent }, result.imported.body);
    if (page) {
      if (file) {
        try { await insert('documents', {...await archiveDocument(store, data, file, project),folder_id:parent}); } catch (error) { fail(error); }
      }
      openDocument(page.id);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: current?.name ?? data.projects.find(p=>p.id===project)?.name ?? 'Documents',
        headerRight: canEdit ? () => (job || busy ? <ActivityIndicator /> : <CreateTrigger open={adding} onPress={()=>setAdding(true)} />) : undefined }} />
      <Screen tools={<>
        {current ? <Button label="Parent folder" kind="quiet" onPress={()=>browse(current.parent_id)} /> : controls}
        {(shown.length+folders.length>10 || !!query) && <SearchField label="Search files and folders" value={query} onChangeText={setQuery} />}
      </>}>
        {!!note && <T tone="accent" size="caption">{note}</T>}
        {name!==null && <Card>
          <Input label="Folder name" value={name} autoFocus onChangeText={setName} />
          <Button label="Create folder" disabled={busy || !name.trim()} onPress={()=>void makeFolder()} />
          <Button kind="quiet" label="Cancel" onPress={()=>setName(null)} />
        </Card>}
        <Group>
          {folders.map(f=><Row key={f.id} title={f.name} leading={<IconTile name="folder-outline" />} onPress={()=>browse(f.id)} />)}
          {shown.map(item=><Row key={item.id} title={item.title} leading={<IconTile name={item.icon} />} subtitle={item.subtitle} onPress={item.open} />)}
        </Group>
        {!shown.length && !folders.length && name===null && <Empty icon="folder-outline">{q?'No files or folders match.':'This folder is empty.'}</Empty>}
      </Screen>
      {job && <View style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}><Converter job={job} onDone={imported} dom={{ style: { width: 1, height: 1 } }} /></View>}
      {adding && <OptionSheet title="Create" onClose={() => setAdding(false)} onPick={(x) => void start(x)}
        options={[{id:'folder',label:'New folder'},{id:'upload',label:'Upload files'},...documentTemplates.map((t) => ({ id: t.id, label: t.label })), { id: 'import', label: 'Import Word, text or web file' }]} />}
    </>
  );
}
