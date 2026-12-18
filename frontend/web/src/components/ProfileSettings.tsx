import { useRef, useState, type FormEvent } from "react";
import type { Member } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { canManagePhoto, pictureOf, saveProfile, thumbnail } from "@/lib/profiles";
import { useAuth } from "./auth";
import { Icon } from "./icons";
import { Avatar, Field, Modal, SectionTitle } from "./ui";

export function ProfileSettings() {
  const { data } = useWorkspace();
  const { account } = useAuth();
  const me = data.members.find(m => m.user_id === data.userId);
  return <section>
    <SectionTitle>My profile</SectionTitle>
    {me && <ProfileForm member={me} />}
    <dl className="mt-4 border-t border-line">
      <div className="studio-row justify-between"><dt className="text-muted">Workspace</dt><dd>{data.workspace.name}</dd></div>
      <div className="studio-row justify-between"><dt className="text-muted">Role</dt><dd className="capitalize">{me?.role}</dd></div>
    </dl>
    {account && <a className="btn-quiet mt-4" href="https://myaccount.google.com/personal-info" target="_blank" rel="noreferrer">Manage Google profile ↗</a>}
  </section>;
}

export function PictureAction({ member }: { member?: Member }) {
  const { data } = useWorkspace();
  const [open, setOpen] = useState(false);
  const me = data.members.find(m => m.user_id === data.userId);
  if (!canManagePhoto(me, member)) return null;
  const self = member?.user_id === data.userId;
  const label = self ? "Edit profile" : member ? "Photo" : pictureOf(data.workspace) ? "Change team picture" : "Add team picture";
  return <>
    <button type="button" className="btn-quiet" aria-label={member && !self ? "Edit photo for " + member.full_name : label}
      onClick={() => setOpen(true)}>{label}</button>
    {open && <Modal title={self ? "Edit profile" : member ? "Member photo" : "Team picture"} onClose={() => setOpen(false)}>
      {close => <ProfileForm member={member} close={close} />}
    </Modal>}
  </>;
}

function ProfileForm({ member, close }: { member?: Member; close?: () => void }) {
  const { data, refresh } = useWorkspace();
  const { account } = useAuth();
  const personal = member?.user_id === data.userId;
  const original = pictureOf(member ?? data.workspace);
  const google = personal ? account?.picture : undefined;
  const savedName = member ? member.full_name || (personal && account?.name) || "Member" : data.workspace.name;
  const savedPosition = member?.position ?? "";
  const [draft, setDraft] = useState<{name: string; position: string}>();
  const [photo, setPhoto] = useState<string | null>();
  const [busy, setBusy] = useState<"loading" | "saving" | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const name = draft?.name ?? savedName;
  const position = draft?.position ?? savedPosition;
  const custom = photo === undefined ? original : photo;
  const changed = photo !== undefined || name.trim() !== savedName || position.trim() !== savedPosition;
  function reset() {
    setDraft(undefined);
    setPhoto(undefined);
    setError("");
    setNote("");
  }
  async function pick(file: File) {
    setBusy("loading");
    setError("");
    setNote("");
    try { setPhoto(await thumbnail(file)); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to open this photo."); }
    finally { setBusy(null); }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !changed || !name.trim()) return;
    setBusy("saving");
    setError("");
    try {
      await saveProfile(data, {
        userId: member?.user_id ?? null, photo,
        details: personal ? {name: name.trim(), position: position.trim()} : undefined,
      });
      await refresh();
      reset();
      setNote("Changes saved.");
      close?.();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save changes."); }
    finally { setBusy(null); }
  }
  return <form onSubmit={submit} className="profile-form space-y-4 py-3">
    <div className="flex items-center gap-4">
      <div className="profile-preview"><Avatar name={name.trim() || savedName} picture={custom || google} large /></div>
      <div className="min-w-0">
        <h3 className="break-words text-lg font-medium">{savedName}</h3>
        {personal && <p className="break-words text-sm text-muted">{account?.email || member?.email || "Personal mode"}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp" aria-label="Choose picture"
            onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void pick(file); }} />
          <button className="btn-quiet" type="button" disabled={!!busy} onClick={() => input.current?.click()}>
            <Icon name="upload" className="size-4" />{busy === "loading" ? "Preparing…" : custom || google ? "Change photo" : "Upload photo"}
          </button>
          {custom && <button type="button" className="min-h-9 px-2 text-sm underline" disabled={!!busy} onClick={() => {setPhoto(original ? null : undefined); setError(""); setNote("");}}>
            {google ? "Use Google photo" : "Remove photo"}
          </button>}
        </div>
      </div>
    </div>
    {personal && <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Display name"><input className="field" required maxLength={100} autoComplete="name" value={name}
        disabled={!!busy} onChange={e => { setDraft({name: e.target.value, position}); setNote(""); }} /></Field>
      <Field label="Position"><input className="field" maxLength={100} autoComplete="organization-title" placeholder="Job title" value={position}
        disabled={!!busy} onChange={e => { setDraft({name, position: e.target.value}); setNote(""); }} /></Field>
    </div>}
    <p className="text-sm text-muted">{account
      ? "Changes are visible to members of " + data.workspace.name + " only."
      : "Changes are saved on this device."} JPG, PNG or WebP up to 10 MB.</p>
    {error && <p className="text-sm text-danger" role="alert">{error}</p>}
    {note && <p role="status" className="text-sm">{note}</p>}
    <div className="flex flex-wrap items-center justify-end gap-2">
      {(close || changed) && <button className="btn-quiet" type="button" onClick={close ?? reset} disabled={!!busy}>Cancel</button>}
      <button className="btn-primary" type="submit" disabled={!!busy || !changed || !name.trim()}>{busy === "saving" ? "Saving…" : personal ? "Save changes" : "Save photo"}</button>
    </div>
  </form>;
}
