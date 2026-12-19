import { safeLink, type PostFile } from '@cohivra/shared';
import { useAnnouncements, useWorkspace } from '@cohivra/shared/react';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { Linking, useColorScheme } from 'react-native';
import AnnouncementDom from './AnnouncementDom';
import { openDocument } from '../lib/documents';
import { useTheme } from '../lib/theme';
import { addFile, sendFile } from '../lib/files';

export function HubFeed({ post, compose }: { post?: string; compose: number }) {
  const board = useAnnouncements();
  const { store } = useWorkspace();
  const { accent } = useTheme();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  async function pickFiles() {
    const result = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
    const files: PostFile[] = [];
    if (result.canceled) return files;
    for (const file of result.assets) {
      if ((file.size ?? new File(file.uri).size) > 10485760) throw new Error('Each attachment must be 10 MB or smaller.');
      const mime = file.mimeType || 'application/octet-stream';
      const { path } = await addFile(store, 'announcement-files', file.name, file.uri, mime);
      files.push({ name: file.name, mime, path });
    }
    return files;
  }
  return <AnnouncementDom {...board} initialId={post} compose={compose} scheme={scheme} accent={accent} dom={{style:{flex:1,width:'100%'},containerStyle:{flex:1,width:'100%'}}}
    openMinutes={async (_, id) => { openDocument(id); }}
    pickFiles={pickFiles}
    openFile={async file => {
      if (store.mode==='local' && !/^local\/[\w.-]+$/.test(file.path)) throw new Error('Invalid attachment.');
      await sendFile(store, 'announcement-files', file.path, file.name, file.mime);
    }}
    openLink={async url => { if (safeLink(url)) await Linking.openURL(url); }}
    calendar={async contents => {
      const file = new File(Paths.cache, 'announcement.ics');
      file.create({ overwrite: true });
      file.write(contents);
      await Sharing.shareAsync(file.uri, { mimeType: 'text/calendar', UTI: 'public.calendar-event' });
    }} />;
}
