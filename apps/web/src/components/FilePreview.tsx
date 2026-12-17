"use client";
import { useEffect, useState } from "react";
import { formatBytes, formatDateTime, type DocumentFile } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { downloadStored } from "@/lib/download";
import { Icon } from "./icons";
import { Modal } from "./ui";

export function FilePreview({ file, onClose }: { file: DocumentFile; onClose: () => void }) {
  const { store, fail } = useWorkspace();
  const [url, setUrl] = useState<string | null>(null);
  const media = file.mime.split("/")[0];
  const canPreview = ["image", "audio", "video"].includes(media);
  useEffect(() => {
    if (!canPreview) return;
    let current = true;
    void store.fileUrl("documents", file.path).then((next) => { if (current) setUrl(next); }, fail);
    return () => { current = false; };
  }, [canPreview, fail, file.path, store]);
  return <Modal title={file.name} onClose={onClose}>
    {() => <div className="space-y-4">
      {url && (media === "image" ? <div role="img" aria-label={file.name} className="h-64 w-full rounded-xl bg-sunken bg-contain bg-center bg-no-repeat" style={{ backgroundImage: `url("${url}")` }} />
        : media === "audio" ? <audio aria-label={file.name} controls src={url} className="w-full" /> : <video aria-label={file.name} controls src={url} className="max-h-80 w-full rounded-lg" />)}
      <p className="text-sm text-muted">{formatBytes(file.size_bytes)} · {formatDateTime(file.created_at)}</p>
      <button type="button" className="btn-primary" onClick={() => void downloadStored(store, "documents", file.path, file.name).catch(fail)}><Icon name="download" className="size-4" />Download</button>
    </div>}
  </Modal>;
}
