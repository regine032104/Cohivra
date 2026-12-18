import { SuggestionKind, type LocalLinter } from "harper.js";

export type GrammarIssue = {
  from: number;
  to: number;
  word: string;
  message: string;
  choices: string[];
};

export async function grammarIssues(linter: LocalLinter, text: string) {
  const issues: GrammarIssue[] = [];
  const lints = await linter.lint(text, { language: "plaintext" });
  for (const lint of lints) {
    try {
      if (!lint.suggestion_count() || ["Spelling", "Enhancement", "Style"].includes(lint.lint_kind())) continue;
      const span = lint.span();
      // Harper.js already returns UTF-16 offsets, including after emoji.
      const from = span.start, to = span.end;
      span.free();
      const word = text.slice(from, to);
      if (!word || word !== lint.get_problem_text() || word.includes("\uFFFC")) continue;
      const choices = lint.suggestions().map(suggestion => {
        const replacement = suggestion.get_replacement_text();
        const next = suggestion.kind() === SuggestionKind.InsertAfter ? word + replacement : replacement;
        suggestion.free();
        return next;
      }).filter(next => next !== word);
      if (choices.length) issues.push({ from, to, word, choices, message: lint.message() });
    } finally {
      lint.free();
    }
  }

  // A few common sentence openings have no actionable suggestion in Harper.
  for (const match of text.matchAll(/(?:^|[.!?]\s+)(this|that|these|those|I)\s+(is|are|am|was|were)\b/gi)) {
    const [phrase, subject, word] = match;
    const plural = /^(these|those)$/i.test(subject);
    const past = /^(was|were)$/i.test(word);
    if (past && /^I$/i.test(subject)) continue; // "I were" can be subjunctive.
    const verb = past ? (plural ? "were" : "was") : plural ? "are" : /^I$/i.test(subject) ? "am" : "is";
    const to = match.index + phrase.length, from = to - word.length;
    if (verb === word.toLowerCase() || issues.some(issue => issue.from < to && issue.to > from)) continue;
    issues.push({ from, to, word, choices: [verb], message: "Make the verb agree with its subject." });
  }
  return issues;
}
