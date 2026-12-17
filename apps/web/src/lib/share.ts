import { loadBody, sharePage, type CohivraStore, type PageBody, type ShareChoice, type Snapshot } from "@cohivra/shared";
import { downloadBlob } from "./download";

/** Builds the view-only page and saves it, ready to send to someone. */
export async function downloadSharePage(data: Snapshot, store: CohivraStore, choice: ShareChoice, name = data.workspace.name) {
  const bodies: Record<string, PageBody> = {};
  for (const page of data.pages) bodies[page.id] = await loadBody(store, page.id);
  const slug = name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "cohivra";
  downloadBlob(`${slug}-view-only.html`, new Blob(sharePage(data, choice, new Date(), bodies), { type: "text/html;charset=utf-8" }));
}
