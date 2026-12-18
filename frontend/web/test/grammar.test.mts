import assert from "node:assert/strict";
import test from "node:test";
import { LocalLinter } from "harper.js";
import { binaryInlined as binary } from "harper.js/binaryInlined";
import { grammarIssues } from "../src/lib/grammar";

const linter = new LocalLinter({ binary });
await linter.setLintConfig({ SpellCheck: false });

test("grammar suggestions keep the editor's UTF-16 positions after emoji", async () => {
  const text = "Done ✅ 🚀. They is working on a example. The the project needs work.";
  const issues = await grammarIssues(linter, text);
  for (const [word, replacement] of [["is", "are"], ["a", "an"], ["The the", "The"]]) {
    const issue = issues.find(item => item.word === word);
    assert.ok(issue, word);
    assert.equal(text.slice(issue.from, issue.to), word);
    assert.ok(issue.choices.includes(replacement));
  }
});

test("common pronoun errors have a single actionable correction", async () => {
  for (const [sentence, correction] of [["This are ready.", "is"], ["These is ready.", "are"], ["I is ready.", "am"]]) {
    const issues = await grammarIssues(linter, sentence);
    assert.equal(issues.length, 1);
    assert.ok(issues[0].choices.includes(correction));
  }
});

test("correct sentences and masked editor content stay untouched", async () => {
  assert.deepEqual(await grammarIssues(linter, "The project is ready. These are the steps."), []);
  const text = "See \uFFFC for details. We was ready.";
  const issues = await grammarIssues(linter, text);
  assert.ok(issues.some(issue => issue.word === "was" && issue.choices.includes("were")));
  assert.ok(issues.every(issue => !issue.word.includes("\uFFFC")));
});
