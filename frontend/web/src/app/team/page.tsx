import { MemberAvatar } from "@/components/MemberAvatar";
import { archivedProjects } from "@/lib/projectArchive";
import { Link } from "react-router-dom";
import { useEffect, useState, type FormEvent } from "react";
import { Metrics } from "@/components/Metrics";
import { type Invite, type Role } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { AddPerson } from "@/components/AddPerson";
import { HomeInvite } from "@/components/HomeInvite";
import { Icon } from "@/components/icons";
import { PictureAction } from "@/components/ProfileSettings";
import { pictureOf } from "@/lib/profiles";
import { Avatar, CopyButton, Field, PageHeader, PageTools, PageTransition, Segmented, SectionTitle } from "@/components/ui";
import { inviteLink, inviteMail, inviteUsesLocalAddress } from "@/lib/invitations";
import { cloudAvailable, supabase } from "@/lib/supabase";

export default function Team() {
  return <PageTransition>
    <PageTools><PageHeader title="Team" note="Manage workspace members and invitations."><HomeInvite /></PageHeader></PageTools>
    <People />
  </PageTransition>;
}

function People() {
  const { data, store, fail } = useWorkspace();
  const [form, setForm] = useState({ email: "", role: "member" as Role });
  const [waiting, setWaiting] = useState<Invite[]>([]);
  const [note, setNote] = useState("");
  const myRole = data.members.find((m) => m.user_id === data.userId)?.role;
  const canInvite = store.mode === "cloud" && (myRole === "owner" || myRole === "admin");
  useEffect(() => {
    if (canInvite) void store.invites?.().then(setWaiting, () => setWaiting([]));
  }, [canInvite, store]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const email = form.email.trim();
    try {
      await store.invite!(email, form.role);
      setWaiting((await store.invites?.().catch(() => [])) ?? []);
      setNote(`Invitation made for ${email}. Send them the link below. It only works for that Gmail address.`);
      setForm({ ...form, email: "" });
    } catch (err) { fail(err); }
  }
  async function cancel(email: string) {
    try {
      await store.cancelInvite?.(email);
      setWaiting((list) => list.filter((i) => i.email !== email));
    } catch (err) { fail(err); }
  }
  return (
    <div className="grid gap-5">
      <section className="panel flex flex-wrap items-center gap-3" aria-label="Team picture">
        <div className="profile-preview"><Avatar name={data.workspace.name} picture={pictureOf(data.workspace)} large /></div>
        <div className="min-w-0 flex-1"><h2 className="break-words text-lg font-medium">{data.workspace.name}</h2>
          <p className="text-sm text-muted">Team picture</p>
        </div>
        <PictureAction />
      </section>
      <Metrics items={[
        {label:"Members",value:data.members.length,note:"In this workspace"},
        {label:"Active projects",value:data.projects.length-archivedProjects(data).size,note:"Across the team",href:"/projects"},
        {label:"Unassigned",value:data.tasks.filter(t => !t.assignee_id && t.status !== "done").length,note:"Open tasks"},
        {label:"In review",value:data.tasks.filter(t => t.status === "in_review").length,note:"Awaiting feedback",href:"/projects?status=in_review"},
      ]}/>
      <section className="panel">
      <SectionTitle>Members</SectionTitle>
      <ul className="group-list mb-3">
        {data.members.map((m) => (
          <li key={m.id} className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-2">
            <MemberAvatar userId={m.user_id} large />
            <span className="min-w-28 flex-1"><span className="block break-words text-[0.9375rem] font-semibold">{m.full_name}</span>
              {(m.position || m.email) && <span className="block truncate text-[0.8125rem] text-muted">{[m.position, m.email].filter(Boolean).join(" · ")}</span>}
            </span>
            <span className="tag">{data.tasks.filter(t => t.assignee_id === m.user_id && t.status !== "done").length} open</span>
            {store.mode === "cloud" && <span className="text-[0.8125rem] font-medium capitalize text-muted">{m.role}</span>}
            <PictureAction member={m} />
          </li>
        ))}
      </ul>
      <AddPerson />
      {canInvite && (
        <>
          <details><summary className="cursor-pointer text-sm font-semibold">Invite with a workspace role</summary>
          <form onSubmit={submit} className="space-y-3">
            <Field label="Invite by Gmail address"><input className="field" type="email" spellCheck={false} required autoComplete="off" value={form.email} onChange={(e) => { setForm({ ...form, email: e.target.value }); setNote(""); }} /></Field>
            <Segmented label="Role" value={form.role} onChange={(role) => setForm({ ...form, role })} options={[{ id: "member", label: "Can edit" }, { id: "viewer", label: "Can view" }]} />
            <button className="btn-primary">Invite</button>
            {note && <p role="status" className="text-sm text-signal">{note}</p>}
          </form></details>
          {waiting.length > 0 && (
            <div className="mt-6">
              <h3 className="mb-1 text-[0.9375rem] font-semibold">Waiting to join</h3>
              <ul className="group-list">
                {waiting.map((i) => (
                  <li key={i.email} className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.9375rem]">{i.display_name || i.email}</span>
                      <span className="block truncate text-[0.8125rem] text-muted">{[i.display_name && i.email, i.position, i.role === "viewer" ? "Can view" : "Can edit"].filter(Boolean).join(" · ")}</span>
                    </span>
                    {i.token && <CopyButton label="Copy link" text={() => inviteLink(i.token!)} onError={fail} />}
                    {i.token && <a className="btn-quiet" href={inviteMail(i.email, data.workspace.name, i.token, i)}><Icon name="mail" className="size-4" />Email them</a>}
                    <button type="button" className="btn-quiet" onClick={() => void cancel(i.email)}>Cancel</button>
                  </li>
                ))}
              </ul>
              {typeof window !== "undefined" && inviteUsesLocalAddress() && (
                <p className="mt-2 text-sm text-muted">This address only works on your computer. Put Cohivra on the internet before sending the link to someone else.</p>
              )}
            </div>
          )}
        </>
      )}
      {supabase && <button type="button" className="btn-quiet mt-3" onClick={() => void supabase?.auth.signOut()}><Icon name="signOut" className="size-4" />Sign out</button>}
      {!supabase && cloudAvailable && <p className="mt-3 text-sm text-muted">Want a team? <Link className="font-semibold text-accent underline" to="/login">Log in with Gmail</Link> to create an online workspace and invite people.</p>}
      </section>
    </div>
  );
}
