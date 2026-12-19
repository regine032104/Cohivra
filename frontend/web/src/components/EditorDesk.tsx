
import { Link } from "react-router-dom";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Editor, TiptapEditorHTMLElement } from "@tiptap/core";
import { Icon } from "./icons";
import { usePhone } from "@/lib/usePhone";
import { EditorProofreading } from "./EditorProofreading";
import "./editor-desk.css";

export interface FileContext {
  label: string;
  openHref: string;
  closeHref?: string;
  close?(): void;
  create?(): void;
  info?(): void;
  pictureLayout?: { beside: boolean; toggle(): void };
}

export interface ExportTools {
  print(): void;
  download(): void;
  busy?: boolean;
  notice?: string;
  blocked?: string;
  pdfOnly?: boolean;
}

interface EditorTools extends FileContext, ExportTools {
  versions?(): void;
  recoverDraft?(): void;
}

type Tab = "Home" | "Insert" | "Layout" | "View";
type DeskProps = {
  title: string;
  status: ReactNode;
  editable: boolean;
  save(): void;
  tools: EditorTools;
  pageHeader?: ReactNode;
  children: ReactNode;
};

// Keep picture actions in reach when the top or corners of a tall screenshot
// are outside the visible part of the page.
function PictureTools({ editor }: { editor: Editor }) {
  const subscribe = useCallback((sync: () => void) => {
    editor.on("transaction", sync);
    return () => { editor.off("transaction", sync); };
  }, [editor]);
  const picture = useSyncExternalStore(subscribe, () => {
    const { selection } = editor.state;
    return "node" in selection && selection.$from.nodeAfter?.type.name === "image"
      ? selection.$from.nodeAfter : null;
  }, () => null);
  if (!picture) return null;

  function edit() {
    editor.view.dom.dispatchEvent(new CustomEvent("cohivra-markup", { detail: editor.state.selection.from }));
  }
  function update(attrs: Record<string, number>) {
    editor.chain().focus(undefined, { scrollIntoView: false }).updateAttributes("image", attrs).run();
  }
  const { width, align, x } = picture.attrs;
  function resize(next: number) {
    // A moved picture may have less room than the full line. Keep the
    // horizontal correction and the width change in the same undo step.
    const figure = editor.view.dom.querySelector(".ce-figure[data-selected]");
    const line = figure?.getBoundingClientRect();
    const sheet = figure?.closest(".ce-page")?.getBoundingClientRect();
    if (!line?.width || !sheet) return;
    const inset = (100 - next) * (align === "right" ? 1 : align === "center" ? 0.5 : 0);
    const min = (sheet.left - line.left) * 100 / line.width - inset;
    const max = (sheet.right - line.left) * 100 / line.width - inset - next;
    update({ width: next, x: Math.max(Math.ceil(min), Math.min(x, Math.floor(max))) });
  }
  const sizes = [...new Set([25, 50, 75, 100, width])].sort((a, b) => a - b);
  return <div className="desk-picture" role="group" aria-label="Picture tools">
    <button type="button" onMouseDown={e => e.preventDefault()} onClick={edit}>Edit picture</button>
    <label>Width
      <select value={width} onChange={event => resize(Number(event.target.value))}>
        {sizes.map(size => <option key={size} value={size}>{size}%</option>)}
      </select>
    </label>
    <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => update({ x: 0, y: 0 })}>Reset position</button>
  </div>;
}

function StyleGallery({ editor }: { editor: Editor }) {
  const current = () => Number(editor.getAttributes("heading").level || 0);
  const [level, setLevel] = useState(current);
  useEffect(() => {
    const sync = () => setLevel(Number(editor.getAttributes("heading").level || 0));
    editor.on("transaction", sync);
    return () => { editor.off("transaction", sync); };
  }, [editor]);
  return <div className="desk-styles" role="group" aria-label="Styles">
    {(["Normal", "Heading 1", "Heading 2", "Heading 3"] as const).map((label, i) =>
      <button key={label} type="button" aria-pressed={i === level} onMouseDown={e => e.preventDefault()} onClick={() => {
        const chain = editor.chain().focus();
        if (i === 0) chain.setParagraph().run();
        else chain.setHeading({ level: i as 1 | 2 | 3 }).run();
      }}>{label}</button>)}
  </div>;
}

