import { loadBody, safeFileName, sharePage, type CohivraStore, type PageBody, type ShareChoice, type Snapshot } from '@cohivra/shared';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Builds the view-only page and opens the share sheet, ready to send to someone. */
export async function shareWork(data: Snapshot, store: CohivraStore, choice: ShareChoice, name = data.workspace.name) {
  const bodies: Record<string, PageBody> = {};
  for (const p of data.pages) bodies[p.id] = await loadBody(store, p.id);
  const page = new File(Paths.cache, `${safeFileName(name)}-view-only.html`);
  page.create({ overwrite: true });
  for (const part of sharePage(data, choice, new Date(), bodies)) await page.write(part, { append: true });
  await Sharing.shareAsync(page.uri, { mimeType: 'text/html' });
}
