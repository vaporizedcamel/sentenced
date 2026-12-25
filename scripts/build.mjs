import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { compileVocabulary, corpusContext, corpusScripts, parseCorpus, readProject, root } from "./corpus.mjs";

const configPath = resolve(process.argv[2] || join(root, "sentenced.config.json"));
const configDir = dirname(configPath);
const config = await readJson(configPath);
const scripts = await corpusScripts();
const corpus = corpusContext(scripts);
const starter = await readDeck(config.starterDeck);
const bundled = config.bundledDeck ? await readDeck(config.bundledDeck) : null;
if (bundled?.meta.id === starter.meta.id) throw new Error("The two deck IDs must differ.");
const compiledBundle = bundled && compileVocabulary(corpus, {
  ...bundled.corpus, srcLang: bundled.meta.srcLang, tgtLang: bundled.meta.tgtLang
});

const knownResources = new Map([
  ["etymology", "etymologia-offline.js"],
  ["wordnet", "wordnet-fr.js"],
  ["framenet", "framenet-fr.js"],
]);
const requested = config.frenchResources || {};
const resources = new Map();
for (const [key, file] of Object.entries(requested)) {
  if (!knownResources.has(key)) throw new Error(`Unknown French resource: ${key}`);
  resources.set(knownResources.get(key), resolve(configDir, file));
}
// Check every opt-in file before writing a new build.
for (const file of resources.values()) await readFile(file);

const template = await readProject("src/app.html");
const app = await readProject("src/app.js");
const notice = (await readProject("NOTICE")).trim();
const licenseComment = `<!-- ${notice}\nLicense: https://polyformproject.org/licenses/noncommercial/1.0.0 -->`;
if (template.split("<!--BUILD:SCRIPTS-->").length !== 2) throw new Error("Missing script insertion point.");
const webOutput = join(root, "dist/web");
const androidOutput = join(root, "dist/android/assets/www");
const bundledFile = "bundled-deck.json";
const inline = code => `<script>\n${code}\n</script>`;
const scriptJson = value => JSON.stringify(value).replaceAll("<", "\\u003c");

for (const [out, android] of [[webOutput, false], [androidOutput, true]]) {
  await mkdir(out, { recursive: true });
  for (const file of ["LICENSE", "NOTICE"]) await copyFile(join(root, file), join(out, file));
  // Avoid packaging resources left over from a previous build with local dictionaries.
  for (const file of [...knownResources.values(), bundledFile]) {
    await rm(join(out, file), { force: true });
  }
  for (const [name, file] of resources) await copyFile(file, join(out, name));
  const bundledMeta = android && bundled ? { ...bundled.meta, file: bundledFile } : null;
  if (bundledMeta) await writeFile(join(out, bundledFile), JSON.stringify(compiledBundle));
  const data = { starterDeck: { ...starter.meta, rows: starter.rows }, bundledDeck: bundledMeta };
  const js = [
    inline(`const BUILD_CONFIG = ${scriptJson(data)};`),
    ...scripts.map(({ code }) => inline(code)),
    ...Array.from(resources.keys(), name => `<script src="${name}"></script>`),
    inline(app)
  ].join("\n");
  const embedded = template.replace("<!--BUILD:SCRIPTS-->", () => js);
  await writeFile(join(out, "index.html"), `<!doctype html>\n${licenseComment}\n<html lang="en">\n<head>\n<meta charset="utf-8">\n${embedded.replace("</style>", "</style>\n</head>\n<body>")}\n</body>\n</html>\n`);
}
console.log("Built dist/web/index.html and dist/android/assets/www/index.html");

function readJson(path) {
  return readFile(path, "utf8").then(text => JSON.parse(text.replace(/^\uFEFF/, "")));
}

async function readDeck(manifest) {
  if (typeof manifest !== "string" || !manifest) throw new Error("Set starterDeck to a deck manifest.");
  const path = resolve(configDir, manifest);
  const { id, name, nameEn, srcLang, tgtLang, attribution, sentences } = await readJson(path);
  if (typeof id !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error(`Invalid deck ID in ${manifest}.`);
  if (![name, srcLang, tgtLang, sentences].every(v => typeof v === "string" && v.trim())) {
    throw new Error(`Missing name, srcLang, tgtLang or sentences in ${manifest}.`);
  }
  for (const lang of [srcLang, tgtLang]) Intl.getCanonicalLocales(lang);
  const input = resolve(dirname(path), sentences);
  let deck, rows;
  if (input.endsWith(".json")) {
    // Historical sample rows and prebuilt Tatoeba decks keep their existing sentence keys.
    const data = await readJson(input);
    if (Array.isArray(data)) {
      rows = data;
    } else {
      if (![data.keys, data.src, data.tgt].every(Array.isArray) ||
          data.keys.length !== data.src.length || data.keys.length !== data.tgt.length) {
        throw new Error(`Mismatched or missing keys/src/tgt arrays in ${input}.`);
      }
      rows = data.keys.map((key, index) => [key, data.src[index], data.tgt[index]]);
    }
    if (!rows.length || !rows.every(row => Array.isArray(row) && row.length === 3 &&
        row.every(value => typeof value === "string" && value.trim()))) {
      throw new Error(`Malformed or empty sentence rows in ${input}.`);
    }
    if (new Set(rows.map(row => row[0])).size !== rows.length) throw new Error(`Duplicate sentence keys in ${input}.`);
    deck = { keys: rows.map(row => row[0]), src: rows.map(row => row[1]), tgt: rows.map(row => row[2]) };
  } else {
    deck = parseCorpus(corpus, await readFile(input, "utf8"));
    rows = deck.keys.map((key, index) => [key, deck.src[index], deck.tgt[index]]);
  }
  return { meta: { id, name, nameEn, srcLang, tgtLang, attribution }, rows, corpus: deck };
}