function Paste({ editor }: { editor: Editor }) {
  const [hint, setHint] = useState(false);
  async function paste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text && editor.isEditable && !editor.isDestroyed) {
        editor.commands.focus();
        editor.view.pasteText(text);
        return;
      }
    } catch { /* Browsers can restrict clipboard access. */ }
    setHint(true);
    editor.commands.focus();
  }
  useEffect(() => {
    if (!hint) return;
    const timer = setTimeout(() => setHint(false), 4500);
    return () => clearTimeout(timer);
  }, [hint]);
  return <>
    <button type="button" className="desk-paste" onMouseDown={e => e.preventDefault()} onClick={paste}>
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <path fill="#b17534" d="M8 4H4v16h6M16 4h2v5"/><rect x="8" y="2" width="7" height="4" rx="1"/>
        <path d="M11 10h10v12H11zM14 14h4m-4 3h4"/>
      </svg>Paste text
    </button>
    {hint && <span role="status" className="desk-hint">Press Ctrl+V or ⌘V to paste text or a screenshot.</span>}
  </>;
}

// Keep the scale aligned with the sheet, including browser zoom and editor zoom.
function Ruler({ paper }: { paper: HTMLElement }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function measure() {
      const ruler = ref.current;
      if (!ruler) return;
      const width = paper.getBoundingClientRect().width;
      if (!width || !paper.offsetWidth) return;
      const margin = parseFloat(getComputedStyle(paper).paddingInlineStart) * width / paper.offsetWidth;
      ruler.style.width = width + "px";
      ruler.style.setProperty("--margin", margin + "px");
    }
    const resize = new ResizeObserver(measure);
    resize.observe(paper);
    const zoom = new MutationObserver(measure);
    zoom.observe(paper, { attributeFilter: ["style"] });
    measure();
    return () => { resize.disconnect(); zoom.disconnect(); };
  }, [paper]);
  return <div className="desk-ruler" aria-hidden="true"><div ref={ref}>
    {Array.from({ length: 8 }, (_, i) => <span key={i} style={{ left: (i + 1) / 8.5 * 100 + "%" }}>{i + 1}</span>)}
  </div></div>;
}

// A live heading on the sheet keeps file metadata outside the editable body.
// Meeting templates and some authored files already start with their own title.
function PaperHeading({ editor, title, label }: { editor: Editor; title: string; label: string }) {
  const subscribe = useCallback((sync: () => void) => {
    editor.on("update", sync);
    return () => { editor.off("update", sync); };
  }, [editor]);
  const hasTitle = useSyncExternalStore(subscribe, () => {
    const doc = editor.state.doc;
    const first = doc.firstChild;
    if (first?.type.name !== "heading") return false;
    const heading = first.textContent.trim().toLowerCase();
    const name = title.trim().toLowerCase();
    if (heading === name) return true;
    // Older minutes store the meeting name beneath a separate title field.
    return label === "Meeting minutes" && heading === "minutes of meeting" &&
      doc.maybeChild(1)?.textContent.trim().toLowerCase() === "meeting title" &&
      doc.maybeChild(2)?.textContent.trim().toLowerCase() === name.replace(/^minutes:\s*/, "");
  }, () => false);
  const showLabel = !title.toLowerCase().startsWith(label.toLowerCase() + ":") &&
    !(label === "Meeting minutes" && title.startsWith("Minutes:"));
  if (hasTitle && !showLabel) return null;
  return (
    <header className="desk-page-header desk-document-heading">
      {!hasTitle && <h1>{title}</h1>}
      {showLabel && <p>{label}</p>}
    </header>
  );
}

