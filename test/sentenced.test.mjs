import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createContext, runInContext } from "node:vm";
import { root } from "../scripts/corpus.mjs";

const paths = ["dist/web/index.html", "dist/android/assets/www/index.html"];
const build = (...args) => execFileSync(process.execPath, ["scripts/build.mjs", ...args], { cwd: root });
const getPage = path => readFileSync(join(root, path), "utf8");
test.before(() => build());

function openPage(page, settings = null) {
  const elements = new Map();
  const node = () => ({
    classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {}, focus() {}, querySelectorAll() { return []; }, insertAdjacentHTML() {},
    style: {}, isConnected: true
  });
  const global = {
    navigator: { language: "en" },
    localStorage: { getItem(key) { return key === "sentenced.settings" ? settings : null; }, setItem() {} },
    document: {
      documentElement: {},
      querySelector(selector) {
        if (!elements.has(selector)) elements.set(selector, node());
        return elements.get(selector);
      }
    },
    setTimeout() {}, clearTimeout() {}
  };
  global.window = global;
  const context = createContext(global);
  const blocks = [...page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)];
  assert.ok(blocks.length > 3, "The page must contain the registry, pack scripts and app.");
  for (const [index, [, script]] of blocks.entries()) {
    // Load the shipped code in a minimal DOM, then drive the session explicitly.
    const code = index === blocks.length - 1 ? script.split("/* ---------------- keyboard")[0] : script;
    runInContext(code, context);
  }
  return { run: code => runInContext(code, context), context, elements };
}

test("the default deck supports complete gap sessions on either side", async () => {
  for (const path of paths) {
    const { run } = openPage(getPage(path), JSON.stringify({ ui: "en", mode: "frame" }));
    await run("loadDeck(STARTER.id)");
    assert.equal(run("deck.id"), "demo-es-en");
    assert.equal(run("deck.keys.length"), 30);
    for (const side of ["src", "tgt"]) {
      const result = run(`(() => {
        S.gapSide = "${side}";
        S.sessionSize = 3;
        setSide();
        prog = cleanProgress(deck.id, null);
        renderHome();
        const modeMarkup = view().innerHTML;
        startSession();
        const items = sess.items.slice();
        for (const item of items) {
          if (new Set(item.opts).size !== 4) throw new Error("Four distinct choices are required");
          answer(item.opts.indexOf(item.gap.text));
          next();
        }
        return JSON.stringify({
          lang: sideLang(), size: items.length, complete: sess === null, correct: stats().todayOk,
          summary: curView, shown: modeMarkup.includes('data-mode="frame"') || modeMarkup.includes('data-mode="icm"')
        });
      })()`);
      assert.deepEqual(JSON.parse(result), {
        lang: side === "src" ? "es-ES" : "en-US",
        size: 3, complete: true, correct: 3, summary: "summary", shown: false
      });
    }
  }
});

test("French elisions are scoped to French, with correct offsets and per-side vocabulary", async () => {
  const { run } = openPage(getPage(paths[0]));
  const result = run(`JSON.stringify({
    fr: tokenize("J’aime l’école.", "fr-FR"),
    en: tokenize("D'you speak?", "en-US"),
    generic: tokenize("l’amor", "ca"),
    es: buildVocab(["Escucho música.", "La música suena."], "es-ES").words[0]
  })`);
  assert.deepEqual(JSON.parse(result), {
    fr: [{ text: "aime", start: 2, end: 6 }, { text: "école", start: 9, end: 14 }],
    en: [{ text: "D'you", start: 0, end: 5 }, { text: "speak", start: 6, end: 11 }],
    generic: [{ text: "l’amor", start: 0, end: 6 }],
    es: "música"
  });
  await run(`(async () => {
    await DB.put("info", { id: "legacy", name: "Legacy", srcLang: "fr-FR", tgtLang: "en-US" });
    await DB.put("decks", { id: "legacy", keys: ["42"], src: ["J’aime l’école."], tgt: ["D'you speak?"] });
    await DB.put("progress", { deckId: "legacy", cards: { "42": [1, 20022, 0, 20019, 1, 0] }, log: {} });
    await loadDeck("legacy");
  })()`);
  assert.equal(run("deck.vocabKey"), "1:fr@1:en@0");
  assert.equal(run("deck.vocab.src.words.includes('école')"), true);
  assert.equal(run('deck.vocab.tgt.words.includes("d\'you")'), true);
  assert.equal(run("prog.cards[42][4]"), 1);
  assert.equal(run('supportsMode("forms")'), true);
  assert.equal(run('supportsMode("frame")'), false);
  run("window.FN_FR = {}; window.WN_FR = {};");
  assert.equal(run('supportsMode("frame") && supportsMode("icm")'), true);
  run('S.gapSide = "tgt"; setSide()');
  assert.equal(run('supportsMode("frame") || supportsMode("icm")'), false);
});

test("a fork can change the default deck and opt into local French data without editing the app", () => {
  const tmp = mkdtempSync(join(tmpdir(), "sentenced-test-"));
  try {
    writeFileSync(join(tmp, "cards.json"), JSON.stringify([["42", "J’aime l’école.", "I like school."]]));
    writeFileSync(join(tmp, "sample.json"), JSON.stringify({ id: "sample", name: "French", srcLang: "fr-FR", tgtLang: "en-US", sentences: "cards.json" }));
    writeFileSync(join(tmp, "bundle.json"), JSON.stringify({ id: "fra-eng", name: "Full French", srcLang: "fr-FR", tgtLang: "en-US", sentences: "cards.json" }));
    writeFileSync(join(tmp, "dictionary.js"), "window.WN_FR = {};");
    writeFileSync(join(tmp, "custom.json"), JSON.stringify({
      starterDeck: "sample.json", bundledDeck: "bundle.json", frenchResources: { wordnet: "dictionary.js" }
    }));
    build(join(tmp, "custom.json"));
    const bundled = JSON.parse(getPage("dist/android/assets/www/bundled-deck.json"));
    assert.deepEqual(bundled.keys, ["42"]);
    assert.ok(bundled.vocab.src.words.includes("école"));
    assert.match(getPage(paths[0]), /"starterDeck":\{"id":"sample"/);
    assert.match(getPage(paths[0]), /<script src="wordnet-fr.js">/);
    assert.match(getPage(paths[0]), /"bundledDeck":null/);
    assert.match(getPage(paths[1]), /"bundledDeck":\{"id":"fra-eng"/);
  } finally {
    build();
    for (const name of ["cards.json", "sample.json", "bundle.json", "dictionary.js", "custom.json"]) {
      rmSync(join(tmp, name), { force: true });
    }
    rmdirSync(tmp);
  }
  assert.equal(existsSync(join(root, "dist/android/assets/www/bundled-deck.json")), false);
  assert.equal(existsSync(join(root, "dist/web/wordnet-fr.js")), false);
});
