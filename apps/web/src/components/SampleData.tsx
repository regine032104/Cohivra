import { useState } from "react";
import { addSampleData, removeSampleData, SAMPLE_KEY, type SampleManifest } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { SectionTitle } from "./ui";

export function SampleData({ compact = false }: { compact?: boolean }) {
  const { store, refresh, fail } = useWorkspace();
  // The settings page only draws once the workspace has loaded in the browser, so reading the saved list here is safe.
  const [made, setMade] = useState<SampleManifest | null>(() => {
    try { return typeof localStorage === "undefined" ? null : JSON.parse(localStorage.getItem(SAMPLE_KEY) ?? "null"); } catch { return null; }
  });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  if (store.mode !== "local") return null;
  async function add() {
    setBusy(true);
    setNote("");
    try {
      const list = await addSampleData(store);
      localStorage.setItem(SAMPLE_KEY, JSON.stringify(list));
      setMade(list);
      await refresh();
      setNote("Added. Look in Projects, QA tickets and Meetings.");
    } catch (e) { fail(e); }
    setBusy(false);
  }
  async function remove() {
    if (!made || !window.confirm("Remove the sample projects, meetings, documents and files? Your own work is not touched.")) return;
    setBusy(true);
    try {
      await removeSampleData(store, made);
      localStorage.removeItem(SAMPLE_KEY);
      setMade(null);
      await refresh();
      setNote("The sample data is gone.");
    } catch (e) { fail(e); }
    setBusy(false);
  }
  if (compact) return made ? null : <button className="btn-quiet" disabled={busy} onClick={() => void add()}>{busy ? "Adding…" : "Load sample projects"}</button>;
  return (
    <section>
      <SectionTitle>Sample data</SectionTitle>
      <div className="space-y-3">
        <p className="text-sm text-muted">Fill this workspace with made-up work to look around: two projects, people, tasks and tickets with screenshots, meetings with agendas, notes and minutes, documents and files. Your own work is kept apart and can stay.</p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-primary" disabled={busy || !!made} onClick={() => void add()}>{busy && !made ? "Adding…" : "Add sample data"}</button>
          {made && <button type="button" className="btn-quiet" disabled={busy} onClick={() => void remove()}>Remove sample data</button>}
          {note && <span role="status" className="text-sm text-signal">{note}</span>}
        </div>
      </div>
    </section>
  );
}

