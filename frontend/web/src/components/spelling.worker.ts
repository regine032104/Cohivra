import nspell from "nspell";
import aff from "@dictionary/index.aff?raw";
import dic from "@dictionary/index.dic?raw";

export type SpellRequest =
  | { type: "check"; revision: number; words: string[] }
  | { type: "suggest"; word: string };
export type SpellResult =
  | { type: "checked"; revision: number; mistakes: string[] }
  | { type: "suggestions"; word: string; choices: string[] }
  | { type: "unavailable" };

const send = (message: SpellResult) => self.postMessage(message);
// Bundle dictionary data in the worker so checks stay local on static hosts.
const dictionary = Promise.resolve().then(() => {
  const checker = nspell({ aff, dic });
  checker.add("Cohivra");
  return checker;
}).catch(() => null);

// Suggesting alternatives can be expensive. Only do it for the requested
// word, off the main thread, so typing and image dragging stay responsive.
self.onmessage = async ({ data }: MessageEvent<SpellRequest>) => {
  const checker = await dictionary;
  if (!checker) return send({ type: "unavailable" });
  if (data.type === "check") {
    const mistakes = data.words.filter(word => !checker.correct(word));
    send({ type: "checked", revision: data.revision, mistakes });
  } else {
    const { word } = data;
    const choices = word.length <= 20 ? checker.suggest(word).slice(0, 5) : [];
    send({ type: "suggestions", word, choices });
  }
};
