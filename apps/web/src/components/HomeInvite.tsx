"use client";
import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import type { InviteDetails } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { inviteLink, inviteMail, inviteUsesLocalAddress } from "@/lib/invitations";
import { useAuth } from "./auth";
import { Icon } from "./icons";
import { CopyButton, Field, Modal } from "./ui";

type Access = "member" | "viewer";
const GMAIL = /^[^@\s]+@gmail\.com$/i;

export function HomeInvite() {
  const { store, data } = useWorkspace();
  const [open, setOpen] = useState(false);
  const role = data.members.find((member) => member.user_id === data.userId)?.role;
  if (store.mode === "cloud" && role !== "owner" && role !== "admin") return null;
  return (
    <>
      <button type="button" className="btn-quiet" onClick={() => setOpen(true)}><Icon name="mail" className="size-4" />Invite</button>
      {open && <InviteDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function InviteDialog({ onClose }: { onClose: () => void }) {
  const { data, store, fail } = useWorkspace();
  const { available } = useAuth();
  const id = useId();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [position, setPosition] = useState("");
  const [access, setAccess] = useState<Access>("member");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [invitation, setInvitation] = useState<{ email: string; token: string; workspace: string; details: InviteDetails } | null>(null);
  const create = store.invite;

  async function prepare(event: FormEvent) {
    event.preventDefault();
    if (busy || !create || !name.trim()) return;
    const address = email.trim().toLowerCase();
    if (!GMAIL.test(address)) {
      setError("Enter the Gmail address they’ll use to join.");
      return;
    }
    setBusy(true);
    setError("");
    const details = { display_name: name.trim(), position: position.trim() || null };
    try {
      const { token } = await create.call(store, address, access, details);
      setInvitation({ email: address, token, workspace: data.workspace.name, details });
    } catch (error) { setError(error instanceof Error ? error.message : "The invitation could not be created."); }
    finally { setBusy(false); }
  }

  if (!create) {
    return <Modal title="Invite to your workspace" onClose={onClose}>
      {() => <div className="space-y-4">
        <p className="text-sm text-muted">Log in to an online workspace to invite people by email.</p>
        {available ? <Link href="/login" className="btn-primary">Log in with Gmail</Link>
          : <p className="text-sm text-muted">Online sign-in needs to be set up on this device.</p>}
      </div>}
    </Modal>;
  }

  return (
    <Modal title="Invite to your workspace" onClose={onClose} footer={(close) => (
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-quiet" onClick={close}>{invitation ? "Done" : "Cancel"}</button>
        {invitation
          ? <a className="btn-primary" href={inviteMail(invitation.email, invitation.workspace, invitation.token, invitation.details)}>
              <Icon name="mail" className="size-4" />Open email draft
            </a>
          : <button type="submit" form={id} className="btn-primary" disabled={busy || !name.trim() || !email.trim()}>{busy ? "Creating…" : "Create invitation"}</button>}
      </div>
    )}>
      {() => invitation ? (
        <div className="space-y-3">
          <p role="status" className="text-sm text-muted">Invitation ready for <strong className="break-all text-ink">{invitation.email}</strong>. Open the draft to send it from your email app.</p>
          {inviteUsesLocalAddress() && <p className="text-sm text-muted">Open Cohivra at its shared web address before sending. A localhost link only works on this device.</p>}
          <CopyButton label="Copy invite link" text={() => inviteLink(invitation.token)} onError={fail} />
        </div>
      ) : (
        <form id={id} onSubmit={(event) => void prepare(event)} aria-busy={busy} className="space-y-4">
          <Field label="Gmail address"><input autoFocus className="field" type="email" spellCheck={false} autoComplete="off" required maxLength={320} placeholder="name@gmail.com" value={email} onChange={(event) => setEmail(event.target.value)} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name"><input className="field" required maxLength={100} autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} /></Field>
            <Field label="Position (optional)"><input className="field" maxLength={100} autoComplete="off" placeholder="e.g. QA engineer" value={position} onChange={(event) => setPosition(event.target.value)} /></Field>
          </div>
          <Field label="Workspace access"><select className="field" value={access} onChange={(event) => setAccess(event.target.value as Access)}>
            <option value="member">Can edit</option>
            <option value="viewer">Can view</option>
          </select></Field>
          {error && <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        </form>
      )}
    </Modal>
  );
}
