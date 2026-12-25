import { readdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createContext, runInContext } from "node:vm";

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const readProject = path => readFile(join(root, path), "utf8");

export async function corpusScripts() {
  const packs = (await readdir(join(root, "languages"), { withFileTypes: true }))
    .filter(entry => entry.isFile() && entry.name.endsWith(".js"))
    .map(entry => `languages/${entry.name}`).sort();
  const paths = ["src/core/languages.js", ...packs, "src/core/corpus.js"];
  return Promise.all(paths.map(async path => ({ path, code: await readProject(path) })));
}

export function corpusContext(scripts) {
  const context = createContext();
  for (const { path, code } of scripts) runInContext(code, context, { filename: path });
  return context;
}

export function parseCorpus(context, text) {
  context.input = text;
  const deck = runInContext("parseText(input)", context);
  if (!deck.keys.length) throw new Error("The TSV must contain at least one sentence pair.");
  return deck;
}

export function compileVocabulary(context, deck) {
  context.input = deck;
  return runInContext("withVocabulary(input)", context);
}