export function EditorDesk({ title, status, editable, save, tools, pageHeader, children }: DeskProps) {
  const host = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<Tab>("Home");
  const phone = usePhone();
  const [collapsed, collapse] = useState(phone && tools.label === "Meeting minutes");
  const [full, expand] = useState(false);
  const [ruler, showRuler] = useState(true);
  const [grid, showGrid] = useState(false);
  const [margin, setMargin] = useState("normal");
  const [parts, setParts] = useState<{ toolbar: HTMLElement | null; editor: Editor; paper: HTMLElement; scroll: HTMLElement }>();

  // The shared editor loads asynchronously. Extend its own toolbar on the web
  // so its selection, undo history, file picker and image tools stay intact.
  useEffect(() => {
    const root = host.current!;
    const connect = () => {
      const editor = root.querySelector<TiptapEditorHTMLElement>(".ce-content")?.editor;
      const toolbar = root.querySelector<HTMLElement>(".ce-toolbar");
      const paper = root.querySelector<HTMLElement>(".ce-page");
      const scroll = root.querySelector<HTMLElement>(".ce-scroll");
      if (!editor || !paper || !scroll || (editable && !toolbar)) return;
      observer.disconnect();
      setParts({ editor, toolbar, paper, scroll });
    };
    const observer = new MutationObserver(connect);
    observer.observe(root, { childList: true, subtree: true });
    connect();
    return () => observer.disconnect();
  }, [editable]);

  function action(run?: () => void) {
    file.current?.close();
    run?.();
  }
  const tabs: Tab[] = editable ? ["Home", "Insert", "Layout", "View"] : ["View"];
  const selected = editable ? tab : "View";
  return (
    <div ref={host} className="editor-desk" data-tab={selected} data-full={full || undefined}
      data-compact={collapsed || undefined} data-grid={grid || undefined} data-margin={margin}
      onPointerDownCapture={event => {
        const target = event.target;
        if (!editable || event.button !== 0 || !(target instanceof HTMLImageElement) || !target.matches(".ce-picture > img")) return;
        const editor = parts?.editor;
        if (!editor?.isEditable || !editor.view.dom.contains(target)) return;
        // Hit-test the actual picture. A floating or moved image can be over
        // a different paragraph than the one at its original document position.
        const pos = editor.view.posAtDOM(target, 0, -1);
        if (pos < 0 || editor.state.doc.nodeAt(pos)?.type.name !== "image") return;
        // Suppress the browser's text selection without stopping pointer events
        // from reaching the editor's own move and resize handlers.
        event.preventDefault();
        editor.commands.setNodeSelection(pos);
        editor.view.focus();
      }}
      onKeyDown={event => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s" && editable) {
          event.preventDefault();
          save();
        }
        if (event.key !== "Escape" || file.current?.open || host.current?.querySelector(".ce-modal") || parts?.editor.isActive("image")) return;
        if (collapsed) collapse(false);
        else expand(false);
      }}>
      <div className="desk-tabs" role="group" aria-label="Ribbon">
        <button type="button" aria-haspopup="dialog" onClick={() => file.current?.showModal()}>File</button>
        {tabs.map(name => <button key={name} type="button" aria-pressed={!collapsed && selected === name}
          onClick={() => { setTab(name); collapse(false); }}>{name}</button>)}
        {editable && parts && <PictureTools editor={parts.editor} />}
        {full ? <span className="desk-title">{title}</span> : <span className="desk-space" />}
        <span className="desk-status" role="status">{tools.notice || status}</span>
        <button type="button" title={full ? "Leave full screen" : "Full screen"} aria-label={full ? "Leave full screen" : "Full screen"}
          onClick={() => expand(!full)}><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none" aria-hidden="true">
          <path d={full ? "M9 4v5H4m11-5v5h5M4 15h5v5m6 0v-5h5" : "M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"}/></svg></button>
        <button type="button" aria-label={collapsed ? "Show ribbon" : "Collapse ribbon"} title={collapsed ? "Show ribbon" : "Collapse ribbon"}
          onClick={() => collapse(!collapsed)}><Icon name={collapsed ? "down" : "up"} className="size-4" /></button>
      </div>
      {!collapsed && selected === "View" && <div className="desk-view">
        <label><input type="checkbox" checked={ruler} onChange={e => showRuler(e.target.checked)} /> Ruler</label>
        <label><input type="checkbox" checked={grid} onChange={e => showGrid(e.target.checked)} /> Gridlines</label>
      </div>}
      {children}
      {editable && parts && <EditorProofreading editor={parts.editor} />}
      {/* Live fields sit on the sheet, outside editable content and undo history. */}
      {parts && createPortal(pageHeader
        ? <header className="desk-page-header">{pageHeader}</header>
        : <PaperHeading editor={parts.editor} title={title} label={tools.label} />, parts.paper)}
      {parts && ruler && createPortal(<Ruler paper={parts.paper} />, parts.scroll)}
      {parts?.toolbar && !collapsed && createPortal(<>
        {selected === "Home" && <>
          <Paste editor={parts.editor} />
          <StyleGallery editor={parts.editor} />
          {["Clipboard", "Undo", "Font", "Paragraph", "Styles", "Editing"].map(label =>
            <span key={label} className="desk-caption" data-label={label} aria-hidden="true">{label}</span>)}
        </>}
        {selected === "Layout" && <label className="desk-margin">Screen margins
          <select className="ce-select" value={margin} onChange={e => setMargin(e.target.value)}>
            <option value="normal">Normal</option><option value="narrow">Narrow</option><option value="wide">Wide</option>
          </select>
        </label>}
      </>, parts.toolbar)}
      <dialog className="desk-file" aria-label="File" ref={file}>
        <nav aria-label="File actions">
          <button type="button" aria-label="Back to editor" onClick={() => file.current?.close()}><Icon name="back" /></button>
          <button type="button" onClick={() => file.current?.close()}><Icon name="home"/>Home</button>
          {editable && tools.create && <button type="button" onClick={() => action(tools.create)}><Icon name="plus"/>New</button>}
          <Link to={tools.openHref}><Icon name="folder"/>Open</Link>
          <hr />
          {tools.info && <button type="button" onClick={() => action(tools.info)}><Icon name="alert"/>Info</button>}
          {editable && <button type="button" onClick={() => action(save)}><Icon name="tasks"/>Save</button>}
          {tools.recoverDraft && <button type="button" onClick={() => action(tools.recoverDraft)}><Icon name="history"/>Recover draft</button>}
          {tools.pictureLayout && <button type="button" aria-pressed={tools.pictureLayout.beside} onClick={() => action(tools.pictureLayout?.toggle)}><Icon name="grid"/>Side by side</button>}
          {tools.versions && <button type="button" onClick={() => action(tools.versions)}><Icon name="history"/>Versions</button>}
          <button type="button" disabled={!!tools.blocked} title={tools.blocked} onClick={() => action(tools.print)}><Icon name="print"/>Print</button>
          <button type="button" disabled={tools.busy || !!tools.blocked} title={tools.blocked} onClick={() => action(tools.download)}><Icon name="download"/>{tools.pdfOnly ? "Export PDF" : "Export"}</button>
          {tools.close
            ? <button type="button" onClick={() => { expand(false); action(tools.close); }}><Icon name="close"/>Close</button>
            : <Link to={tools.closeHref ?? tools.openHref}><Icon name="close"/>Close</Link>}
        </nav>
        <div>
          <p>{tools.label}</p>
          <strong>{title}</strong>
          <p>{status}</p>
          {tools.blocked && <p>{tools.blocked}</p>}
          {tools.pdfOnly && <p>PDF exports include ticket details, the requested fix, screenshots and comments.</p>}
        </div>
      </dialog>
    </div>
  );
}
