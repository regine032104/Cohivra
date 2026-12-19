import { useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAnnouncements, useWorkspace } from "@cohivra/shared/react";
import { safeLink, type PostFile } from "@cohivra/shared";
import { AnnouncementBoard } from "@cohivra/editor/announcements";
import "@cohivra/editor/editor.css";
import "@cohivra/editor/announcements.css";
import { PageTools, PageTransition } from "@/components/ui";
import { TeamHubHeader } from "@/components/TeamHubHeader";

function download(url: string, name: string) {
  const link = document.createElement("a");
  link.download = name;
  link.href = url;
  link.click();
  if (url.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export default function Announcements() {
  const { store } = useWorkspace();
  const board = useAnnouncements();
  const { state } = useLocation();
  const [query] = useSearchParams();
  const navigate = useNavigate();
  const [compose, setCompose] = useState(state?.compose ? 1 : 0);
  async function pickFiles() {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = "image/png,image/jpeg,image/webp,.pdf,.doc,.docx,.txt,.xlsx,.pptx,.csv";
    const files = await new Promise<File[]>(resolve => {
      input.onchange = () => resolve(Array.from(input.files ?? []));
      input.oncancel = () => resolve([]);
      input.click();
    });
    if (files.some(f => f.size > 10485760)) throw new Error("Each attachment must be 10 MB or smaller.");
    const uploaded: PostFile[] = [];
    for (const file of files) {
      const mime = file.type || "application/octet-stream";
      const path = await store.upload("announcement-files", file.name, file, mime);
      uploaded.push({ name: file.name, mime, path });
    }
    return uploaded;
  }
  return <PageTransition>
    <PageTools><TeamHubHeader tab="announcements" compose={() => setCompose(n => n+1)} /></PageTools>
    <AnnouncementBoard {...board} messageEditor compose={compose} initialId={query.get("post") ?? undefined} pickFiles={pickFiles}
      openMinutes={async id => { navigate("/meetings/" + id + "/minutes"); }}
      openFile={async file => {
        const url = await store.fileUrl("announcement-files", file.path);
        if (!url) throw new Error("Attachment unavailable.");
        if (url.startsWith("blob:")) return download(url, file.name);
        const result = await fetch(url);
        if (!result.ok) throw new Error("Could not download this file.");
        download(URL.createObjectURL(await result.blob()), file.name);
      }}
      openLink={async url => { if (safeLink(url)) window.open(url,"_blank","noopener,noreferrer"); }}
      calendar={async text => download(URL.createObjectURL(new Blob([text],{type:"text/calendar"})), "announcement.ics")} />
  </PageTransition>;
}
