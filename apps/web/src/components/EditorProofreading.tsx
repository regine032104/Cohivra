"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { SpellRequest, SpellResult } from "./spelling.worker";
import type { GrammarRequest, GrammarResult } from "./grammar.worker";
import type { GrammarIssue } from "../lib/grammar";

type Word = { word: string; from: number; to: number };
type Correction = Word & { x: number; y: number; choices?: string[]; message?: string };
const learnedKey = "cohivra.spelling.en";
const proofreading = new PluginKey<DecorationSet>("webProofreading");

function learnedWords() {
  try {
    const words = JSON.parse(localStorage.getItem(learnedKey) ?? "[]");
    if (Array.isArray(words)) return new Set<string>(words);
  } catch { /* Browser storage is optional. */ }
  return new Set<string>();
}

// Read each paragraph as a whole, including paragraphs in lists and tables.
// A formatting boundary in a word must not split it into two spelling errors.
function collectText(doc: Node, learned: Set<string>) {
  const words: Word[] = [];
  const paragraphs: GrammarRequest["paragraphs"] = [];
  const { link, code } = doc.type.schema.marks;
  doc.descendants((block, pos) => {
    if (!block.isTextblock) return;
    if (block.type.spec.code) return false;
    const text = block.textBetween(0, block.content.size, "", "\uFFFC");
    if (text.trim()) {
      const mask = (value: string) => "\uFFFC".repeat(value.length);
      let prose = text.replace(/(?:https?:\/\/|www\.)\S+|\S+@\S+/gi, mask);
      block.forEach((child, offset) => {
        if (child.marks.some(mark => mark.type === link || mark.type === code)) {
          prose = prose.slice(0, offset) + "\uFFFC".repeat(child.nodeSize) + prose.slice(offset + child.nodeSize);
        }
      });
      paragraphs.push({ start: pos + 1, text: prose });
    }
    const tokens = /(?:https?:\/\/|www\.)\S+|\S+@\S+|[\p{L}\p{N}_]+(?:['’][\p{L}]+)*/giu;
    for (const match of text.matchAll(tokens)) {
      const word = match[0];
      if (!/^[a-z]+(?:['’][a-z]+)*$/i.test(word) || word.length < 2 || word.length > 40 ||
          /^[A-Z]+$/.test(word) || learned.has(word.toLowerCase())) continue;
      const from = pos + 1 + match.index;
      const to = from + word.length;
      if ((link && doc.rangeHasMark(from, to, link)) || (code && doc.rangeHasMark(from, to, code))) continue;
      words.push({ word, from, to });
    }
    return false;
  });
  return { words, paragraphs };
}

export function EditorProofreading({ editor }: { editor: Editor }) {
  const [menu, setMenu] = useState<Correction | null>(null);
  const popup = useRef<HTMLDivElement>(null);
  const learn = useRef<(word: string) => void>(null);
  const ignore = useRef<(issue: Word) => void>(null);

  useEffect(() => {
    if (editor.isDestroyed || !editor.isEditable || !window.Worker || !HTMLElement.prototype.showPopover) return;
    const worker = new Worker(new URL("./spelling.worker.ts", import.meta.url), { type: "module" });
    const grammar = new Worker(new URL("./grammar.worker.ts", import.meta.url), { type: "module" });
    const send = (request: SpellRequest) => worker.postMessage(request);
    const dom = editor.view.dom;
    const native = dom.spellcheck;
    const learned = learnedWords();
    let revision = 0;
    let timer: number | undefined;
    let words: Word[] = [];
    let mistakes = new Set<string>();
    let issues: GrammarIssue[] = [];
    let ignored = new Map<number, string>();

    // Decorations are view-only. They never enter the document, undo history or PDF.
    editor.registerPlugin(new Plugin({
      key: proofreading,
      state: {
        init: () => DecorationSet.empty,
        apply(tr, previous) {
          return tr.getMeta(proofreading) ?? previous.map(tr.mapping, tr.doc);
        },
      },
      props: { decorations: state => proofreading.getState(state) },
    }));

    function decorate() {
      const marks = words.filter(item => mistakes.has(item.word)).map(({ from, to, word }) =>
        Decoration.inline(from, to, { class: "desk-misspelling" }, { word }));
      const { state, view } = editor;
      const red = DecorationSet.create(state.doc, marks);
      const blue = issues.filter(({ word, from, to }) =>
        ignored.get(from) !== word && !red.find(from, to).some(mark => mark.from < to && mark.to > from)
      ).map(issue => Decoration.inline(issue.from, issue.to, { class: "desk-grammar" }, issue));
      view.dispatch(state.tr.setMeta(proofreading, red.add(state.doc, blue)).setMeta("addToHistory", false));
    }
    function check() {
      if (editor.isDestroyed) return;
      if (editor.view.composing) { timer = window.setTimeout(check, 300); return; }
      const collected = collectText(editor.state.doc, learned);
      words = collected.words;
      issues = [];
      grammar.postMessage({ revision, paragraphs: collected.paragraphs } satisfies GrammarRequest);
      send({ type: "check", revision, words: [...new Set(words.map(item => item.word))] });
    }
    function changed() {
      setMenu(null);
      revision++;
      window.clearTimeout(timer);
      timer = window.setTimeout(check, 350);
    }
    function onTransaction({ transaction }: { transaction: Transaction }) {
      if (!transaction.docChanged) return;
      // Keep a dismissal on its original occurrence when earlier text moves.
      if (ignored.size) {
        const moved = new Map<number, string>();
        for (const [start, word] of ignored) {
          const { pos, deleted } = transaction.mapping.mapResult(start);
          const end = transaction.mapping.map(start + word.length, -1);
          if (!deleted && end > pos && transaction.doc.textBetween(pos, end) === word) moved.set(pos, word);
        }
        ignored = moved;
      }
      changed();
    }
    learn.current = word => {
      learned.add(word.toLowerCase());
      try { localStorage.setItem(learnedKey, JSON.stringify([...learned])); } catch { /* Session only. */ }
      changed();
    };
    ignore.current = issue => {
      ignored.set(issue.from, issue.word);
      setMenu(null);
      const { state, view } = editor;
      const marks = proofreading.getState(state);
      if (marks) {
        const match = marks.find(issue.from, issue.to).filter(mark => mark.from === issue.from && mark.to === issue.to);
        view.dispatch(state.tr.setMeta(proofreading, marks.remove(match)).setMeta("addToHistory", false));
      }
    };
    function fallback() {
      if (editor.isDestroyed) return;
      dom.spellcheck = native;
      mistakes.clear();
      worker.terminate();
    }
    worker.onerror = fallback;
    worker.onmessage = ({ data }: MessageEvent<SpellResult>) => {
      if (editor.isDestroyed) return;
      if (data.type === "unavailable") return fallback();
      if (data.type === "suggestions") {
        setMenu(current => current?.word === data.word && !current.message ? { ...current, choices: data.choices } : current);
      } else if (revision === data.revision && !editor.view.composing) {
        dom.spellcheck = false;
        mistakes = new Set(data.mistakes);
        decorate();
      }
    };
    grammar.onmessage = ({ data }: MessageEvent<GrammarResult>) => {
      if (editor.isDestroyed || data.revision !== revision || editor.view.composing) return;
      issues = data.issues;
      decorate();
    };

    function open(event: MouseEvent | KeyboardEvent) {
      const keyboard = event instanceof KeyboardEvent;
      if (keyboard && event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
      const { state, view } = editor;
      if (!editor.isEditable) return;
      const pos = keyboard ? state.selection.from : view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
      if (pos == null) return;
      const mark = proofreading.getState(state)?.find(pos, pos)[0];
      if (!mark || state.doc.textBetween(mark.from, mark.to) !== mark.spec.word) return;
      // Keep the browser's copy/paste menu for selections spanning multiple words.
      if (!state.selection.empty && (state.selection.from < mark.from || state.selection.to > mark.to)) return;
      event.preventDefault();
      const rect = view.coordsAtPos(mark.from);
      const { word, message, choices } = mark.spec;
      setMenu({ word, message, choices, from: mark.from, to: mark.to, x: keyboard ? rect.left : event.clientX, y: rect.bottom + 4 });
      if (!message) send({ type: "suggest", word });
    }
    dom.addEventListener("contextmenu", open);
    dom.addEventListener("keydown", open, true);
    editor.on("transaction", onTransaction);
    check();
    return () => {
      window.clearTimeout(timer);
      worker.terminate();
      grammar.terminate();
      editor.off("transaction", onTransaction);
      dom.removeEventListener("contextmenu", open);
      dom.removeEventListener("keydown", open, true);
      dom.spellcheck = native;
      if (!editor.isDestroyed) editor.unregisterPlugin(proofreading);
    };
  }, [editor]);

  useLayoutEffect(() => {
    const box = popup.current;
    if (!box || !menu) return;
    if (!box.matches(":popover-open")) {
      box.showPopover();
      box.focus({ preventScroll: true });
    }
    box.style.left = Math.max(8, Math.min(menu.x, innerWidth - box.offsetWidth - 8)) + "px";
    box.style.top = Math.max(8, Math.min(menu.y, innerHeight - box.offsetHeight - 8)) + "px";
  }, [menu]);

  if (!menu) return null;
  function replace({ from, to, word }: Word, choice: string) {
    const { state, view } = editor;
    if (editor.isEditable && to <= state.doc.content.size && state.doc.textBetween(from, to) === word) {
      view.dispatch(state.tr.insertText(choice, from, to).scrollIntoView());
    }
    setMenu(null);
    view.focus();
  }
  return <div ref={popup} popover="auto" role="group" aria-label={menu.message ? "Grammar suggestions" : "Spelling suggestions"} tabIndex={-1}
    className="desk-corrections" onToggle={e => { if (e.newState === "closed") setMenu(null); }}>
    <span>{menu.message ? menu.message.replaceAll("`", "") : menu.word}</span>
    {!menu.choices ? <span role="status">Checking…</span> : !menu.choices.length ? <span>No suggestions</span> :
      menu.choices.map(choice => <button type="button" key={choice} onClick={() => replace(menu, choice)}>
        {choice.trim() || (choice ? "Use a single space" : "Remove")}
      </button>)}
    {menu.message
      ? <button type="button" onClick={() => { ignore.current?.(menu); editor.view.focus(); }}>Ignore once</button>
      : <button type="button" onClick={() => { learn.current?.(menu.word); editor.view.focus(); }}>Learn spelling</button>}
  </div>;
}
