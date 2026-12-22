import { LocalLinter } from "harper.js";
import { binary } from "harper.js/binary";
import { grammarIssues, type GrammarIssue } from "../lib/grammar";

export type GrammarRequest = { revision: number; paragraphs: { start: number; text: string }[] };
export type GrammarResult = { revision: number; issues: GrammarIssue[] };

// Load the engine locally once per editor. Keep checking text off the UI thread
// and independent from the spelling worker while the language model loads.
const linter = new LocalLinter({ binary });
let ready: Promise<boolean> | undefined;
let cache = new Map<string, GrammarIssue[]>();
let latest = -1;

self.onmessage = async ({ data: { paragraphs, revision } }: MessageEvent<GrammarRequest>) => {
  latest = revision;
  if (!paragraphs.some(p => p.text.trim())) {
    cache.clear();
    self.postMessage({ revision, issues: [] } satisfies GrammarResult);
    return;
  }
  ready ??= linter.setLintConfig({ SpellCheck: false }).then(() => true, () => false);
  if (!await ready || revision !== latest) return;
  const next = new Map<string, GrammarIssue[]>();
  const issues: GrammarIssue[] = [];
  for (const { start, text } of paragraphs) {
    if (revision !== latest) return;
    const matches = cache.get(text) ?? next.get(text) ?? await grammarIssues(linter, text);
    next.set(text, matches);
    for (const match of matches) {
      issues.push({ ...match, from: start + match.from, to: start + match.to });
    }
  }
  cache = next;
  self.postMessage({ revision, issues } satisfies GrammarResult);
};
