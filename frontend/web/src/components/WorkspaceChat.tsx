import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { CHAT_HISTORY as limit, CHAT_LENGTH, formatDateTime, memberName, workspaceChat, type ChatMessage as Message } from "@cohivra/shared";
import { useWorkspace } from "@cohivra/shared/react";
import { supabase } from "@/lib/supabase";
import { Icon } from "./icons";
import { MemberAvatar } from "./MemberAvatar";
import { Modal } from "./ui";

function localHistory(key: string, workspace: string): Message[] {
  const rows = JSON.parse(localStorage.getItem(key) ?? "[]");
  if (!Array.isArray(rows)) throw new Error("Invalid history");
  return rows.filter(m => m?.workspace_id === workspace && typeof m.body === "string" &&
    typeof m.id === "string" && typeof m.author_id === "string" && Number.isFinite(Date.parse(m.created_at))).slice(-limit);
}

function Conversation() {
  const { data, canEdit, store } = useWorkspace();
  const id = data.workspace.id;
  const local = store.mode === "local";
  const chat = useMemo(() => !local && supabase ? workspaceChat(supabase, id) : null, [id, local]);
  const key = "cohivra.chat." + id;
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [error, setError] = useState("");
  const [sendError, setSendError] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const stream = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const refresh = useRef(() => {});
  const last = messages?.at(-1)?.id;

  useEffect(() => {
    if (follow.current && stream.current) stream.current.scrollTop = stream.current.scrollHeight;
  }, [last]);

  useEffect(() => {
    let request = 0;
    let closed = false;
    async function load() {
      if (closed) return;
      const version = ++request;
      try {
        if (local) {
          setMessages(localHistory(key, id));
        } else {
          if (!chat) throw new Error();
          const rows = await chat.history();
          if (version !== request) return;
          setMessages(rows);
        }
        setError("");
      } catch (error) {
        if (version !== request) return;
        if (["PGRST205", "42P01"].includes((error as { code?: string })?.code ?? "")) {
          setError("Chat needs the workspace database update.");
          return;
        }
        setError(local ? "Couldn’t load chat on this device." : "Couldn’t refresh chat. Check your connection.");
      }
    }
    refresh.current = load;
    void load();
    function sync(e: StorageEvent) { if (e.key === key) void load(); }
    if (local) window.addEventListener("storage", sync);
    const unsubscribe = chat?.subscribe(load);
    // Catch up after sleep and when Realtime is unavailable.
    const timer = local ? undefined : window.setInterval(() => { if (!document.hidden) void load(); }, 30000);
    window.addEventListener("focus", load);
    return () => {
      closed = true;
      request++;
      window.clearInterval(timer);
      window.removeEventListener("focus", load);
      window.removeEventListener("storage", sync);
      unsubscribe?.();
    };
  }, [chat, id, key, local]);

  async function send(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !canEdit || sending || !messages) return;
    setSending(true);
    setSendError("");
    try {
      if (local) {
        const message = { id: crypto.randomUUID(), workspace_id: id, author_id: data.userId, created_at: new Date().toISOString(), body };
        localStorage.setItem(key, JSON.stringify([...localHistory(key, id), message].slice(-limit)));
      } else {
        if (!chat) throw new Error();
        await chat.send(body);
      }
      follow.current = true;
      setDraft("");
      refresh.current();
    } catch {
      setSendError(local ? "Couldn’t save this message on your device." : "Message not sent. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  return <div className="chat-conversation grid min-w-0 gap-3">
    <p className="text-sm text-muted">{data.workspace.name} · {local ? "Only on this device" : "Visible to all workspace members"}</p>
    {error && <div role="alert" className="text-sm">{error} <button type="button" className="text-accent" onClick={() => refresh.current()}>Retry</button></div>}
    <div ref={stream} role="log" aria-label="Recent messages" className="chat-stream"
      onScroll={e => { const el = e.currentTarget; follow.current = el.scrollHeight - el.clientHeight - el.scrollTop < 48; }}>
      {!messages && !error && <p>Loading messages…</p>}
      {messages?.length === 0 && <p>No messages yet.</p>}
      {messages?.length === limit && <small className="text-muted">Showing the last {limit} messages</small>}
      {messages?.map(m => <article key={m.id} data-own={m.author_id === data.userId || undefined}>
        <MemberAvatar userId={m.author_id} />
        <div className="min-w-0 max-w-[80%]">
          <small className="text-muted">{memberName(data, m.author_id)} · {formatDateTime(m.created_at)}</small>
          <p>{m.body}</p>
        </div>
      </article>)}
    </div>
    {sendError && <div role="alert" className="text-sm text-danger">{sendError}</div>}
    {canEdit ? <form onSubmit={send} className="flex items-end gap-2 border-t border-line pt-3">
      <textarea aria-label="Message" className="field min-w-0 flex-1 resize-none" placeholder="Write a message…" rows={2}
        maxLength={CHAT_LENGTH} value={draft} readOnly={sending} onChange={e => setDraft(e.target.value)}
        onKeyDown={e => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }} />
      <button type="submit" aria-label="Send message" className="btn-primary" disabled={!messages || !draft.trim() || sending}>
        <Icon name="send" />
      </button>
    </form> : <small className="text-muted">You have read-only access to this chat.</small>}
  </div>;
}

export function WorkspaceChat({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open || compact) return;
    const root = panel.current;
    (root?.querySelector("textarea") ?? root)?.focus({ preventScroll: true });
  }, [open, compact]);

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return <div className="relative shrink-0">
    <button ref={trigger} type="button" aria-label="Group chat" title="Group chat" aria-haspopup="dialog" aria-expanded={open}
      className={compact ? "btn-quiet w-full" : "pressable grid size-10 place-items-center rounded-xl border border-line"}
      onClick={() => setOpen(!open)}>
      <Icon name="chat" />{compact && "Group chat"}
    </button>
    {open && createPortal(compact
      ? <Modal title="Group chat" onClose={close}>{() => <Conversation />}</Modal>
      : <section ref={panel} className="chat-dock" role="dialog" aria-label="Group chat" tabIndex={-1}
          onKeyDown={event => { if (event.key === "Escape") close(); }}>
          <header className="flex items-center gap-2 border-b border-line px-4 py-2">
            <Icon name="chat" className="size-5 text-accent" />
            <h2 className="mr-auto font-bold">Group chat</h2>
            <button type="button" aria-label="Close group chat" onClick={close}
              className="pressable grid size-8 place-items-center rounded-full text-muted hover:bg-sunken hover:text-ink">
              <Icon name="close" className="size-5" />
            </button>
          </header>
          <Conversation />
        </section>, document.body)}
  </div>;
}
