import { readFile, writeFile } from "node:fs/promises";
import { compileVocabulary, corpusContext, corpusScripts, parseCorpus } from "./corpus.mjs";

const [input, output, srcLang, tgtLang] = process.argv.slice(2);
if (![input, output, srcLang, tgtLang].every(Boolean)) {
  console.error("Usage: node scripts/mkdeck.mjs input.tsv output.json source-language target-language");
  process.exit(1);
}
for (const lang of [srcLang, tgtLang]) Intl.getCanonicalLocales(lang);
const context = corpusContext(await corpusScripts());
const { keys, src, tgt } = parseCorpus(context, await readFile(input, "utf8"));
const deck = compileVocabulary(context, { keys, src, tgt, srcLang, tgtLang });
await writeFile(output, JSON.stringify(deck));
console.log(`${keys.length} sentence cards`);
