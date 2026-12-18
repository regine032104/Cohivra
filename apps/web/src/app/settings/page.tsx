"use client";
import { SampleData } from "@/components/SampleData";
import Link from "next/link";
import { useState, type ChangeEvent } from "react";
import { ACCENTS, themeColors, type AccentName, type ThemeMode } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { Icon } from "@/components/icons";
import { NotificationSettings, WorkspaceZone } from "@/components/NotificationSettings";
import { PageHeader, PageTools, PageTransition, Segmented, SectionTitle } from "@/components/ui";
import { downloadBlob } from "@/lib/download";
import { makeBackup, restoreBackup } from "@/lib/local";
import { downloadSharePage } from "@/lib/share";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/lib/theme";

export default function Settings() {
  return (
    <PageTransition>
      <PageTools><PageHeader title="Settings" note="Set reminders and manage your workspace." /></PageTools>
      <div className="settings-stack workspace-settings">
        <NotificationSettings />
        <div className="settings-stack space-y-4"><Appearance />
        <WorkspaceZone />
        <details className="panel"><summary className="cursor-pointer font-semibold">Sharing</summary><Share /></details>
        {!supabase && <details className="panel"><summary className="cursor-pointer font-semibold">Backup and sample data</summary><Backup /><SampleData /></details>}
        <Link href="/team" className="btn-quiet">Manage team →</Link>
        </div>
      </div>
    </PageTransition>
  );
}

function Appearance() {
  const [theme, setTheme] = useTheme();
  const modes: { id: ThemeMode; label: string }[] = [{ id: "system", label: "Match device" }, { id: "light", label: "Light" }, { id: "dark", label: "Dark" }];
  return (
    <section>
      <SectionTitle>Appearance</SectionTitle>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[0.9375rem] font-medium">Mode</span>
          <Segmented label="Mode" value={theme.mode} onChange={(mode) => setTheme({ mode })} options={modes} />
        </div>
        <fieldset>
          <legend className="mb-2 text-[0.9375rem] font-medium">Color</legend>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={theme.accent === "mono"} onClick={() => setTheme({ accent: "mono" })}
              className="pressable flex min-h-11 items-center gap-2 rounded-full bg-sunken py-1.5 pl-2 pr-4 text-[0.9375rem] font-medium aria-pressed:bg-accent-soft aria-pressed:ring-2 aria-pressed:ring-accent">
              <span aria-hidden="true" className="size-6 rounded-full border border-line bg-black" />Monochrome
            </button>
            {(Object.keys(ACCENTS) as AccentName[]).map((name) => (
              <button key={name} type="button" aria-pressed={theme.accent === name} onClick={() => setTheme({ accent: name })}
                className="pressable flex min-h-11 items-center gap-2 rounded-full bg-sunken py-1.5 pl-2 pr-4 text-[0.9375rem] font-medium aria-pressed:bg-accent-soft aria-pressed:ring-2 aria-pressed:ring-accent">
                {/* Each swatch previews the color as it looks in light and in dark. */}
                <span aria-hidden="true" className="size-6 rounded-full" style={{ background: `linear-gradient(135deg, ${themeColors("light", name).accent} 50%, ${themeColors("dark", name).accent} 50%)` }} />
                {ACCENTS[name].label}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
    </section>
  );
}

function Share() {
  const { data, store, fail } = useWorkspace();
  // Everything is chosen unless it was unticked, so new work is included.
  const [skipped, setSkipped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const chosen = (list: { id: string }[]) => list.map((x) => x.id).filter((id) => !skipped.includes(id));
  // Documents that belong to a task or meeting travel with it; these stand on their own.
  const written = data.pages.filter((p) => !p.task_id && !p.meeting_id);
  const choice = { projects: chosen(data.projects), meetings: chosen(data.meetings), pages: chosen(written) };
  const items = [...data.projects.map((p) => ({ id: p.id, label: p.name, kind: "Project" })), ...data.meetings.map((m) => ({ id: m.id, label: m.title, kind: "Meeting" })), ...written.map((p) => ({ id: p.id, label: p.title, kind: "Document" }))];
  async function make() {
    setBusy(true);
    await downloadSharePage(data, store, choice).catch(fail);
    setBusy(false);
  }
  const tick = (label: string, checked: boolean, onChange: (v: boolean) => void, note?: string) => (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[0.9375rem]">
      <input type="checkbox" className="check" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {note && <span className="text-[0.8125rem] text-muted">{note}</span>}
    </label>
  );
  return (
    <section id="share">
      <SectionTitle>Share my work</SectionTitle>
      <div className="space-y-3">
        <p className="text-sm text-muted">Makes a view-only page you can send to someone. They open it in any browser without an account, and cannot change your work. It does not update by itself.</p>
        {items.length ? <div className="max-h-64 overflow-y-auto">{items.map((x) => <div key={x.id}>{tick(x.label, !skipped.includes(x.id), (on) => setSkipped(on ? skipped.filter((id) => id !== x.id) : [...skipped, x.id]), x.kind)}</div>)}</div> : <p className="text-sm">Create a project, meeting or document first.</p>}
        <button type="button" className="btn-primary" disabled={busy || (!choice.projects.length && !choice.meetings.length && !choice.pages.length)} onClick={() => void make()}><Icon name="share" className="size-4" />{busy ? "Preparing…" : "Download view-only page"}</button>
      </div>
    </section>
  );
}

function Backup() {
  const { data, fail } = useWorkspace();
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try { downloadBlob(`cohivra-backup-${new Date().toISOString().slice(0, 10)}.json`, await makeBackup(data)); } catch (e) { fail(e); }
    setBusy(false);
  }
  async function restore(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file || !window.confirm("Replace everything here with the contents of this backup?")) return;
    setBusy(true);
    try { await restoreBackup(file); window.location.reload(); } catch (x) { fail(x); setBusy(false); }
  }
  return (
    <section>
      <SectionTitle>Backup</SectionTitle>
      <div className="space-y-3">
        <p className="text-sm text-muted">Your work is saved in this browser on this computer. Clearing browser data removes it, so download a backup now and then.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" disabled={busy} onClick={() => void save()}><Icon name="download" className="size-4" />Download backup</button>
          <label className="btn-quiet focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent has-disabled:opacity-50"><Icon name="upload" className="size-4" />Restore backup<input type="file" accept=".json,application/json" className="sr-only" disabled={busy} onChange={(e) => void restore(e)} /></label>
        </div>
      </div>
    </section>
  );
}

/** Made-up projects, meetings and documents of every kind, for trying the app out. Only in the personal mode. */
