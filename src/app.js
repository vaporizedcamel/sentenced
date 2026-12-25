"use strict";
/* ---------------- build flags: the Android build bundles a starter deck and talks to the native bridge ---------------- */
const BUNDLED = BUILD_CONFIG.bundledDeck;
const bundledRemovalKey = BUNDLED?.id === "fra-eng" ? "sentenced.bundled" : `sentenced.bundled.${BUNDLED?.id}`;
const APP = () => window.AndroidApp || null;
let curView = "home";

const STARTER = BUILD_CONFIG.starterDeck;
const SAMPLE_ROWS = STARTER.rows;

/* ---------------- utilities ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const DAY = 86400000;
const today = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / DAY); };
/* ---------------- interface language: Polish or English ---------------- */
const EN = () => !!(typeof S !== "undefined" && S.ui === "en");
const tr = (pl, en) => EN() ? en : pl;
const LOC = () => EN() ? "en-GB" : "pl-PL";
const fmtDay = n => new Date(n * DAY).toLocaleDateString(LOC(), { day: "numeric", month: "short", timeZone: "UTC" });
const rnd = n => Math.floor(Math.random() * n);
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function plural(n, one, few, many) { const n10 = n % 10, n100 = n % 100; if (n === 1) return one; if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few; return many; }
const pn = (n, one, few, many, enOne, enMany) => EN() ? (n === 1 ? enOne : enMany) : plural(n, one, few, many);
const days = n => `${n} ${pn(n, "dzień", "dni", "dni", "day", "days")}`;
const fold = s => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
let toastT;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2600); }
const ICON_SPEAK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';

const sideLang = () => S.gapSide === "tgt" ? deck.tgtLang : deck.srcLang;
const tokens = sentence => tokenize(sentence, sideLang());
function funcSetFor(lang, vocab) {
  return languagePack(lang).functionWords ?? new Set(vocab.words.slice(0, 30));
}
function indexVocab(v) {
  const rank = new Map(); const byLen = [];
  v.words.forEach((w, r) => {
    rank.set(w, r);
    if (v.proper[r] || v.counts[r] < 2) return;
    (byLen[w.length] ||= []).push(r);
  });
  return { ...v, rank, byLen };
}
function pickGap(sentence, V, avoid) {
  const tk = tokens(sentence), c = [];
  for (const t of tk) {
    const lw = t.text.toLowerCase(), r = V.rank.get(lw);
    if (r === undefined || V.proper[r] || V.counts[r] < 2 || lw.length < 2) continue;
    if (avoid && avoid === lw) continue;
    let w = Math.max(Math.log(V.total / V.counts[r]), 0.05);
    if (V.func && V.func.has(lw)) {
      if (S.funcWords === "never") continue;
      if (S.funcWords === "rare") w *= 0.03;
    } else if (lw.length < 3) w *= 0.3;
    c.push([t, w]);
  }
  while (c.length) {
    let sum = c.reduce((a, x) => a + x[1], 0), x = Math.random() * sum, k = 0;
    for (; k < c.length - 1; k++) { x -= c[k][1]; if (x <= 0) break; }
    const t = c[k][0];
    const d = distractors(t.text, sentence, V);
    if (d.length === 3) return { ...t, options: d };
    c.splice(k, 1);
  }
  return null;
}
function distractors(ans, sentence, V) {
  const lw = ans.toLowerCase(), fa = fold(lw), L = lw.length;
  const r = V.rank.get(lw) ?? V.words.length / 2;
  const inSent = new Set(tokens(sentence).map(t => t.text.toLowerCase()));
  const ok = w => w !== lw && !inSent.has(w) && fold(w) !== fa;
  const collect = (dl, win) => {
    const pool = [];
    for (let len = Math.max(L >= 2 ? 2 : 1, L - dl); len <= L + dl; len++) for (const rr of V.byLen[len] || []) {
      if (Math.abs(rr - r) > win) continue;
      const w = V.words[rr]; if (ok(w)) pool.push(w);
    }
    return pool;
  };
  let pool = collect(1, Math.max(400, r * 1.5));
  if (pool.length < 12) pool = collect(2, Infinity);
  if (pool.length < 3) pool = collect(6, Infinity);
  shuffle(pool);
  const picked = [];
  if (L >= 4) for (const w of pool) { if (picked.length >= 2) break; if (w.slice(-2) === lw.slice(-2)) picked.push(w); }
  for (const w of pool) { if (picked.length >= 3) break; if (!picked.includes(w)) picked.push(w); }
  const capFirst = ans[0] !== ans[0].toLowerCase();
  return picked.map(w => capFirst ? w[0].toUpperCase() + w.slice(1) : w);
}
const wordCount = s => tokens(s).length;

/* ---------------- file parsing ---------------- */
const LANGS = { francusk: "fr-FR", french: "fr-FR", angielsk: "en-US", english: "en-US", niemieck: "de-DE", german: "de-DE", hiszpańsk: "es-ES", spanish: "es-ES", włosk: "it-IT", italian: "it-IT", portugalsk: "pt-PT", portuguese: "pt-PT", rosyjsk: "ru-RU", russian: "ru-RU", polsk: "pl-PL", polish: "pl-PL", ukraińsk: "uk-UA", ukrainian: "uk-UA", niderlandzk: "nl-NL", holendersk: "nl-NL", dutch: "nl-NL", szwedzk: "sv-SE", swedish: "sv-SE", czesk: "cs-CZ", czech: "cs-CZ", tureck: "tr-TR", turkish: "tr-TR", esperanto: "eo", fińsk: "fi-FI", finnish: "fi-FI", węgiersk: "hu-HU", hungarian: "hu-HU", duńsk: "da-DK", danish: "da-DK", norwesk: "nb-NO", norwegian: "nb-NO", greck: "el-GR", greek: "el-GR" };
function guessLangs(name) {
  const n = name.toLowerCase(), found = [];
  const re = new RegExp(Object.keys(LANGS).join("|"), "g");
  for (const m of n.matchAll(re)) found.push(LANGS[m[0]]);
  return [found[0] || "", found[1] || ""];
}
function deckNameFrom(file) {
  return file.replace(/\.(tsv|txt|csv)$/i, "").replace(/^(Pary zdań w|Sentence pairs in)\s*/i, "").replace(/\s*-\s*\d{4}-\d{2}-\d{2}$/, "").trim() || file;
}

/* ---------------- storage (IndexedDB; falls back to memory) ---------------- */
const DB = {
  db: null, ok: false,
  async open() {
    try {
      this.db = await new Promise((res, rej) => {
        const rq = indexedDB.open("sentenced", 1);
        rq.onupgradeneeded = () => { const d = rq.result; d.createObjectStore("info", { keyPath: "id" }); d.createObjectStore("decks", { keyPath: "id" }); d.createObjectStore("progress", { keyPath: "deckId" }); };
        rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
      });
      this.ok = true;
    } catch (e) { this.ok = false; }
  },
  mem: { info: new Map(), decks: new Map(), progress: new Map() },
  async get(store, key) {
    if (!this.ok) return this.mem[store].get(key);
    return new Promise((res, rej) => { const r = this.db.transaction(store).objectStore(store).get(key); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  },
  async all(store) {
    if (!this.ok) return [...this.mem[store].values()];
    return new Promise((res, rej) => { const r = this.db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  },
  async put(store, val) {
    const key = val.id ?? val.deckId;
    if (!this.ok) { this.mem[store].set(key, val); return; }
    return new Promise((res, rej) => { const tx = this.db.transaction(store, "readwrite"); tx.objectStore(store).put(val); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
  },
  async restoreProgress(byDeck) {
    const restored = new Map();
    if (!this.ok) {
      for (const [id, entries] of byDeck) {
        restored.set(id, mergeProgress(id, this.mem.progress.get(id), entries));
      }
      for (const [id, progress] of restored) this.mem.progress.set(id, progress);
      return restored;
    }
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction("progress", "readwrite");
      const store = tx.objectStore("progress");
      tx.oncomplete = () => resolve(restored);
      tx.onabort = () => reject(tx.error);
      for (const [id, entries] of byDeck) {
        const request = store.get(id);
        request.onsuccess = () => {
          const progress = mergeProgress(id, request.result, entries);
          store.put(progress);
          restored.set(id, progress);
        };
      }
    });
  },
  async del(store, key) {
    if (!this.ok) { this.mem[store].delete(key); return; }
    return new Promise((res, rej) => { const tx = this.db.transaction(store, "readwrite"); tx.objectStore(store).delete(key); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
  }
};

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isCount = value => Number.isSafeInteger(value) && value >= 0;
const isDay = value => Number.isInteger(value) && Math.abs(value) <= 100000000;
function isCard(card) {
  // Old backups did not include the sixth field (done).
  return Array.isArray(card) && (card.length === 5 || card.length === 6) &&
    isCount(card[0]) && isDay(card[1]) && isCount(card[2]) && isDay(card[3]) &&
    isCount(card[4]) && (card.length === 5 || [0, 1, 2].includes(card[5]));
}
function isLogEntry(day, counts) {
  const date = Number(day);
  return isDay(date) && String(date) === day && Array.isArray(counts) && counts.length === 2 &&
    isCount(counts[0]) && isCount(counts[1]) && counts[1] <= counts[0];
}
function isBackup(data) {
  return isRecord(data) && data.app === "sentenced" && data.v === 1 && Array.isArray(data.progress) &&
    data.progress.every(p => isRecord(p) && typeof p.deckId === "string" && p.deckId.length > 0 &&
      isRecord(p.cards) && Object.values(p.cards).every(isCard) &&
      isRecord(p.log) && Object.entries(p.log).every(([day, counts]) => isLogEntry(day, counts)));
}
function cleanProgress(deckId, saved) {
  const cards = Object.create(null), log = Object.create(null);
  if (isRecord(saved?.cards)) {
    for (const [key, card] of Object.entries(saved.cards)) if (isCard(card)) cards[key] = card;
  }
  if (isRecord(saved?.log)) {
    for (const [day, counts] of Object.entries(saved.log)) if (isLogEntry(day, counts)) log[day] = counts;
  }
  return { deckId, cards, log };
}
function mergeProgress(deckId, saved, entries) {
  const progress = cleanProgress(deckId, saved);
  for (const entry of entries) {
    for (const [key, card] of Object.entries(entry.cards)) {
      const current = progress.cards[key];
      if (!current || card[3] >= current[3]) progress.cards[key] = card;
    }
    for (const [day, counts] of Object.entries(entry.log)) {
      const current = progress.log[day];
      if (!current || counts[0] > current[0]) progress.log[day] = counts;
    }
  }
  return progress;
}

/* ---------------- settings ---------------- */
const DEFAULTS = { sv: 2, ui: /^pl\b/i.test(navigator.language || "pl") ? "pl" : "en", mode: "cloze", sessionSize: 10, intervals: [3, 30, 90, 180, 365], maxWords: 12, gapSide: "src", showTrans: "click", speak: false, funcWords: "rare", active: STARTER.id };
let S = { ...DEFAULTS };
try {
  const saved = JSON.parse(localStorage.getItem("sentenced.settings") || "{}");
  if (Object.keys(saved).length && !saved.ui) saved.ui = "pl"; // people who used the app before keep Polish
  if ((saved.sv || 1) < 2) { delete saved.showTrans; saved.sv = 2; } // version 2: the translation starts hidden
  Object.assign(S, saved);
} catch (e) {}
// the two built-in decks get a name in the interface language; imported decks keep the name they were given
const deckLabel = deckInfo => {
  if (!deckInfo) return "";
  const configured = deckInfo.sample ? STARTER : BUNDLED?.id === deckInfo.id ? BUNDLED : null;
  if (configured && (!deckInfo.name || deckInfo.name === configured.name)) {
    return (EN() ? configured.nameEn : configured.name) || configured.name;
  }
  return deckInfo.name;
};
function updateAttribution() {
  const footer = $("#foot");
  if (deck?.attribution) footer.textContent = deck.attribution;
  else footer.textContent = "Sentenced";
}
function applyStatic() {
  document.documentElement.lang = EN() ? "en" : "pl";
  $("#go-home").setAttribute("aria-label", tr("Sentenced, strona główna", "Sentenced, home"));
  $("#go-decks").textContent = tr("Talie", "Decks");
  $("#go-settings").textContent = tr("Ustawienia", "Settings");
  $("#go-lang").textContent = EN() ? "PL" : "EN";
  $("#go-lang").setAttribute("aria-label", EN() ? "Przełącz na polski" : "Switch to English");
  updateAttribution();
  $("#etym").setAttribute("aria-label", tr("Etymologia", "Etymology"));
  $("#etym-eyebrow").textContent = tr("Etymologia", "Etymology");
  $("#etym-close").setAttribute("aria-label", tr("Zamknij panel", "Close panel"));
  $("#etym-ctx").textContent = tr("Słowo w kontekście", "Word in context");
}
function setUi(lang) {
  S.ui = lang === "en" ? "en" : "pl"; saveSettings(); applyStatic();
}
function saveSettings() { try { localStorage.setItem("sentenced.settings", JSON.stringify(S)); } catch (e) {} }

/* ---------------- app state ---------------- */
let deck = null;      // {id, name, srcLang, tgtLang, keys, src, tgt, vocab:{src,tgt}}
let prog = null;      // {deckId, cards:{key:[stage, dueDay, lapses, lastDay, reps]}, log:{day:[n, ok]}}
let keyIndex = null;  // Map key -> idx
let V = null;         // indexed vocab for the gap side
let sess = null;

const SAMPLE_INFO = {
  id: STARTER.id, name: STARTER.name, count: SAMPLE_ROWS.length, srcLang: STARTER.srcLang,
  tgtLang: STARTER.tgtLang, attribution: STARTER.attribution, sample: true
};
const allSampleSentences = {
  ...SAMPLE_INFO, keys: SAMPLE_ROWS.map(row => row[0]),
  src: SAMPLE_ROWS.map(row => row[1]), tgt: SAMPLE_ROWS.map(row => row[2])
};

async function loadDeck(id) {
  let d;
  if (id === STARTER.id) {
    d = withVocabulary(allSampleSentences);
  } else {
    const stored = await DB.get("decks", id);
    const info = await DB.get("info", id);
    if (!stored || !info) return loadDeck(BUNDLED && id !== BUNDLED.id && (await DB.get("info", BUNDLED.id)) ? BUNDLED.id : STARTER.id);
    d = withVocabulary({ ...stored, ...info });
    if (d.vocabKey !== stored.vocabKey) await DB.put("decks", d).catch(() => {});
  }
  deck = d;
  keyIndex = new Map(d.keys.map((k, i) => [k, i]));
  prog = cleanProgress(d.id, await DB.get("progress", d.id));
  S.active = d.id; saveSettings();
  setSide();
  updateAttribution();
}
function setSide() {
  V = indexVocab(S.gapSide === "tgt" ? deck.vocab.tgt : deck.vocab.src);
  V.func = funcSetFor(S.gapSide === "tgt" ? deck.tgtLang : deck.srcLang, V);
}
const saveProg = () => DB.put("progress", prog).catch(() => {});

/* ---------------- scheduling ---------------- */
// card = [stage, dueDay, lapses, lastDay, reps, done]; done: 0 = in play, 1 = passed every stage, 2 = marked as known
// stage k (1…N) means the sentence is waiting intervals[k-1] days; a correct answer at stage N retires it as mastered.
const N_ST = () => S.intervals.length;
function nextState(card, ok) {
  const t = today(), reps = (card ? card[4] : 0) + 1, lapses = card ? card[2] : 0;
  if (ok) {
    const stage = card ? card[0] : 0;
    if (stage >= N_ST()) return [stage + 1, 0, lapses, t, reps, 1];
    return [stage + 1, t + S.intervals[stage], lapses, t, reps, 0];
  }
  return [0, t + 1, lapses + 1, t, reps, 0];
}
function markKnown(key) {
  const c = prog.cards[key], t = today();
  prog.cards[key] = [c ? c[0] : 0, 0, c ? c[2] : 0, t, c ? c[4] : 0, 2];
  saveProg();
}
function unmarkKnown(key, prev) {
  if (!prev) delete prog.cards[key];
  else if (!prev[5]) prog.cards[key] = prev.slice();
  else { const c = prev.slice(); c[5] = 0; c[1] = today(); prog.cards[key] = c; }
  saveProg();
}
const isDone = c => !!(c && c[5]);
function stats() {
  const t = today(), cards = prog.cards, N = N_ST();
  let due = 0, learning = 0, mastered = 0, ladder = 0, known = 0, next = Infinity;
  const stages = new Array(N + 1).fill(0);
  for (const k in cards) {
    if (!keyIndex.has(k)) continue;
    const c = cards[k];
    if (isDone(c)) { mastered++; c[5] === 2 ? known++ : ladder++; continue; }
    learning++;
    if (c[1] <= t) due++; else next = Math.min(next, c[1]);
    stages[Math.min(c[0], N)]++;
  }
  const total = deck.keys.length, lg = prog.log[t] || [0, 0];
  return { total, due, learning, mastered, ladder, known, fresh: total - learning - mastered, left: total - mastered, next, stages, todayN: lg[0], todayOk: lg[1] };
}
function pct(part, whole) {
  if (!whole || !part) return "0%";
  const p = part / whole * 100;
  const opts = p >= 10 ? { maximumFractionDigits: 1 } : p >= 1 ? { maximumFractionDigits: 2 } : { maximumSignificantDigits: 2 };
  return p.toLocaleString(LOC(), opts) + "%";
}
const nf = n => n.toLocaleString(LOC());

/* ---------------- session ---------------- */
function sentenceOf(i) { return S.gapSide === "tgt" ? deck.tgt[i].split("\n")[0] : deck.src[i]; }
function hintOf(i) { return S.gapSide === "tgt" ? deck.src[i] : deck.tgt[i]; }

/* ---------------- exercise modes ---------------- */
// Every mode exercises one sentence and feeds the same review schedule.
const MODES = [
  ["cloze", "Luka", "Wybierz brakujące słowo spośród czterech.", "Gap", "Pick the missing word out of four."],
  ["forms", "Odmiana", "Brakujące słowo i trzy inne formy tego samego wyrazu.", "Inflection", "The missing word and three other forms of the same word."],
  ["scramble", "Rozsypanka", "Ułóż zdanie z rozsypanych słów.", "Scramble", "Put the shuffled words back in order."],
  ["trap", "Rozsypanka z pułapkami", "Ułóż zdanie; dwa lub trzy kafelki są zbędne.", "Scramble with traps", "Put the words in order; two or three tiles don't belong."],
  ["frame", "Ramy", "Brakujące słowo i trzy z sąsiednich ram tej samej sceny (FrameNet), np. kupić / sprzedać / zapłacić. Handel, komunikacja, przyczynowość, postawy poznawcze.", "Frames", "The missing word and three from neighbouring frames of the same scene (FrameNet), e.g. buy / sell / pay. Commerce, communication, causality, cognitive stances."],
  ["icm", "Kategorie", "Brakujące słowo i trzy inne z tej samej kategorii (WordNet). Rozstrzyga tłumaczenie; po odpowiedzi zobaczysz model kategorii.", "Categories", "The missing word and three others from the same category (WordNet). The translation decides; after answering you see the category model."],
  ["mix", "Mieszany", "Każde zdanie w innym trybie.", "Mixed", "Each sentence in a different mode."]
];

function supportsMode(mode) {
  const lang = languageCode(sideLang());
  if (mode === "icm" || mode === "frame") return lang === "fr" && Boolean(mode === "icm" ? WN() : FN());
  if (mode === "forms") {
    const pack = languagePack(lang);
    return Boolean(pack.formSuffixes || pack.formGroups || pack.irregular);
  }
  return true;
}
const activeMode = () => MODES.some(m => m[0] === S.mode) && supportsMode(S.mode) ? S.mode : "cloze";
const modeLabel = m => EN() ? m[3] : m[1];
const modeDesc = m => EN() ? m[4] : m[2];
const MODE_TAG = id => id === "context" ? tr("Słowo w kontekście", "Word in context") : id === "cloze" ? "" : (m => m ? modeLabel(m) : "")(MODES.find(m => m[0] === id));

// --- word families: other forms of the same word, for "Odmiana" and for traps ---
let FAM = null; // {code, sorted words, cache}
function famIndex() {
  const pack = languagePack(sideLang());
  if (FAM && FAM.V === V) return FAM;
  const words = V.words.filter((w, r) => !V.proper[r] && V.counts[r] >= 2).sort();
  const rev = {};
  for (const [form, lemma] of Object.entries(pack.irregular || {})) (rev[lemma] ||= []).push(form);
  FAM = { V, pack, words, rev, cache: new Map() };
  return FAM;
}
function prefixRange(words, pre) {
  let lo = 0, hi = words.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (words[m] < pre) lo = m + 1; else hi = m; }
  const out = [];
  for (let k = lo; k < words.length && words[k].startsWith(pre); k++) out.push(words[k]);
  return out;
}
function family(lw) {
  const F = famIndex();
  if (F.cache.has(lw)) return F.cache.get(lw);
  let res = [lw];
  const closed = (F.pack.formGroups || []).find(g => g.includes(lw));
  if (closed) res = closed.filter(x => x === lw || V.rank.has(x));
  else if (V.func && V.func.has(lw) && !F.pack.irregular?.[lw]) res = [lw];
  else {
    const fam = new Set([lw]);
    const lem = F.pack.irregular?.[lw] || (F.rev[lw] ? lw : null);
    if (lem) { if (V.rank.has(lem)) fam.add(lem); for (const f of F.rev[lem] || []) if (V.rank.has(f)) fam.add(f); }
    const SUF = F.pack.formSuffixes;
    if (SUF && fam.size < 4) {
      // the stem that explains the most attested forms wins (parle → parl-: parler, parlé, parlons…)
      let best = [];
      for (let cut = lw.length; cut >= Math.max(3, lw.length - 4); cut--) {
        if (!SUF.has(lw.slice(cut))) continue;
        const stem = lw.slice(0, cut);
        const members = prefixRange(F.words, stem).filter(w => SUF.has(w.slice(cut)));
        if (members.length > best.length) best = members;
      }
      if (best.length >= 4) best.forEach(m => fam.add(m));
    }
    res = [...fam];
  }
  F.cache.set(lw, res);
  return res;
}
// the forms closest to the given one (similar length, frequent) make the best wrong answers
function nearForms(lw) {
  return family(lw).filter(f => f !== lw)
    .sort((a, b) => (Math.abs(a.length - lw.length) - Math.abs(b.length - lw.length)) || ((V.counts[V.rank.get(b)] || 0) - (V.counts[V.rank.get(a)] || 0)))
    .slice(0, 6);
}
const matchCase = (model, w) => (model[0] !== model[0].toLowerCase() && model !== "I") ? w[0].toUpperCase() + w.slice(1) : w;
function pickFormsGap(s) {
  const tk = tokens(s), c = [];
  for (const t of tk) {
    const lw = t.text.toLowerCase(), r = V.rank.get(lw);
    if (r === undefined || V.proper[r]) continue;
    const fam = nearForms(lw);
    if (fam.length < 3) continue;
    let w = Math.max(Math.log(V.total / V.counts[r]), 0.2);
    if (V.func && V.func.has(lw)) w *= 0.5;
    c.push([t, w, fam]);
  }
  if (!c.length) return null;
  let sum = c.reduce((a, x) => a + x[1], 0), x = Math.random() * sum, k = 0;
  for (; k < c.length - 1; k++) { x -= c[k][1]; if (x <= 0) break; }
  const [t, , fam] = c[k];
  return { ...t, options: shuffle(fam.slice()).slice(0, 3).map(f => matchCase(t.text, f)) };
}

// --- scramble tiles ---
function scrambleTiles(s) {
  if (/[«»"“”0-9()\[\]]/.test(s)) return null;
  const parts = s.split(/\s+/).map(w => w.replace(/^[¿¡'"]+/, "").replace(/[.,;:!?…]+$/u, "")).filter(w => /\p{L}/u.test(w));
  if (parts.length < 3 || parts.length > 9) return null;
  const first = parts[0], t0 = tokens(first)[0], r = t0 ? V.rank.get(t0.text.toLowerCase()) : undefined;
  const keepCap = first === "I" || (r !== undefined && V.proper[r]);
  if (!keepCap) parts[0] = first[0].toLowerCase() + first.slice(1);
  return parts;
}
function trapTiles(tiles, s) {
  const want = tiles.length >= 6 ? 3 : 2, traps = [], seen = new Set(tiles.map(t => t.toLowerCase()));
  for (const idx of shuffle(tiles.map((_, k) => k))) {
    if (traps.length >= want) break;
    const tile = tiles[idx], tk = tokens(tile); if (tk.length !== 1) continue;
    const word = tk[0].text, lw = word.toLowerCase();
    let alt = nearForms(lw);
    if (!alt.length) alt = distractors(word, s, V).map(x => x.toLowerCase());
    const pick = shuffle(alt).find(a => !seen.has(tile.slice(0, tk[0].start).toLowerCase() + a));
    if (!pick) continue;
    const trap = tile.slice(0, tk[0].start) + matchCase(word, pick) + tile.slice(tk[0].end);
    seen.add(trap.toLowerCase()); traps.push(trap);
  }
  return traps;
}

function makeItem(i, kind, mode) {
  const s = sentenceOf(i);
  if (mode === "mix") {
    for (const m of shuffle(["cloze", "forms", "scramble", "trap", "icm", "frame"].filter(supportsMode))) { const it = makeItem(i, kind, m); if (it) return it; }
    return null;
  }
  if (mode === "scramble" || mode === "trap") {
    const tiles = scrambleTiles(s); if (!tiles) return null;
    const pool = tiles.concat(mode === "trap" ? trapTiles(tiles, s) : []);
    if (mode === "trap" && pool.length === tiles.length) return null;
    return { i, kind, mode, tiles, pool: shuffle(pool.slice()), placed: [] };
  }
  const g = mode === "forms" ? pickFormsGap(s) : mode === "icm" ? pickIcmGap(s) : mode === "frame" ? pickFrameGap(s) : pickGap(s, V);
  if (!g) return null;
  return { i, kind, mode, gap: g, opts: shuffle([g.text, ...g.options]) };
}
function buildSession(mode) {
  const t = today(), size = S.sessionSize, items = [], used = new Set();
  if (!supportsMode(mode)) return { items, used };
  const due = Object.entries(prog.cards).filter(([k, c]) => !isDone(c) && c[1] <= t && keyIndex.has(k))
    .map(([k, c]) => [keyIndex.get(k), c[1] + Math.random() * 0.5]).sort((a, b) => a[1] - b[1]);
  for (const [i] of due) {
    if (items.length >= size) break;
    const it = makeItem(i, "due", mode); if (!it) continue;
    items.push(it); used.add(i);
  }
  if (items.length < size) addNewItems(items, used, mode, size);
  return { items, used };
}
function addNewItems(items, used, mode, size) {
  const n = deck.keys.length;
  if (!n) return;
  const sampled = new Set();
  const tryAdd = i => {
    if (prog.cards[deck.keys[i]]) return;
    const wc = wordCount(sentenceOf(i));
    if (wc < 3 || wc > S.maxWords) return;
    const it = makeItem(i, "new", mode);
    if (!it) return;
    items.push(it);
    used.add(i);
  };
  for (let tries = 0; tries < Math.min(n, 4000) && items.length < size; tries++) {
    const i = rnd(n);
    if (sampled.has(i)) continue;
    sampled.add(i);
    tryAdd(i);
  }
  // A nearly completed deck can have eligible cards that random sampling misses.
  const start = rnd(n);
  for (let offset = 0; offset < n && items.length < size; offset++) {
    const i = (start + offset) % n;
    if (!sampled.has(i)) tryAdd(i);
  }
}
function startSession(mode) {
  mode = typeof mode === "string" ? mode : activeMode();
  const { items, used } = buildSession(mode);
  if (!items.length) { toast(tr("Brak zdań do nauki w tej talii dla tego trybu.", "No sentences to study in this deck for this mode.")); return; }
  sess = { mode, items, pos: 0, results: [], retries: [], answered: false, used };
  renderQuestion();
}
function startItems(items, mode, label) {
  if (!items.length) { toast(tr("Nie ma zdań do ćwiczenia.", "No sentences to practise.")); return; }
  sess = { mode, label, items, pos: 0, results: [], retries: [], answered: false, used: new Set(items.map(x => x.i)) };
  renderQuestion();
}
// "Znam to zdanie" is a switch: nothing happens until the sentence is answered and the user moves on,
// so a stray tap can be undone by tapping again
function knowCurrent() {
  if (!sess) return;
  const it = sess.items.concat(sess.retries)[sess.pos];
  if (!it || it.mastered) return;
  it.knownPending = !it.knownPending;
  drawKnow(it);
}
function drawKnow(it) {
  const b = $("#know"); if (!b) return;
  const on = !!it.knownPending;
  b.classList.toggle("on", on);
  b.setAttribute("aria-pressed", on);
  b.textContent = on ? tr("✓ Znam · cofnij", "✓ Known · undo") : tr("Znam to zdanie", "I know this one");
  b.title = on ? tr("Zdanie wypadnie z nauki po odpowiedzi i przejściu dalej. Stuknij, żeby cofnąć.", "The sentence leaves the deck once you answer and move on. Tap to undo.") : tr("Klawisz 0", "Key 0");
}
function commitKnown(it) {
  const key = deck.keys[it.i];
  const rec = it.retry ? sess.results.find(r => r.i === it.i) : it;
  if (rec) { rec.prevCard = prog.cards[key] ? prog.cards[key].slice() : null; rec.known = true; }
  markKnown(key);
  it.knownPending = false;
  sess.retries = sess.retries.filter(r => r.i !== it.i || r === it);
  toast(tr("Zdanie oznaczone jako znane. Nie wróci.", "Marked as known. It won't come back."));
}

function speak(text, lang) {
  try {
    if (APP() && lang) return APP().speak(text, lang);
    if (!("speechSynthesis" in window) || !lang) return false;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = 0.95;
    const v = speechSynthesis.getVoices().find(v => v.lang && v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
    if (v) u.voice = v;
    speechSynthesis.speak(u); return true;
  } catch (e) { return false; }
}
/* ---------------- etymology lookup (Wiktionnaire / Wiktionary, live) ---------------- */
const EN_LANG_NAMES = { en: "English", de: "German", es: "Spanish", it: "Italian", pt: "Portuguese", nl: "Dutch", pl: "Polish", ru: "Russian", uk: "Ukrainian", sv: "Swedish", cs: "Czech", tr: "Turkish", eo: "Esperanto", fi: "Finnish", hu: "Hungarian", da: "Danish", nb: "Norwegian Bokmål", el: "Greek" };
function etymSources(lang) {
  const c = (lang || "").slice(0, 2).toLowerCase();
  if (c === "fr") return [
    { id: "frwikt", host: "fr.wiktionary.org", label: "Wiktionnaire", langs: ["Français"], etym: /^Étymologie/, form: /^Forme d/ },
    { id: "enwikt", host: "en.wiktionary.org", label: "Wiktionary (EN)", langs: ["French"], etym: /^Etymology/ }
  ];
  if (EN_LANG_NAMES[c]) return [{ id: "enwikt", host: "en.wiktionary.org", label: "Wiktionary (EN)", langs: [EN_LANG_NAMES[c]], etym: /^Etymology/ }];
  return [];
}
function etymLinks(lang, w) {
  const c = (lang || "").slice(0, 2).toLowerCase(), e = encodeURIComponent(w);
  const L = [];
  if (c === "fr") {
    L.push(["CNRTL · étymologie", `https://www.cnrtl.fr/etymologie/${e}`]);
    L.push(["Wiktionnaire", `https://fr.wiktionary.org/wiki/${e}`]);
    L.push(["Wiktionary", `https://en.wiktionary.org/wiki/${e}#French`]);
  } else if (c === "en") {
    L.push(["Etymonline", `https://www.etymonline.com/word/${e}`]);
    L.push(["Wiktionary", `https://en.wiktionary.org/wiki/${e}#English`]);
  } else {
    L.push(["Wiktionary", `https://en.wiktionary.org/wiki/${e}${EN_LANG_NAMES[c] ? "#" + EN_LANG_NAMES[c].replace(/ /g, "_") : ""}`]);
  }
  return L;
}
async function wiktPage(host, title) {
  const url = `https://${host}/w/api.php?action=parse&format=json&formatversion=2&origin=*&redirects=1&prop=text&disablelimitreport=1&disableeditsection=1&page=${encodeURIComponent(title)}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error("HTTP " + r.status);
  const j = await r.json();
  if (j.error) return null;
  return { title: j.parse.title, html: j.parse.text };
}
const ETYM_KEEP = new Set(["P", "DL", "DD", "DT", "UL", "OL", "LI", "I", "B", "EM", "STRONG", "SPAN", "A", "SUP", "SUB", "BR", "SMALL", "ABBR", "BDI"]);
function cleanEtym(node, host) {
  const out = document.createDocumentFragment();
  for (const n of node.childNodes) {
    if (n.nodeType === 3) { out.append(n.textContent); continue; }
    if (n.nodeType !== 1) continue;
    if (n.matches("style, script, link, meta, table, figure, img, audio, video, .mw-editsection, .reference, .noprint, .mw-empty-elt, .thumb, .sister-wikipedia, .floatright")) continue;
    const kids = cleanEtym(n, host);
    if (!ETYM_KEEP.has(n.tagName)) { out.append(kids); continue; }
    const tag = n.tagName === "BDI" || n.tagName === "ABBR" ? "span" : n.tagName.toLowerCase();
    const el = document.createElement(tag);
    if (tag === "a") {
      const href = n.getAttribute("href") || "";
      if (href.startsWith("/wiki/")) el.href = "https://" + host + href;
      else if (/^https?:\/\//.test(href)) el.href = href;
      if (el.href) { el.target = "_blank"; el.rel = "noopener"; }
    }
    if (n.tagName === "ABBR" && n.title) el.title = n.title;
    el.append(kids);
    out.append(el);
  }
  return out;
}
function extractEtym(src, html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const hs = [...doc.querySelectorAll("h2, h3, h4, h5")];
  const txt = h => h.textContent.replace(/\s+/g, " ").trim();
  const i0 = hs.findIndex(h => h.tagName === "H2" && src.langs.some(l => txt(h).startsWith(l)));
  if (i0 < 0) return { noLang: true, etyms: [], lemma: null };
  let i1 = hs.findIndex((h, k) => k > i0 && h.tagName === "H2");
  if (i1 < 0) i1 = hs.length;
  const block = h => (h.parentElement && h.parentElement.classList.contains("mw-heading")) ? h.parentElement : h;
  const between = (a, b) => {
    const rg = doc.createRange();
    rg.setStartAfter(block(a));
    if (b) rg.setEndBefore(block(b)); else rg.setEndAfter(doc.body.lastChild);
    return rg.cloneContents();
  };
  const sec = hs.slice(i0 + 1, i1), end = hs[i1];
  const etyms = [];
  sec.forEach((h, k) => {
    if (!src.etym.test(txt(h))) return;
    const box = document.createElement("div");
    box.append(cleanEtym(between(h, sec[k + 1] || end), src.host));
    box.querySelectorAll("ul, ol, dl, p").forEach(e => { if (!e.textContent.trim()) e.remove(); });
    if (box.textContent.trim()) etyms.push({ head: txt(h), html: box.innerHTML });
  });
  // inflected form → lemma
  let lemma = null;
  const whole = between(hs[i0], end);
  if (!src.form && !etyms.length) {
    const formOf = [...whole.querySelectorAll(".form-of-definition-link a")].find(a => !(a.getAttribute("title") || "").includes(":"));
    if (formOf) lemma = formOf.getAttribute("title") || formOf.textContent;
  }
  if (!lemma && src.form) {
    const k = sec.findIndex(h => src.form.test(txt(h)));
    if (k >= 0) {
      const frag = between(sec[k], sec[k + 1] || end);
      const li = frag.querySelector("ol > li");
      if (li) {
        const links = [...li.querySelectorAll("a[href^='/wiki/']")].filter(a => !a.closest("ul, dl, ol ol") && !(a.getAttribute("title") || ":").includes(":"));
        if (links.length) lemma = links[links.length - 1].getAttribute("title");
      }
    }
  }
  if (lemma) lemma = lemma.replace(/#.*$/, "").trim();
  return { noLang: false, etyms, lemma };
}
const etymCache = new Map();
async function lookupEtym(src, word) {
  const key = src.id + "|" + word;
  if (etymCache.has(key)) return etymCache.get(key);
  const job = (async () => {
    const page = await wiktPage(src.host, word);
    if (!page) return { status: "missing" };
    const ex = extractEtym(src, page.html);
    if (ex.noLang) return { status: "nolang", title: page.title };
    if (ex.lemma && ex.lemma !== page.title) {
      const p2 = await wiktPage(src.host, ex.lemma);
      const ex2 = p2 ? extractEtym(src, p2.html) : null;
      const own = ex.etyms.map(e => ({ ...e, head: `${e.head} · ${page.title}` }));
      const lem = (ex2 ? ex2.etyms : []).map(e => ({ ...e, head: `${e.head} · ${ex.lemma}` }));
      const etyms = own.concat(lem);
      return { status: etyms.length ? "ok" : "noetym", etyms, lemma: ex.lemma, title: page.title };
    }
    return { status: ex.etyms.length ? "ok" : "noetym", etyms: ex.etyms, lemma: null, title: page.title };
  })();
  etymCache.set(key, job);
  job.catch(() => etymCache.delete(key));
  return job;
}


/* ---------------- offline etymology trees (local file etymologia-offline.js) ---------------- */
const OFF = () => window.ETYM_OFFLINE || null;
const IRREG = languagePack("fr").irregular || Object.create(null);
const offlineCandidates = word => languagePack("fr").lemmaCandidates?.(word) || [word];
function offlineLookup(word, hint) {
  const D = OFF(); if (!D) return null;
  const tries = hint ? [hint, ...offlineCandidates(word)] : offlineCandidates(word);
  for (const k of tries) if (D[k]) return { key: k, entries: D[k] };
  return null;
}
const ORIGIN_PL = { latine: ["łacińskie", "Latin"], germanique: ["germańskie", "Germanic"], gauloise: ["galijskie", "Gaulish"], inconnue: ["nieznane", "unknown"] };
function treeHTML(found) {
  return found.entries.map(e => {
    const nodes = e.c.map(n => `<li><span class="tl">${esc(n.l)}${n.d ? ` · ${esc(n.d)}` : ""}</span><span class="tf">${esc(n.f)}</span>${n.g ? ` <span class="tg">„${esc(n.g)}”</span>` : ""}</li>`).join("");
    const head = `<li class="th"><span class="tl">français${e.d ? ` · ${esc(e.d)}` : ""}</span><span class="tf">${esc(e.h)}</span></li>`;
    const meta = [e.n ? `${tr("hasło", "entry")} ${esc(e.n)}` : "", e.o ? `${tr("pochodzenie", "origin")}: ${esc(ORIGIN_PL[e.o] ? ORIGIN_PL[e.o][EN() ? 1 : 0] : e.o)}` : ""].filter(Boolean).join(" · ");
    return `<div class="eitem">${meta ? `<div class="ehead">${meta}</div>` : ""}${e.c.length ? `<ol class="tree">${nodes}${head}</ol>` : `<p class="note">${tr("Słownik nie podaje dla tego hasła prostego łańcucha form.", "The dictionary gives no simple chain of forms for this entry.")}</p>`}</div>`;
  }).join("");
}
function renderOffline(word, lemmaHint) {
  const box = document.querySelector('#etym-body [data-src="offline"] .ebody');
  const D = OFF();
  if (!box || !D) return;
  lemmaHint = lemmaHint || IRREG[word];
  const keys = [];
  if (lemmaHint && D[lemmaHint]) keys.push(lemmaHint);
  const f = offlineLookup(word);
  if (f && !keys.includes(f.key)) keys.push(f.key);
  if (!keys.length) { box.innerHTML = `<p class="note">${tr(`Brak hasła „${esc(word)}” w słowniku offline.`, `No entry “${esc(word)}” in the offline dictionary.`)}</p>`; return; }
  box.innerHTML = keys.map(k => ((keys.length > 1 || k !== word) ? `<p class="note">${tr("Hasło", "Entry")}: <b>${esc(k)}</b></p>` : "") + treeHTML({ entries: D[k] })).join("");
}

/* ---------------- etymology panel ---------------- */
const ONLINE = /*ONLINE*/false;
let etymReq = 0, etymWord = "";
function etymOpen(word) {
  if (!deck) return;
  const lang = sideLang();
  const r = V.rank.get(word.toLowerCase());
  const w = (r !== undefined && V.proper[r]) ? word : word.toLowerCase();
  const id = ++etymReq;
  const links = l => etymLinks(lang, l).map(([t, u]) => `<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">${esc(t)} ↗</a>`).join("");
  $("#etym-word").textContent = w;
  $("#etym-lemma").hidden = true;
  $("#etym-links").innerHTML = links(w);
  etymWord = w;
  const body = $("#etym-body");
  const srcs = ONLINE ? [] : etymSources(lang);
  const isFr = (lang || "").slice(0, 2).toLowerCase() === "fr";
  const offSec = (isFr && OFF() ? `<section class="esrc" data-src="offline"><h3>${tr("Drzewko · słownik offline", "Tree · offline dictionary")}</h3><div class="ebody"></div></section>` : "")
    + (isFr && FN() ? `<section class="esrc" data-src="fn"><h3>${tr("Rama · FrameNet", "Frame · FrameNet")}</h3><div class="ebody fnbody" id="fn-body"></div></section>` : "")
    + (isFr && WN() ? `<section class="esrc" data-src="wn"><h3>${tr("Kategoria · WordNet", "Category · WordNet")}</h3><div class="ebody" id="wn-body"></div></section>` : "");
  if (ONLINE) body.innerHTML = `<p class="note">${tr("W wersji online podgląd hasła się nie pobierze, bo strona nie może łączyć się z Wikisłownikiem. Otwórz źródło przyciskiem powyżej. Pełny podgląd działa w pliku index.html otwartym z dysku.", "The online version can't load entries because the page can't reach Wiktionary. Open a source with the buttons above. The full preview works in index.html opened from disk.")}</p>`;
  else if (!srcs.length) body.innerHTML = `<p class="note">${tr("Dla tego języka nie ma podglądu. Otwórz źródło przyciskiem powyżej albo ustaw kod języka talii w zakładce Talie (np. fr-FR).", "No preview for this language. Open a source with the buttons above or set the deck's language code under Decks (e.g. fr-FR).")}</p>`;
  else body.innerHTML = offSec + srcs.map(s => `<section class="esrc" data-src="${s.id}"><h3>${esc(s.label)}</h3><div class="ebody"><div class="busy"><span class="spin"></span><span>${tr(`Szukam „${esc(w)}”…`, `Looking up “${esc(w)}”…`)}</span></div></div></section>`).join("");
  const p = $("#etym");
  p.classList.add("open"); p.inert = false; p.setAttribute("aria-hidden", "false");
  document.body.classList.add("etym-open");
  body.scrollTop = 0;
  if (offSec) { renderOffline(w); renderWn(w); renderFn(w); }
  srcs.forEach(s => {
    const box = () => body.querySelector(`[data-src="${s.id}"] .ebody`);
    lookupEtym(s, w).then(res => {
      if (id !== etymReq || !box()) return;
      if (res.lemma && $("#etym-lemma").hidden) {
        $("#etym-lemma").innerHTML = `${tr("forma od", "form of")}: <b>${esc(res.lemma)}</b>`;
        $("#etym-lemma").hidden = false;
        $("#etym-links").innerHTML = links(res.lemma);
        etymWord = res.lemma;
      }
      if (offSec && res.lemma) { renderOffline(w, res.lemma); renderWn(w, res.lemma); renderFn(w, res.lemma); }
      const pageUrl = `https://${s.host}/wiki/${encodeURIComponent(res.lemma || res.title || w)}`;
      if (res.status === "ok") {
        const heads = res.etyms.length > 1 || res.lemma;
        box().innerHTML = res.etyms.map(e => `<div class="eitem">${heads ? `<div class="ehead">${esc(e.head)}</div>` : ""}<div class="etext">${e.html}</div></div>`).join("")
          + `<a class="esrc-link" href="${esc(pageUrl)}" target="_blank" rel="noopener">${tr("Całe hasło", "Full entry")}: ${esc(s.label)} ↗</a>`;
      } else {
        const why = res.status === "missing" ? tr(`Brak hasła „${esc(w)}”.`, `No entry “${esc(w)}”.`) : res.status === "nolang" ? tr("Hasło istnieje, ale nie dla tego języka.", "The entry exists, but not for this language.") : tr("Hasło nie ma jeszcze sekcji etymologii.", "The entry has no etymology section yet.");
        box().innerHTML = `<p class="note">${why}</p>`;
      }
    }).catch(() => {
      if (id !== etymReq || !box()) return;
      box().innerHTML = `<p class="note">${tr(`Nie udało się połączyć z ${esc(s.host)}. Sprawdź połączenie z internetem albo otwórz źródło przyciskiem powyżej.`, `Couldn't reach ${esc(s.host)}. Check your internet connection or open a source with the buttons above.`)}</p>`;
    });
  });
}
function etymClose() {
  const p = $("#etym");
  if (!p.classList.contains("open")) return false;
  p.classList.remove("open"); p.inert = true; p.setAttribute("aria-hidden", "true");
  document.body.classList.remove("etym-open");
  etymReq++;
  return true;
}
function renderWn(word, lemmaHint) {
  const box = $("#wn-body"); if (!box || !WN()) return;
  const lem = (lemmaHint && WN().idx[lemmaHint]) ? lemmaHint : wnLemma(word);
  if (!lem) { box.innerHTML = `<p class="note">${tr(`Brak „${esc(word)}” w WordNecie.`, `“${esc(word)}” is not in WordNet.`)}</p>`; return; }
  if (box.dataset.lemma === lem) return;
  box.dataset.lemma = lem;
  box.innerHTML = (lem !== word ? `<p class="note">${tr("Hasło", "Entry")}: <b>${esc(lem)}</b></p>` : "") + icmHTML(lem);
  if (!box.dataset.bound) { bindIcm(box); box.dataset.bound = "1"; }
}
// sentence → HTML with every word clickable; the gap gets slotHTML instead
function sentenceHTML(s, gap, slotHTML, kw) {
  let out = "", pos = 0;
  for (const t of tokens(s)) {
    out += esc(s.slice(pos, t.start));
    out += (gap && t.start === gap.start) ? slotHTML : `<span class="w${kw && t.start === kw.start ? " kw" : ""}" data-w="${esc(t.text)}" title="${tr("Etymologia", "Etymology")}">${esc(t.text)}</span>`;
    pos = t.end;
  }
  return out + esc(s.slice(pos));
}

/* ---------------- views ---------------- */
const view = () => $("#view");

async function renderHome() {
  sess = null; curView = "home";
  const st = stats();
  const counts = [...st.stages, st.mastered];
  const max = Math.max(1, ...counts);
  const labels = [tr("Do poprawki", "To fix"), ...S.intervals.map(iv => `${tr("czeka", "waits")} ${days(iv)}`), tr("Opanowane", "Mastered")];
  const rungs = counts.map((n, k) => `<div class="rung ${k === 0 ? "zero" : k === counts.length - 1 ? "done" : ""}"><span class="lbl">${labels[k]}</span><span class="track"><span class="fill" style="width:${(n / max * 100).toFixed(1)}%"></span></span><span class="n">${nf(n)}</span></div>`).join("");
  const w = n => n ? `max(3px, ${(n / st.total * 100).toFixed(4)}%)` : "0";
  const toDo = Math.min(S.sessionSize, st.due + st.fresh);
  const dueInSess = Math.min(st.due, S.sessionSize);
  let lead;
  if (st.due > 0) lead = tr(`${st.due} ${plural(st.due, "zdanie czeka", "zdania czekają", "zdań czeka")} na powtórkę.`, `${st.due} ${st.due === 1 ? "sentence is" : "sentences are"} due for review.`);
  else if (st.learning) lead = tr(`Brak powtórek na dziś. Następne: ${fmtDay(st.next)}. Możesz uczyć się nowych zdań.`, `Nothing due today. Next review: ${fmtDay(st.next)}. You can learn new sentences.`);
  else if (st.mastered) lead = tr(`Brak powtórek na dziś. Możesz uczyć się nowych zdań.`, `Nothing due today. You can learn new sentences.`);
  else lead = tr(`Zacznij od pierwszej sesji: ${S.sessionSize} nowych zdań.`, `Start with your first session: ${S.sessionSize} new sentences.`);
  view().innerHTML = `
  <div style="display:flex;flex-direction:column;gap:18px">
    <section class="sheet seyes"><div class="pad deckhead" style="gap:14px">
      <div class="deckhead">
        <span class="eyebrow">${tr("Aktywna talia", "Active deck")}${deck.sample ? tr(" · przykładowa", " · sample") : ""}</span>
        <h1>${esc(deckLabel(deck))}</h1>
        <span class="muted small num">${nf(st.total)} ${pn(st.total, "zdanie", "zdania", "zdań", "sentence", "sentences")}${deck.sample ? tr(" · wczytaj własny plik w zakładce Talie", " · load your own file under Decks") : ""}</span>
      </div>
      <p style="margin:0">${lead}</p>
      <div class="modes" role="radiogroup" aria-label="${tr("Tryb sesji", "Session mode")}">${MODES.filter(m => supportsMode(m[0])).map(m => [m[0], modeLabel(m)]).map(([id, label]) => `<button type="button" role="radio" class="mode ${activeMode() === id ? "on" : ""}" aria-checked="${activeMode() === id}" data-mode="${id}">${label}</button>`).join("")}</div>
      <p class="note" id="mode-desc">${modeDesc(MODES.find(m => m[0] === activeMode()) || MODES[0])}</p>
      <div class="start">
        <button class="btn primary" id="start" type="button" ${toDo ? "" : "disabled"}>${tr("Zacznij sesję", "Start session")}</button>
        <span class="muted small">${tr(`${toDo} ${plural(toDo, "zdanie", "zdania", "zdań")}: ${dueInSess} do powtórki, ${toDo - dueInSess} ${plural(toDo - dueInSess, "nowe", "nowe", "nowych")}`, `${toDo} ${toDo === 1 ? "sentence" : "sentences"}: ${dueInSess} due, ${toDo - dueInSess} new`)}</span>
      </div>
      ${st.todayN ? `<span class="muted small num">${tr(`Dziś: ${st.todayN} ${plural(st.todayN, "odpowiedź", "odpowiedzi", "odpowiedzi")}, ${Math.round(st.todayOk / st.todayN * 100)}% dobrze.`, `Today: ${st.todayN} ${st.todayN === 1 ? "answer" : "answers"}, ${Math.round(st.todayOk / st.todayN * 100)}% right.`)}</span>` : ""}
    </div></section>
    <section class="panel">
      <h2>${tr("Słowo w kontekście", "Word in context")}</h2>
      <form class="row" id="home-ctx"><input class="field" id="home-ctx-q" placeholder="${tr("np.", "e.g.")} prendre, savoir, temps" autocomplete="off" autocapitalize="off" spellcheck="false" style="flex:1;min-width:0"><button class="btn" type="submit">${tr("Pokaż", "Show")}</button></form>
    </section>
    <section class="panel sat">
      <h2>${tr("Wysycenie zbioru", "Coverage of the set")}</h2>
      <div class="big"><span class="pct">${pct(st.mastered, st.total)}</span><span class="muted">${tr(`opanowane. Do opanowania zostało <b class="num">${nf(st.left)}</b> ${plural(st.left, "zdanie", "zdania", "zdań")}.`, `mastered. <b class="num">${nf(st.left)}</b> ${st.left === 1 ? "sentence" : "sentences"} left to master.`)}</span></div>
      <div class="satbar" role="img" aria-label="${tr("Opanowane", "Mastered")} ${pct(st.mastered, st.total)}, ${tr("w trakcie", "in progress")} ${pct(st.learning, st.total)}"><span class="m" style="width:${w(st.mastered)}"></span><span class="w" style="width:${w(st.learning)}"></span></div>
      <div class="legend">
        <div><span class="v">${nf(st.mastered)}</span><span class="k"><i class="m"></i>${tr("opanowane", "mastered")}</span></div>
        <div><span class="v">${nf(st.learning)}</span><span class="k"><i class="w"></i>${tr("w trakcie", "in progress")}</span></div>
        <div><span class="v">${nf(st.fresh)}</span><span class="k"><i></i>${tr("nieruszone", "untouched")}</span></div>
      </div>
      <p class="note">${tr(`Wśród opanowanych: po wszystkich etapach ${nf(st.ladder)}, oznaczone jako znane ${nf(st.known)}. Opanowane zdania nie wracają do gry.`, `Of the mastered: through every stage ${nf(st.ladder)}, marked as known ${nf(st.known)}. Mastered sentences don't come back.`)}</p>
    </section>
    <section class="panel">
      <h2>${tr("Etapy powtórek", "Review stages")}</h2>
      <div class="ladder">${rungs}</div>
      <p class="note">${tr(`Dobra odpowiedź przesuwa zdanie o etap wyżej, a po ostatnim etapie (${days(S.intervals[S.intervals.length - 1])}) zdanie jest opanowane. Błędna cofa je na start: wraca jutro i jeszcze raz na końcu sesji.`, `A right answer moves the sentence up a stage; after the last stage (${days(S.intervals[S.intervals.length - 1])}) it is mastered. A wrong one sends it back to the start: it returns tomorrow and once more at the end of the session.`)}</p>
    </section>
  </div>`;
  $("#start").onclick = startSession;
  view().querySelectorAll(".mode").forEach(b => b.onclick = () => {
    S.mode = b.dataset.mode; saveSettings();
    view().querySelectorAll(".mode").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); });
    $("#mode-desc").textContent = modeDesc(MODES.find(m => m[0] === S.mode));
  });
  $("#home-ctx").onsubmit = e => { e.preventDefault(); const q = $("#home-ctx-q").value.trim(); if (q) renderContext(q); };
}

function renderQuestion() {
  const all = sess.items.concat(sess.retries);
  if (sess.pos >= all.length) return renderSummary();
  const it = all[sess.pos], s = sentenceOf(it.i);
  const card = prog.cards[deck.keys[it.i]];
  const modeTag = MODE_TAG(it.mode) ? `<span class="tag modetag">${MODE_TAG(it.mode)}${it.mode === "context" && sess.label ? ` · ${esc(sess.label)}` : ""}</span>` : "";
  const tag = `<span class="tags">${it.retry ? `<span class="tag re">${tr("Poprawka", "Retry")}</span>` : it.kind === "new" ? `<span class="tag new">${tr("Nowe zdanie", "New sentence")}</span>` : `<span class="tag">${tr("Powtórka · etap", "Review · stage")} ${card ? card[0] : 0}</span>`}${modeTag}</span>`;
  const hint = hintOf(it.i);
  const tiles = it.mode === "scramble" || it.mode === "trap";
  const showHint = tiles || S.showTrans === "always";
  const segs = all.map((x, k) => {
    const r = k < sess.pos ? (x.known && x.result == null ? "known" : x.result ? "ok" : "bad") : k === sess.pos ? "cur" : "";
    return `<i class="${r} ${x.retry ? "retry" : ""}"></i>`;
  }).join("");
  let body, below;
  if (tiles) {
    it.placed = [];
    body = `<p class="trans big">${esc(hint)}</p>
      <div class="build" id="build" aria-label="${tr("Twoje zdanie", "Your sentence")}"></div>`;
    below = `<div class="pool" id="pool"></div>
      <div class="row"><button class="btn primary" id="check" type="button" disabled>${tr("Sprawdź", "Check")}</button><button class="btn" id="undo" type="button">${tr("Cofnij", "Undo")}</button></div>`;
  } else {
    const g = it.gap, width = Math.max(...it.opts.map(o => o.length)) + 1;
    const slot = `<span class="slot" id="slot" data-w="${esc(g.text)}" style="min-width:${width}ch">${esc(g.text)}</span>`;
    body = `<p class="sent" id="sent">${sentenceHTML(s, g, slot, it.kw)}</p>
      ${showHint ? `<p class="trans">${esc(hint)}</p>` : `<div class="tbox veiled" id="tbox" role="button" tabindex="0" aria-label="${tr("Pokaż tłumaczenie", "Show translation")}"><p class="trans">${esc(hint)}</p><span class="veil-label">${tr("Stuknij, żeby zobaczyć tłumaczenie", "Tap to see the translation")}</span></div>`}`;
    below = `<div class="opts" id="opts">${it.opts.map((o, k) => `<button class="opt" type="button" data-k="${k}"><kbd>${k + 1}</kbd><span>${esc(o)}</span></button>`).join("")}</div>`;
  }
  view().innerHTML = `
  <div style="display:flex;flex-direction:column;gap:16px">
    <div class="sessbar"><button class="btn" id="quit" type="button">${tr("Zakończ", "Finish")}</button><div class="prog" aria-hidden="true">${segs}</div><span class="count">${Math.min(sess.pos + 1, all.length)} / ${all.length}</span></div>
    <section class="sheet seyes"><div class="pad q">
      <div class="qhead">${tag}<button class="btn known" id="know" type="button" title="${tr("Klawisz 0", "Key 0")}">${tr("Znam to zdanie", "I know this one")}</button></div>
      ${body}
    </div></section>
    ${below}
    <div class="fb" id="fb" hidden></div>
  </div>`;
  sess.answered = false;
  $("#quit").onclick = () => { window.speechSynthesis?.cancel(); if (sess.answered && it.knownPending) commitKnown(it); sess.results.length ? renderSummary() : (sess.mode === "context" ? renderContext(sess.label) : renderHome()); };
  if ($("#tbox")) $("#tbox").onclick = () => $("#tbox").classList.remove("veiled");
  $("#know").onclick = knowCurrent;
  drawKnow(it);
  if (tiles) { drawTiles(it); $("#check").onclick = checkTiles; $("#undo").onclick = () => { if (!sess.answered && it.placed.length) { it.placed.pop(); drawTiles(it); } }; }
  else view().querySelectorAll(".opt").forEach(b => b.onclick = () => answer(+b.dataset.k));
}

function drawTiles(it) {
  const build = $("#build"), pool = $("#pool");
  build.innerHTML = it.placed.length ? it.placed.map((p, k) => `<button class="tile" type="button" data-k="${k}">${esc(it.pool[p])}</button>`).join("") : `<span class="muted small">${tr("Stukaj w słowa poniżej, żeby ułożyć zdanie.", "Tap the words below to build the sentence.")}</span>`;
  pool.innerHTML = it.pool.map((t, k) => `<button class="tile" type="button" data-p="${k}" ${it.placed.includes(k) ? "disabled" : ""}>${esc(t)}</button>`).join("");
  build.querySelectorAll(".tile").forEach(b => b.onclick = () => { if (sess.answered) return; it.placed.splice(+b.dataset.k, 1); drawTiles(it); });
  pool.querySelectorAll(".tile").forEach(b => b.onclick = () => { if (sess.answered) return; it.placed.push(+b.dataset.p); drawTiles(it); });
  $("#check").disabled = it.placed.length !== it.tiles.length;
}
function checkTiles() {
  if (sess.answered) return;
  const it = sess.items.concat(sess.retries)[sess.pos];
  if (it.placed.length !== it.tiles.length) return;
  const got = it.placed.map(p => it.pool[p]);
  const ok = got.every((g, k) => g.toLowerCase() === it.tiles[k].toLowerCase());
  sess.answered = true;
  $("#build").innerHTML = got.map((g, k) => `<span class="tile ${g.toLowerCase() === it.tiles[k].toLowerCase() ? "ok" : "bad"}">${esc(g)}</span>`).join("");
  const pool = $("#pool");
  pool.innerHTML = `<p class="sent solved">${sentenceHTML(sentenceOf(it.i), null, "")}</p>`;
  pool.classList.add("done");
  $("#check").parentElement.hidden = true;
  grade(it, ok);
}

function answer(k) {
  if (sess.answered) return;
  const all = sess.items.concat(sess.retries), it = all[sess.pos];
  if (!it.opts) return;
  sess.answered = true;
  const ok = it.opts[k] === it.gap.text;
  view().querySelectorAll(".opt").forEach((b, j) => {
    b.disabled = true;
    const o = it.opts[j];
    if (o === it.gap.text) b.classList.add("ok"); else if (j === k) b.classList.add("bad"); else b.classList.add("dim");
  });
  const slot = $("#slot"); slot.classList.add(ok ? "ok" : "bad", "w"); slot.title = tr("Etymologia", "Etymology");
  if ($("#tbox")) $("#tbox").classList.remove("veiled");
  grade(it, ok);
}

// schedule the sentence and show the feedback row; shared by all modes
function grade(it, ok) {
  it.result = ok;
  const key = deck.keys[it.i];
  let msg;
  if (!it.retry) {
    const ns = nextState(prog.cards[key], ok);
    prog.cards[key] = ns;
    const t = today(); const lg = prog.log[t] || [0, 0]; lg[0]++; if (ok) lg[1]++; prog.log[t] = lg;
    saveProg();
    it.next = ns[1];
    if (ok && ns[5]) msg = `<span class="msg ok">${tr("Opanowane.", "Mastered.")} <span>${tr("Zdanie przeszło wszystkie etapy i schodzi z gry.", "The sentence went through every stage and leaves the game.")}</span></span>`;
    else if (ok) msg = `<span class="msg ok">${tr("Dobrze.", "Right.")} <span>${tr("Następna powtórka za", "Next review in")} ${days(ns[1] - t)} (${fmtDay(ns[1])}).</span></span>`;
    else {
      const again = { ...it, retry: true, result: undefined, placed: [], knownPending: false };
      if (again.opts) again.opts = shuffle(it.opts.slice());
      if (again.pool) again.pool = shuffle(it.pool.slice());
      sess.retries.push(again);
      msg = `<span class="msg bad">${tr("Źle.", "Wrong.")} <span>${tr("Wróci na końcu sesji i jutro.", "It comes back at the end of the session and tomorrow.")}</span></span>`;
    }
  } else {
    msg = ok ? `<span class="msg ok">${tr("Dobrze.", "Right.")} <span>${tr("Zdanie i tak wraca jutro.", "It still comes back tomorrow.")}</span></span>` : `<span class="msg bad">${tr("Jeszcze raz źle.", "Wrong again.")} <span>${tr("Wraca jutro.", "Back tomorrow.")}</span></span>`;
  }
  if (!it.retry && ok && prog.cards[key][5]) { it.mastered = true; it.knownPending = false; const b = $("#know"); b.disabled = true; b.hidden = true; }
  const fb = $("#fb");
  const canSpeak = (APP() || "speechSynthesis" in window) && sideLang();
  fb.innerHTML = `${msg}<span class="row">${canSpeak ? `<button class="iconbtn" id="say" type="button" aria-label="${tr("Odtwórz wymowę", "Play pronunciation")}">${ICON_SPEAK}</button>` : ""}<button class="btn primary" id="next" type="button">${tr("Dalej", "Next")}</button></span>`;
  fb.hidden = false;
  if (canSpeak) { $("#say").onclick = () => speak(sentenceOf(it.i), sideLang()); if (S.speak) speak(sentenceOf(it.i), sideLang()); }
  $("#next").onclick = next;
  $("#next").focus({ preventScroll: true });
  if (it.gap && it.gap.icm) {
    fb.insertAdjacentHTML("afterend", `<section class="panel icm" id="icm-card"><h2>${tr("Model kategorii", "Category model")}: ${esc(it.gap.icm.lemma)}</h2><div id="icm-body">${icmHTML(it.gap.icm.lemma, it.gap.icm.k)}</div></section>`);
    bindIcm($("#icm-body"));
  }
  if (it.gap && it.gap.fn) {
    fb.insertAdjacentHTML("afterend", `<section class="panel icm" id="fn-card"><h2>${tr("Rama", "Frame")}: ${esc(it.gap.fn.lemma)}</h2><div id="fn-card-body" class="fnbody">${frameHTML(it.gap.fn.frame, it.gap.fn.lemma, it.gap.fn.alts)}</div></section>`);
    bindFrames($("#fn-card-body"));
  }
  if (!it.retry) sess.results.push(it);
}
function next() {
  if (!sess || !sess.answered) return;
  const it = sess.items.concat(sess.retries)[sess.pos];
  if (it && it.knownPending) commitKnown(it);
  sess.pos++; renderQuestion();
}

function renderSummary() {
  curView = "summary";
  const res = sess.results, lastMode = sess.mode, lastLabel = sess.label;
  sess = null;
  const answered = res.filter(r => r.result != null), ok = answered.filter(r => r.result).length;
  const bad = answered.filter(r => !r.result && !r.known).length;
  const chip = r => {
    const c = prog.cards[deck.keys[r.i]];
    if (c && c[5] === 2) return `<span class="chip known">${tr("znane", "known")}</span>`;
    if (c && c[5] === 1) return `<span class="chip ok">${tr("opanowane", "mastered")}</span>`;
    if (!c) return `<span class="chip">${tr("wróci jako nowe", "back as new")}</span>`;
    const t = today(), label = c[1] <= t ? tr("dziś", "today") : c[1] === t + 1 ? tr("jutro", "tomorrow") : fmtDay(c[1]);
    return `<span class="chip ${c[0] > 0 ? "ok" : "bad"}">${label}</span>`;
  };
  const rows = () => res.map((r, n) => {
    const s = sentenceOf(r.i), g = r.gap, c = prog.cards[deck.keys[r.i]];
    const known = c && c[5] === 2;
    const cls = r.result == null ? "known" : r.result ? "ok" : "bad";
    const act = known ? `<button class="linkbtn" data-n="${n}" data-act="restore" type="button">${tr("Przywróć do nauki", "Back to learning")}</button>`
      : (c && c[5]) ? "" : `<button class="linkbtn" data-n="${n}" data-act="know" type="button">${tr("Znam, nie pokazuj więcej", "I know it, don't show again")}</button>`;
    const html = g ? sentenceHTML(s, g, `<mark class="w" data-w="${esc(g.text)}" title="${tr("Etymologia", "Etymology")}">${esc(g.text)}</mark>`, r.kw) : sentenceHTML(s, null, "", r.kw);
    return `<li class="${cls}"><span class="s">${html}</span>${chip(r)}${act ? `<span class="acts">${act}</span>` : ""}</li>`;
  }).join("");
  view().innerHTML = `
  <div style="display:flex;flex-direction:column;gap:18px">
    <section class="sheet seyes"><div class="pad" style="display:flex;flex-direction:column;gap:10px">
      <span class="eyebrow">${tr("Koniec sesji", "Session done")}</span>
      <div class="score num">${ok} / ${answered.length}</div>
      <p style="margin:0" class="muted">${bad ? tr(`${bad} ${plural(bad, "zdanie wraca", "zdania wracają", "zdań wraca")} jutro.`, `${bad} ${bad === 1 ? "sentence comes" : "sentences come"} back tomorrow.`) : tr("Wszystko dobrze.", "All right.")}${res.length > answered.length ? ` ${tr("Oznaczone jako znane bez odpowiedzi", "Marked as known without answering")}: ${res.length - answered.length}.` : ""}</p>
      <div class="row"><button class="btn primary" id="again" type="button">${tr("Kolejna sesja", "Next session")}</button><button class="btn" id="home" type="button">${tr("Podsumowanie talii", "Deck overview")}</button></div>
    </div></section>
    <section class="panel"><h2>${tr("Zdania i następne powtórki", "Sentences and next reviews")}</h2><p class="note">${tr("Kliknij dowolne słowo, żeby zobaczyć jego etymologię.", "Click any word to see its etymology.")}</p><ul class="res" id="res">${rows() || `<li><span class="muted">${tr("Brak odpowiedzi.", "No answers.")}</span></li>`}</ul></section>
  </div>`;
  $("#again").onclick = () => lastMode === "context" ? renderContext(lastLabel) : startSession(lastMode);
  if (lastMode === "context") $("#again").textContent = tr("Wróć do konkordancji", "Back to the concordance");
  $("#home").onclick = renderHome;
  $("#res").onclick = e => {
    const b = e.target.closest("button[data-act]"); if (!b) return;
    const r = res[+b.dataset.n], key = deck.keys[r.i];
    if (b.dataset.act === "know") { r.prevCard = prog.cards[key] ? prog.cards[key].slice() : null; markKnown(key); toast(tr("Zdanie nie wróci do powtórek.", "This sentence won't come back for review.")); }
    else { unmarkKnown(key, r.prevCard); toast(tr("Zdanie wraca do nauki.", "Back to learning.")); }
    $("#res").innerHTML = rows();
  };
}



/* ---------------- categories and ICM view (French WordNets WOLF + WoNeF, file wordnet-fr.js) ---------------- */
const WN = () => window.WN_FR || null;
let WNK = null;
function wnIndex() {
  if (WNK) return WNK;
  const W = WN(), kids = {}, parts = {};
  for (const k in W.syn) { const r = W.syn[k]; for (const h of r.h || []) (kids[h] ||= []).push(k); for (const o of r.o || []) (parts[o] ||= []).push(k); }
  return WNK = { kids, parts, cat: new Map() };
}
const wnLit = k => ((WN().syn[k] || {}).l || [])[0];
function wnLemma(word) {
  const W = WN(); if (!W) return null;
  const lw = word.toLowerCase();
  if (W.idx[lw]) return lw;
  for (const c of offlineCandidates(lw)) if (W.idx[c]) return c;
  return null;
}
const wnSenses = lemma => (WN() && WN().idx[lemma]) || [];
function wnSense(lemma, pos) { return wnSenses(lemma).find(k => !pos || WN().syn[k].p === pos) || null; }
function wnPath(k) {
  const W = WN(), out = []; let x = k;
  for (let n = 0; n < 14; n++) { const h = (W.syn[x].h || [])[0]; if (!h) break; x = h; const l = wnLit(x); if (l && !out.includes(l)) out.push(l); }
  return out;
}
// the category around a sense: climb until the nearby hyponym subtree has enough words attested in the deck
function wnCategory(k, min = 6, maxUp = 4) {
  const I = wnIndex(), key = k + "|" + min + "|" + maxUp;
  if (I.cat.has(key)) return I.cat.get(key);
  const W = WN(), own = new Set(W.syn[k].l || []);
  let anc = k, res = null;
  for (let up = 0; up < maxUp && !res; up++) {
    const h = (W.syn[anc].h || [])[0]; if (!h) break; anc = h;
    const members = new Map(), queue = [[anc, 0]];
    let visited = 0;
    while (queue.length && visited < 600) {
      const [x, d] = queue.shift();
      for (const ch of I.kids[x] || []) {
        visited++;
        for (const l of W.syn[ch].l || []) if (!own.has(l)) members.set(l, W.c[l] || 0);
        if (d < 2) queue.push([ch, d + 1]);
      }
    }
    if (members.size >= min) res = { head: wnLit(anc) || wnPath(anc)[0] || "bez nazwy", anc, members: [...members].sort((a, b) => b[1] - a[1]) };
  }
  I.cat.set(key, res);
  return res;
}
const wnList = ks => [...new Set((ks || []).map(wnLit).filter(Boolean))];
const pluralFr = w => /[sxz]$/.test(w) ? w : /(au|eu)$/.test(w) ? w + "x" : /al$/.test(w) ? w.slice(0, -2) + "aux" : w + "s";

// a token counts as a noun when a determiner (or l'/d') stands right before it, or before one prenominal adjective
const DET_FR = new Set("le la les un une des du de au aux ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs quelques plusieurs chaque aucun aucune certains certaines".split(" "));
const PLUR_FR = new Set("les des ces mes tes ses nos vos leurs aux quelques plusieurs certains certaines".split(" "));
const PRENOM_FR = new Set("grand grande grands grandes petit petite petits petites bon bonne bons bonnes mauvais mauvaise beau belle beaux belles jeune jeunes vieux vieille vieil nouveau nouvelle nouvel nouveaux gros grosse premier première dernier dernière autre autres même seul seule vrai vraie".split(" "));
function looksNoun(s, tk, j) {
  const t = tk[j];
  if (/[lL]['’]$/.test(s.slice(Math.max(0, t.start - 2), t.start))) return true;
  const p1 = tk[j - 1] && tk[j - 1].text.toLowerCase(), p2 = tk[j - 2] && tk[j - 2].text.toLowerCase();
  if (p1 && DET_FR.has(p1) && tk[j - 1].end >= t.start - 1) return true;
  return !!(p1 && PRENOM_FR.has(p1) && p2 && DET_FR.has(p2));
}
function pickIcmGap(s) {
  if (!WN() || (sideLang() || "").slice(0, 2).toLowerCase() !== "fr") return null;
  const W = WN(), tk = tokens(s), inSent = new Set(tk.map(x => x.text.toLowerCase())), c = [];
  tk.forEach((t, j) => {
    const lw = t.text.toLowerCase();
    if (lw.length < 3 || (V.func && V.func.has(lw))) return;
    if (j > 0 && t.text[0] !== lw[0]) return; // capitalised mid-sentence: a name
    const r = V.rank.get(lw); if (r !== undefined && V.proper[r]) return;
    // the noun itself or its plural, never a verb form mapped onto a noun lemma
    const lem = W.idx[lw] ? lw : [lw.replace(/s$/, ""), lw.replace(/x$/, ""), lw.replace(/aux$/, "al")].find(x => x !== lw && W.idx[x]);
    if (!lem || !looksNoun(s, tk, j)) return;
    const k = wnSense(lem, "n"); if (!k) return;
    c.push([t, lem, k]);
  });
  for (const [t, lem, k] of shuffle(c)) {
    const cat = wnCategory(k, 4, 2); if (!cat) continue;
    const j = tk.indexOf(t), before = [tk[j - 1], tk[j - 2]].filter(Boolean).map(x => x.text.toLowerCase());
    const plural = /[sx]$/i.test(t.text) && (t.text.toLowerCase() !== lem || before.some(b => PLUR_FR.has(b)));
    const sing = lem.replace(/(s|x)$/, "");
    const g = W.g[lem] || W.g[sing];
    const pool = cat.members.map(m => m[0]).filter(m => {
      const ms = m.replace(/(s|x)$/, "");
      return ms !== sing && !inSent.has(m) && m.length > 2 && !(V.func && V.func.has(m)) && (!g || (W.g[m] || W.g[ms]) === g);
    }).slice(0, 12);
    if (pool.length < 3) continue;
    const forms = pool.map(m => plural ? pluralFr(m) : m);
    const unique = [...new Set(forms)].filter(form => !inSent.has(form));
    if (unique.length < 3) continue;
    const opts = shuffle(unique).slice(0, 3).map(form => matchCase(t.text, form));
    return { ...t, options: opts, icm: { lemma: lem, k } };
  }
  return null;
}

// ICM card: taxonomy path, the category from prototype to periphery, the word's senses (radial category), parts and wholes
function icmHTML(lemma, k) {
  const W = WN(); if (!W) return "";
  const senses = wnSenses(lemma);
  k = k && senses.includes(k) ? k : (wnSense(lemma, "n") || senses[0]);
  if (!k) return `<p class="note">${tr(`Brak „${esc(lemma)}” w WordNecie.`, `“${esc(lemma)}” is not in WordNet.`)}</p>`;
  const r = W.syn[k], path = wnPath(k).slice(0, 6);
  const cat = r.p === "n" ? wnCategory(k, 8) : null;
  const chipW = (w, n, max, me) => { const sz = 13 + Math.round(7 * Math.log(1 + n) / Math.log(1 + max)); return `<span class="w icmw${me ? " me" : ""}" data-w="${esc(w)}" style="font-size:${sz}px" title="${n} ${tr("w talii", "in the deck")}">${esc(w)}</span>`; };
  let html = "";
  if (senses.length > 1) {
    html += `<div class="icmrow"><span class="eyebrow">${tr("Znaczenia (kategoria radialna)", "Senses (radial category)")}</span><div class="icmsenses">${senses.slice(0, 8).map(x => {
      const lab = wnPath(x)[0] || W.syn[x].p, syns = (W.syn[x].l || []).filter(l => l !== lemma).slice(0, 2);
      return `<button class="cchip ${x === k ? "on" : ""}" type="button" data-icm="${x}" data-lemma="${esc(lemma)}">${esc(lab)}${syns.length ? ` <span>${esc(syns.join(", "))}</span>` : ""}</button>`;
    }).join("")}</div></div>`;
  }
  if (path.length) html += `<div class="icmrow"><span class="eyebrow">${tr("Hiperonimy", "Hypernyms")}</span><div class="icmpath"><b>${esc(lemma)}</b>${path.map(p => ` <span class="arr">›</span> <span class="w" data-w="${esc(p)}">${esc(p)}</span>`).join("")}</div></div>`;
  const syns = (r.l || []).filter(l => l !== lemma);
  if (syns.length) html += `<div class="icmrow"><span class="eyebrow">${tr("Synonimy w tym znaczeniu", "Synonyms in this sense")}</span><div class="icmcloud">${syns.map(w => chipW(w, W.c[w] || 0, Math.max(...syns.map(x => W.c[x] || 0), 1))).join("")}</div></div>`;
  if (cat) {
    const list = cat.members.slice(0, 30).concat([[lemma, W.c[lemma] || 0]]).sort((a, b) => b[1] - a[1]);
    const max = list[0][1] || 1;
    html += `<div class="icmrow"><span class="eyebrow">${tr(`Kategoria „${esc(cat.head)}”: od prototypu do peryferii`, `Category “${esc(cat.head)}”: from prototype to periphery`)}</span><div class="icmcloud">${list.map(([w, n]) => chipW(w, n, max, w === lemma)).join("")}</div><p class="note">${tr("Kolejność i wielkość według częstości w talii.", "Order and size follow frequency in the deck.")}</p></div>`;
  }
  const parts = wnList(wnIndex().parts[k]), wholes = wnList(r.o), anto = wnList(r.a), dom = wnList(r.d);
  const rel = (label, arr) => arr.length ? `<div class="icmrow"><span class="eyebrow">${label}</span><div class="icmpath">${arr.slice(0, 12).map(w => `<span class="w" data-w="${esc(w)}">${esc(w)}</span>`).join(", ")}</div></div>` : "";
  html += rel(tr("Części", "Parts"), parts) + rel(tr("Jest częścią", "Part of"), wholes) + rel(tr("Przeciwieństwa", "Opposites"), anto) + rel(tr("Dziedzina", "Domain"), dom);
  return html;
}
function bindIcm(box) {
  box.addEventListener("click", e => {
    const b = e.target.closest("[data-icm]"); if (!b) return;
    e.stopPropagation();
    box.innerHTML = icmHTML(b.dataset.lemma, b.dataset.icm);
  });
}


/* ---------------- frames (ASFALDA French FrameNet, file framenet-fr.js) ---------------- */
const FN = () => window.FN_FR || null;
const fnName = n => { const f = FN() && FN().frames[n]; return EN() || !f ? n.replace(/^FR_/, "").replace(/[_]/g, " ").replace(/-/g, " / ").replace(/\./g, " · ") : f.pl; };
const fnDom = d => EN() ? d.replace(/_/g, " ") : (FN().dom[d] || d);
const REL_PL = { "Inherits from": "dziedziczy po", "Is Inherited by": "dziedziczą po niej", "Perspective on": "perspektywa na", "Is Perspectivized in": "ujmowana z perspektyw",
  "Has Subframe": "podramy", "Subframe of": "część ramy", "Is Subframe of": "część ramy", "Uses": "korzysta z", "Is Used by": "korzystają z niej", "Precedes": "poprzedza",
  "Is Preceded by": "poprzedzana przez", "Is Causative of": "kauzatyw do", "Is Inchoative of": "inchoatyw do", "Result state of": "stan wynikowy po", "See also": "zob. też" };
const FE_PL = { Buyer: "kupujący", Seller: "sprzedający", Goods: "towar", Money: "pieniądze", Speaker: "mówiący", Addressee: "adresat", Message: "komunikat",
  Topic: "temat", Medium: "kanał", Cognizer: "podmiot poznający", Content: "treść", Cause: "przyczyna", Effect: "skutek", Actor: "sprawca", Agent: "sprawca",
  Evidence: "świadectwo", Proposition: "twierdzenie", Support: "podstawa", Requester: "proszący", Request: "prośba", Evaluee: "oceniany", Reason: "powód",
  Lessor: "wynajmujący", Lessee: "najemca", Payer: "płacący", Payee: "odbiorca", Recipient: "odbiorca", Donor: "dawca", Purpose: "cel", Means: "środek",
  Interlocutor_1: "rozmówca 1", Interlocutor_2: "rozmówca 2", Interlocutors: "rozmówcy", Decision: "decyzja", Questioner: "pytający", Question: "pytanie",
  Phenomenon: "zjawisko", Item: "obiekt", Category: "kategoria", Communicator: "nadawca", Party_1: "strona 1", Party_2: "strona 2", Parties: "strony",
  Obligation: "zobowiązanie", Commitment: "zobowiązanie", Name: "nazwa", Entity: "byt", Text: "tekst", Author: "autor", Importer: "importer", Exporter: "eksporter" };
let FNK = null;
function fnRev() {
  if (FNK) return FNK;
  const F = FN().frames, rev = {};
  for (const n in F) for (const t in F[n].rel) for (const r of F[n].rel[t]) (rev[r] ||= []).push(n);
  return FNK = rev;
}
// frames close to a given one: directly related, their relatives, then the rest of the domain
function fnNear(frame) {
  const F = FN().frames, f = F[frame], out = [];
  if (!f) return { list: out, near: 0 };
  const add = n => { if (n !== frame && F[n] && !out.includes(n) && n !== "Other_sense" && n !== "FR_Support_verb") out.push(n); };
  const rel = n => F[n] ? Object.entries(F[n].rel).filter(([t]) => !t.startsWith("Relation to")).flatMap(([, v]) => v).concat(fnRev()[n] || []) : [];
  const first = rel(frame); first.forEach(add);
  first.forEach(n => rel(n).forEach(add));
  const near = out.length;
  for (const n in F) if (F[n].dom === f.dom) add(n);
  return { list: out, near };
}
function fnLemma(lw) {
  const F = FN(); if (!F) return null;
  return [lw, IRREG[lw], ...offlineCandidates(lw)].filter(Boolean).find(x => F.idx[x]) || null;
}
const fnTop = lem => (FN().idx[lem] || [])[0];
// put another lexeme into the same grammatical slot as the token: infinitive, past participle, imperfect, future,
// conditional, or any -er ending by analogy; other slots are left out because irregular forms would be guesses
const PP_IRR = { prendre: "pris", mettre: "mis", dire: "dit", faire: "fait", écrire: "écrit", naître: "né", mourir: "mort", ouvrir: "ouvert",
  offrir: "offert", couvrir: "couvert", souffrir: "souffert", duire: "duit", truire: "truit", joindre: "joint", craindre: "craint", peindre: "peint",
  plaindre: "plaint", quérir: "quis", asseoir: "assis", crire: "crit", être: "été", avoir: "eu", pouvoir: "pu", vouloir: "voulu", savoir: "su",
  voir: "vu", croire: "cru", devoir: "dû", boire: "bu", lire: "lu", vivre: "vécu", venir: "venu", tenir: "tenu", recevoir: "reçu", connaître: "connu",
  paraître: "paru", plaire: "plu", taire: "tu", suivre: "suivi", rire: "ri", courir: "couru", conclure: "conclu", résoudre: "résolu" };
const byCount = (a, b) => (V.counts[V.rank.get(b)] || 0) - (V.counts[V.rank.get(a)] || 0);
function ppOf(v) {
  if (v.endsWith("er")) return v.slice(0, -2) + "é";
  for (const k of Object.keys(PP_IRR).sort((a, b) => b.length - a.length)) if (v === k || v.endsWith(k)) return v.slice(0, v.length - k.length) + PP_IRR[k];
  if (/ir$/.test(v) && V.rank.has(v.slice(0, -1))) return v.slice(0, -1);
  if (/re$/.test(v)) { const u = v.slice(0, -2) + "u"; if (V.rank.has(u)) return u; }
  return null;
}
function slotOf(t, lem) {
  if (t === lem) return "inf";
  if (ppOf(lem) === t) return "pp";
  for (const [k, re] of [["cond", /rait$/], ["impf6", /aient$/], ["impf3", /ait$/], ["impf1", /ais$/], ["fut3", /ra$/]]) if (re.test(t) && t.length > 4) return k;
  if (lem.endsWith("er")) { const st = lem.slice(0, -2); if (t.startsWith(st)) return "er:" + t.slice(st.length); }
  return null;
}
function formFor(other, slot) {
  if (slot === "inf") return other;
  if (slot === "pp") return ppOf(other);
  if (slot.startsWith("er:")) return other.endsWith("er") ? other.slice(0, -2) + slot.slice(3) : null;
  if (other.endsWith("er")) {
    const st = other.slice(0, -2);
    return { cond: st + "erait", impf6: st + "aient", impf3: st + "ait", impf1: st + "ais", fut3: st + "era" }[slot] || null;
  }
  const re = { cond: /rait$/, impf6: /aient$/, impf3: /[^r]ait$/, impf1: /[^r]ais$/, fut3: /ra$/ }[slot];
  return family(other).filter(f => f !== other && re.test(f)).sort(byCount)[0] || null;
}
function inflectLike(token, lem, pos, other) {
  const t = token.toLowerCase();
  if (t === lem) return other;
  if (pos === "n") return (pluralFr(lem) === t || lem + "s" === t) ? pluralFr(other) : null;
  if (pos !== "v") return null;
  const slot = slotOf(t, lem);
  const f = slot ? formFor(other, slot) : null;
  return f && V.rank.has(f) ? f : null;
}
function pickFrameGap(s) {
  const W = FN(); if (!W || (sideLang() || "").slice(0, 2).toLowerCase() !== "fr") return null;
  const tk = tokens(s), inSent = new Set(tk.map(x => x.text.toLowerCase())), risky = new Set(W.risky), cands = [];
  tk.forEach((t, j) => {
    const lw = t.text.toLowerCase();
    if (lw.length < 3 || (j > 0 && t.text[0] !== lw[0])) return;
    const lem = fnLemma(lw); if (!lem || risky.has(lem)) return;
    if (lem !== lw && /ant$/.test(lw)) return; // -ant forms are mostly adjectives (important ≠ importer)
    const top = fnTop(lem); if (!top || top[2] < 2) return;
    const noun = looksNoun(s, tk, j);
    if ((top[1] === "n") !== noun && (top[1] === "n" || top[1] === "v")) return; // part of speech must fit the context
    cands.push([t, lem, top]);
  });
  for (const [t, lem, [frame, pos]] of shuffle(cands)) {
    const near = fnNear(frame), opts = [];
    near.list.forEach((n, rank) => {
      for (const [l, p] of W.frames[n].lus) {
        if (p !== pos || l === lem || opts.some(o => o.l === l)) continue;
        const top = fnTop(l); if (!top || top[0] === frame) continue;
        const form = inflectLike(t.text, lem, pos, l);
        if (!form || inSent.has(form) || form === t.text.toLowerCase() || (V.counts[V.rank.get(form)] || 0) < 3) continue;
        if (pos === "n" && WN()) { const g1 = WN().g[lem], g2 = WN().g[l]; if (g1 && g2 && g1 !== g2) continue; } // keep the article right
        opts.push({ form: matchCase(t.text, form), l, n, rank, c: V.counts[V.rank.get(form)] || 0 });
      }
    });
    const byFreq = a => shuffle(a.sort((x, y) => y.c - x.c).slice(0, 8));
    const close = byFreq(opts.filter(o => o.rank < near.near));
    const pick = close.slice(0, 3).concat(byFreq(opts.filter(o => o.rank >= near.near)).slice(0, Math.max(0, 3 - close.length)));
    if (pick.length < 3) continue;
    return { ...t, options: pick.map(o => o.form), fn: { lemma: lem, frame, alts: pick.map(o => [o.l, o.n]) } };
  }
  return null;
}
function frameHTML(frame, lemma, alts) {
  const W = FN(), f = W.frames[frame]; if (!f) return "";
  const lus = [...new Map(f.lus.map(([l]) => [l, (V.counts[V.rank.get(l)] || 0)])).entries()].sort((a, b) => b[1] - a[1]).slice(0, 30);
  const max = Math.max(1, ...lus.map(x => x[1]));
  const chip = (w, n) => `<span class="w icmw${w === lemma ? " me" : ""}" data-w="${esc(w)}" style="font-size:${13 + Math.round(6 * Math.log(1 + n) / Math.log(1 + max))}px">${esc(w)}</span>`;
  const btn = n => `<button class="cchip" type="button" data-fn="${esc(n)}" data-lemma="${esc(lemma || "")}">${esc(fnName(n))}</button>`;
  let h = `<div class="icmrow"><div class="fnhead"><b>${esc(fnName(frame))}</b> <span class="muted small">${esc(frame)} · ${esc(fnDom(f.dom))}</span></div>${f.def ? `<p class="fndef">${esc(f.def)}</p>` : ""}</div>`;
  if (f.core.length) h += `<div class="icmrow"><span class="eyebrow">${tr("Elementy ramy (rdzeń)", "Core frame elements")}</span><div class="fes">${f.core.map(fe => `<span class="fe">${esc(fe)}${FE_PL[fe] && !EN() ? ` <i>${FE_PL[fe]}</i>` : ""}</span>`).join("")}</div></div>`;
  if (lus.length) h += `<div class="icmrow"><span class="eyebrow">${tr("Słowa wywołujące tę ramę", "Words that evoke this frame")}</span><div class="icmcloud">${lus.map(([w, n]) => chip(w, n)).join("")}</div></div>`;
  if (alts && alts.length) h += `<div class="icmrow"><span class="eyebrow">${tr("Pozostałe odpowiedzi należały do ram", "The other answers came from these frames")}</span><div class="icmpath">${alts.map(([l, n]) => `<span class="w" data-w="${esc(l)}">${esc(l)}</span> → ${btn(n)}`).join("<br>")}</div></div>`;
  const rels = Object.entries(f.rel).filter(([t]) => !t.startsWith("Relation to")).filter(([, v]) => v.some(n => W.frames[n]));
  const back = (fnRev()[frame] || []).filter(n => !Object.values(f.rel).flat().includes(n));
  if (rels.length || back.length) h += `<div class="icmrow"><span class="eyebrow">${tr("Powiązane ramy", "Related frames")}</span>${rels.map(([t, v]) => `<div class="fnrel"><span class="muted small">${esc(EN() ? t.toLowerCase() : (REL_PL[t] || t))}:</span> ${v.filter(n => W.frames[n]).map(btn).join(" ")}</div>`).join("")}${back.length ? `<div class="fnrel"><span class="muted small">${tr("odwołują się do niej", "point to it")}:</span> ${back.map(btn).join(" ")}</div>` : ""}</div>`;
  const others = lemma ? (W.idx[lemma] || []).map(x => x[0]).filter(n => n !== frame) : [];
  if (others.length) h += `<div class="icmrow"><span class="eyebrow">${tr(`Inne ramy słowa „${esc(lemma)}”`, `Other frames of “${esc(lemma)}”`)}</span><div class="icmsenses">${others.map(btn).join("")}</div></div>`;
  return h;
}
function bindFrames(box) {
  box.addEventListener("click", e => {
    const b = e.target.closest("[data-fn]"); if (!b) return;
    e.stopPropagation();
    box.innerHTML = frameHTML(b.dataset.fn, b.dataset.lemma || null);
  });
}
function renderFn(word, lemmaHint) {
  const box = $("#fn-body"); if (!box || !FN()) return;
  const lem = (lemmaHint && FN().idx[lemmaHint]) ? lemmaHint : fnLemma(word.toLowerCase());
  const sec = box.closest(".esrc");
  if (!lem) { if (!lemmaHint) sec.hidden = true; return; }
  sec.hidden = false;
  if (box.dataset.lemma === lem) return;
  box.dataset.lemma = lem;
  box.innerHTML = (lem !== word ? `<p class="note">${tr("Hasło", "Entry")}: <b>${esc(lem)}</b></p>` : "") + frameHTML(fnTop(lem)[0], lem);
  if (!box.dataset.bound) { bindFrames(box); box.dataset.bound = "1"; }
}

/* ---------------- word in context: concordance + collocation practice ---------------- */
const reEsc = x => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
let CTX = null; // {word, forms, hits, filter}
function resolveWord(lw) {
  if (V.rank.has(lw)) return lw;
  const cands = languagePack(sideLang()).lemmaCandidates?.(lw) || [];
  return cands.find(c => V.rank.has(c)) || lw;
}
function concordance(word) {
  const lw = resolveWord(word.toLowerCase());
  const forms = family(lw).filter(f => V.rank.has(f));
  if (!forms.length) forms.push(lw);
  const re = new RegExp(`(?<![\\p{L}\\p{M}])(?:${forms.map(reEsc).join("|")})(?![\\p{L}\\p{M}])`, "iu");
  const hits = [], perForm = new Map();
  let total = 0;
  for (let i = 0; i < deck.keys.length; i++) {
    const s = sentenceOf(i), m = re.exec(s);
    if (!m) continue;
    total++;
    const f = m[0].toLowerCase(); perForm.set(f, (perForm.get(f) || 0) + 1);
    if (hits.length < 6000) hits.push({ i, start: m.index, end: m.index + m[0].length });
  }
  // neighbours: first word to the left and to the right of the keyword
  const L = new Map(), R = new Map(), NEAR = new Map();
  const pack = languagePack(sideLang());
  for (const h of hits) {
    const tk = tokens(sentenceOf(h.i)), j = tk.findIndex(t => t.start === h.start);
    if (j < 0) continue;
    h.l1 = tk[j - 1] ? tk[j - 1].text.toLowerCase() : "";
    h.r1 = tk[j + 1] ? tk[j + 1].text.toLowerCase() : "";
    h.r2 = tk[j + 2] ? tk[j + 2].text.toLowerCase() : "";
    if (h.l1) L.set(h.l1, (L.get(h.l1) || 0) + 1);
    if (h.r1) R.set(h.r1, (R.get(h.r1) || 0) + 1);
    h.near = new Set();
    for (let d = -3; d <= 3; d++) {
      const t = tk[j + d]; if (!d || !t) continue;
      const w = t.text.toLowerCase(), r = V.rank.get(w);
      if (r === undefined || V.proper[r] || (V.func && V.func.has(w)) || forms.includes(w) || w.length < 3 || pack.auxiliaries?.has(pack.irregular?.[w] || w)) continue;
      h.near.add(w);
    }
    for (const w of h.near) NEAR.set(w, (NEAR.get(w) || 0) + 1);
  }
  const top = m => [...m].sort((a, b) => b[1] - a[1]).slice(0, 12);
  const near = [...NEAR].sort((a, b) => b[1] - a[1]).slice(0, 18);
  return { word: lw, forms: [...perForm].sort((a, b) => b[1] - a[1]), hits, total, left: top(L), right: top(R), near };
}
function contextItem(h) {
  const s = sentenceOf(h.i), tk = tokens(s), j = tk.findIndex(t => t.start === h.start);
  if (j < 0) return null;
  const kw = tk[j], cand = [];
  for (const d of [1, -1, 2, -2, 3, -3]) {
    const t = tk[j + d]; if (!t) continue;
    const lw = t.text.toLowerCase(), r = V.rank.get(lw);
    if (r === undefined || V.proper[r] || V.counts[r] < 2 || lw.length < 2) continue;
    const content = !(V.func && V.func.has(lw));
    cand.push([t, (content ? 3 : 1) - Math.abs(d) * 0.4 + Math.random() * 0.3]);
  }
  cand.sort((a, b) => b[1] - a[1]);
  const card = prog.cards[deck.keys[h.i]], kind = card ? "due" : "new";
  // with a collocate chosen, the collocate stays visible and the keyword's form is the gap
  if (CTX && CTX.filter) {
    const lw = kw.text.toLowerCase(), fam = nearForms(lw);
    if (fam.length >= 3) { const o = shuffle(fam).slice(0, 3).map(f => matchCase(kw.text, f)); return { i: h.i, kind, mode: "context", gap: { ...kw, options: o }, opts: shuffle([kw.text, ...o]) }; }
  }
  for (const [t] of cand) {
    const o = distractors(t.text, s, V);
    if (o.length === 3) return { i: h.i, kind, mode: "context", kw, gap: { ...t, options: o }, opts: shuffle([t.text, ...o]) };
  }
  const fam = family(kw.text.toLowerCase()).filter(f => f !== kw.text.toLowerCase());
  if (fam.length >= 3) { const o = shuffle(fam).slice(0, 3).map(f => matchCase(kw.text, f)); return { i: h.i, kind, mode: "context", gap: { ...kw, options: o }, opts: shuffle([kw.text, ...o]) }; }
  return null;
}
function practiceContext() {
  const pool = CTX.hits.filter(h => ctxMatch(h) && !isDone(prog.cards[deck.keys[h.i]]) && wordCount(sentenceOf(h.i)) <= S.maxWords + 4);
  // spread over different right-hand neighbours, so the session shows different constructions
  const groups = new Map();
  for (const h of shuffle(pool.slice())) (groups.get(h.r1) || groups.set(h.r1, []).get(h.r1)).push(h);
  const order = shuffle([...groups.values()]), items = [];
  for (let round = 0; items.length < S.sessionSize && round < 50; round++) {
    let added = false;
    for (const g of order) { if (items.length >= S.sessionSize) break; const h = g[round]; if (!h) continue; const it = contextItem(h); if (it) { items.push(it); added = true; } }
    if (!added) break;
  }
  startItems(items, "context", CTX.word);
}
async function renderContext(word) {
  sess = null; curView = "context";
  word = (word || "").trim();
  view().innerHTML = `
  <div style="display:flex;flex-direction:column;gap:18px">
    <section class="panel">
      <h2>${tr("Słowo w kontekście", "Word in context")}</h2>
      <form class="row" id="ctx-form"><input class="field" id="ctx-q" value="${esc(word)}" placeholder="${tr("np.", "e.g.")} prendre" autocomplete="off" autocapitalize="off" spellcheck="false" style="flex:1;min-width:0"><button class="btn primary" type="submit">${tr("Szukaj", "Search")}</button></form>
      <p class="note">${tr("Zbiera zdania z całej talii, w których słowo występuje w dowolnej formie, i pokazuje je jak konkordancję. Ćwiczenie ma lukę obok szukanego słowa, więc uczy połączeń, w których ono występuje.", "Collects every sentence in the deck where the word appears in any form and shows them as a concordance. The practice gaps a word next to it, so it teaches the combinations the word appears in.")}</p>
    </section>
    <div id="ctx-out" style="display:flex;flex-direction:column;gap:18px"></div>
  </div>`;
  $("#ctx-form").onsubmit = e => { e.preventDefault(); const q = $("#ctx-q").value.trim(); if (q) renderContext(q); };
  if (!word) { $("#ctx-q").focus(); return; }
  const out = $("#ctx-out");
  out.innerHTML = `<div class="busy"><span class="spin"></span><span>${tr(`Przeszukuję ${nf(deck.keys.length)} zdań…`, `Searching ${nf(deck.keys.length)} sentences…`)}</span></div>`;
  await new Promise(r => setTimeout(r, 30));
  if (!CTX || CTX.word !== resolveWord(word.toLowerCase()) || CTX.deck !== deck.id) { CTX = concordance(word); CTX.deck = deck.id; CTX.filter = null; }
  drawContext();
}
const ctxMatch = h => !CTX.filter || h.r1 === CTX.filter || h.l1 === CTX.filter || (h.near && h.near.has(CTX.filter));
function drawContext() {
  const out = $("#ctx-out"); if (!out) return;
  const C = CTX;
  if (!C.total) { out.innerHTML = `<section class="panel"><p class="note">${tr(`Nie znalazłem „${esc(C.word)}” w tej talii.`, `“${esc(C.word)}” is not in this deck.`)}</p></section>`; return; }
  const lines = C.hits.filter(ctxMatch);
  const shown = lines.slice().sort((a, b) => (a.r1 + " " + a.r2).localeCompare(b.r1 + " " + b.r2, languageCode(sideLang()) || undefined)).slice(0, 60);
  const chip = ([w, n]) => `<button class="cchip ${C.filter === w ? "on" : ""}" type="button" data-f="${esc(w)}">${esc(w)} <span>${n}</span></button>`;
  const avail = lines.filter(h => !isDone(prog.cards[deck.keys[h.i]])).length;
  out.innerHTML = `
    <section class="panel">
      <div class="row" style="justify-content:space-between;align-items:baseline"><h2>${esc(C.word)}</h2><span class="muted small num">${nf(C.total)} ${pn(C.total, "zdanie", "zdania", "zdań", "sentence", "sentences")}</span></div>
      <div class="forms">${C.forms.map(([f, n]) => `<span><i>${esc(f)}</i> <span class="num">${nf(n)}</span></span>`).join("")}</div>
      <div class="colls"><span class="eyebrow">${tr("Przed słowem", "Before the word")}</span><div class="chips">${C.left.map(chip).join("")}</div></div>
      <div class="colls"><span class="eyebrow">${tr("Po słowie", "After the word")}</span><div class="chips">${C.right.map(chip).join("")}</div></div>
      <div class="colls"><span class="eyebrow">${tr("Słowa treściowe w pobliżu (±3)", "Content words nearby (±3)")}</span><div class="chips">${C.near.map(chip).join("")}</div></div>
      ${C.filter ? `<p class="note">${tr(`Filtr: zdania z „${esc(C.filter)}” w pobliżu.`, `Filter: sentences with “${esc(C.filter)}” nearby.`)} <button class="linkbtn" id="ctx-clear" type="button">${tr("Pokaż wszystkie", "Show all")}</button></p>` : ""}
      <div class="row"><button class="btn primary" id="ctx-go" type="button" ${avail ? "" : "disabled"}>${tr("Ćwicz", "Practise")}: ${Math.min(S.sessionSize, avail)} ${pn(Math.min(S.sessionSize, avail), "zdanie", "zdania", "zdań", "sentence", "sentences")}</button><span class="muted small">${tr("Odpowiedzi liczą się do powtórek tych zdań.", "Answers count as reviews of these sentences.")}</span></div>
    </section>
    <section class="panel">
      <h2>${tr("Konkordancja", "Concordance")}</h2>
      <p class="note">${tr("Posortowane według słowa po prawej. Stuknij wiersz, żeby zobaczyć tłumaczenie.", "Sorted by the word on the right. Tap a line to see the translation.")}${lines.length > shown.length ? " " + tr(`Pokazuję ${shown.length} z ${nf(lines.length)}.`, `Showing ${shown.length} of ${nf(lines.length)}.`) : ""}</p>
      <div class="kwic" id="kwic">${shown.map(h => { const s = sentenceOf(h.i); return `<div class="kl" data-i="${h.i}"><span class="kL"><span>${esc(s.slice(0, h.start))}</span></span><b>${esc(s.slice(h.start, h.end))}</b><span class="kR">${esc(s.slice(h.end))}</span></div>`; }).join("")}</div>
    </section>`;
  out.querySelectorAll(".cchip").forEach(b => b.onclick = () => { C.filter = C.filter === b.dataset.f ? null : b.dataset.f; drawContext(); });
  if ($("#ctx-clear")) $("#ctx-clear").onclick = () => { C.filter = null; drawContext(); };
  $("#ctx-go").onclick = practiceContext;
  $("#kwic").onclick = e => {
    const row = e.target.closest(".kl"); if (!row) return;
    const nx = row.nextElementSibling;
    if (nx && nx.classList.contains("kt")) { nx.remove(); return; }
    row.insertAdjacentHTML("afterend", `<div class="kt">${esc(hintOf(+row.dataset.i))}</div>`);
  };
}

/* ---------------- decks view ---------------- */
let pending = null; // parsed file awaiting save
async function renderDecks() {
  sess = null; curView = "decks";
  const stored = (await DB.all("info")).sort((a, b) => a.created - b.created);
  const hasBundled = BUNDLED && stored.some(i => i.id === BUNDLED.id);
  const infos = [...(hasBundled ? [] : [SAMPLE_INFO]), ...stored];
  const list = infos.map(d => `
    <li class="${d.id === deck.id ? "on" : ""}" data-id="${esc(d.id)}">
      <div class="row" style="justify-content:space-between"><span class="name">${esc(deckLabel(d))}</span><span class="muted small num">${nf(d.count)} ${pn(d.count, "zdanie", "zdania", "zdań", "sentence", "sentences")}</span></div>
      <div class="row">
        ${d.id === deck.id ? `<span class="small muted">${tr("Aktywna", "Active")}</span>` : `<button class="btn" data-act="use" type="button">${tr("Ucz się tej talii", "Study this deck")}</button>`}
        ${d.sample ? "" : `<label class="small muted">${tr("wymowa", "speech")} <input class="field" data-act="src" size="6" value="${esc(d.srcLang || "")}" placeholder="fr-FR" aria-label="${tr("Kod języka zdań", "Sentence language code")}"></label>
        <label class="small muted">→ <input class="field" data-act="tgt" size="6" value="${esc(d.tgtLang || "")}" placeholder="en-US" aria-label="${tr("Kod języka tłumaczeń", "Translation language code")}"></label>
        <button class="btn danger" data-act="del" type="button">${tr("Usuń", "Delete")}</button>`}
      </div>
    </li>`).join("");
  view().innerHTML = `
  <div style="display:flex;flex-direction:column;gap:18px">
    <section class="panel">
      <h2>${tr("Wczytaj plik ze zdaniami", "Load a sentence file")}</h2>
      <div class="drop" id="drop">
        <span>${tr("Przeciągnij tu plik <b>.tsv</b> albo", "Drop a <b>.tsv</b> file here or")}</span>
        <label class="btn primary" for="file" style="cursor:pointer">${tr("Wybierz plik", "Choose file")}</label>
        <input type="file" id="file" accept=".tsv,.txt,.csv,text/tab-separated-values,text/plain" hidden>
        <span class="note">${tr("Format Tatoeba „Pary zdań” (4 kolumny: id, zdanie, id, tłumaczenie) albo 2 kolumny: zdanie ⇥ tłumaczenie.", "Tatoeba “Sentence pairs” format (4 columns: id, sentence, id, translation) or 2 columns: sentence ⇥ translation.")}</span>
      </div>
      <div id="importer"></div>
      <p class="note">${tr(`Pliki pobierzesz z <a href="https://tatoeba.org/pl/downloads" target="_blank" rel="noopener">tatoeba.org/pl/downloads</a> (sekcja „Pary zdań”). Plik zostaje tylko na tym urządzeniu.`, `Download files from <a href="https://tatoeba.org/en/downloads" target="_blank" rel="noopener">tatoeba.org/en/downloads</a> (“Sentence pairs”). The file stays on this device only.`)}</p>
      ${BUNDLED && !hasBundled ? `<div class="row"><button class="btn" id="re-bundled" type="button">${tr("Dodaj talię startową", "Add the starter deck")}: ${esc(deckLabel(BUNDLED))}</button></div>` : ""}
    </section>
    <section class="panel"><h2>${tr("Twoje talie", "Your decks")}</h2><ul class="decks">${list}</ul>
    ${DB.ok ? "" : `<p class="note">${tr("Ta przeglądarka nie pozwala zapisać danych. Talie i postęp znikną po zamknięciu strony.", "This browser won't let the page save data. Decks and progress will be lost when you close it.")}</p>`}</section>
  </div>`;
  if ($("#re-bundled")) $("#re-bundled").onclick = async () => {
    try { localStorage.removeItem(bundledRemovalKey); } catch (e) {}
    await ensureBundled(true); await loadDeck(BUNDLED.id); renderHome();
  };
  const drop = $("#drop"), file = $("#file");
  file.onchange = () => file.files[0] && readFile(file.files[0]);
  drop.ondragover = e => { e.preventDefault(); drop.classList.add("over"); };
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove("over"); const f = e.dataTransfer.files[0]; if (f) readFile(f); };
  view().querySelectorAll(".decks li").forEach(li => {
    const id = li.dataset.id;
    li.querySelector('[data-act="use"]')?.addEventListener("click", async () => { await busy(tr("Otwieram talię…", "Opening the deck…"), () => loadDeck(id)); renderHome(); });
    li.querySelectorAll('input[data-act]').forEach(inp => inp.addEventListener("change", async () => {
      const info = await DB.get("info", id); info[inp.dataset.act === "src" ? "srcLang" : "tgtLang"] = inp.value.trim(); await DB.put("info", info);
      if (deck.id === id) await loadDeck(id);
      toast(tr("Zapisano język wymowy.", "Speech language saved."));
    }));
    const del = li.querySelector('[data-act="del"]');
    if (del) del.addEventListener("click", async () => {
      if (del.dataset.armed !== "1") { del.dataset.armed = "1"; del.textContent = tr("Na pewno usunąć? Postęp też", "Delete for sure? Progress too"); setTimeout(() => { if (del.isConnected) { del.dataset.armed = ""; del.textContent = tr("Usuń", "Delete"); } }, 4000); return; }
      await DB.del("decks", id); await DB.del("info", id); await DB.del("progress", id);
      if (BUNDLED && id === BUNDLED.id) { try { localStorage.setItem(bundledRemovalKey, "removed"); } catch (e) {} }
      if (deck.id === id) await loadDeck(STARTER.id);
      toast(tr("Usunięto talię.", "Deck deleted.")); renderDecks();
    });
  });
  if (pending) renderImporter();
}

async function busy(label, fn) {
  const box = $("#importer") || view();
  const prev = box.innerHTML;
  box.innerHTML = `<div class="busy"><span class="spin"></span><span>${esc(label)}</span></div>`;
  await new Promise(r => setTimeout(r, 30));
  try { return await fn(); } finally { if (box.isConnected && box.id === "importer") box.innerHTML = prev; }
}

async function readFile(f) {
  const box = $("#importer");
  box.innerHTML = `<div class="busy"><span class="spin"></span><span>${tr("Czytam", "Reading")} ${esc(f.name)}…</span></div>`;
  await new Promise(r => setTimeout(r, 30));
  try {
    const text = await f.text();
    const p = parseText(text);
    if (!p.src.length) { box.innerHTML = `<p class="note" style="color:var(--bad)">${tr("Nie znalazłem zdań w tym pliku. Każdy wiersz powinien mieć zdanie i tłumaczenie rozdzielone tabulatorem.", "No sentences found in this file. Each line needs a sentence and a translation separated by a tab.")}</p>`; return; }
    const [sl, tl] = guessLangs(f.name);
    pending = { ...p, name: deckNameFrom(f.name), srcLang: sl, tgtLang: tl, pairs: text.split("\n").length };
    renderImporter();
  } catch (e) { box.innerHTML = `<p class="note" style="color:var(--bad)">${tr("Nie udało się odczytać pliku", "Couldn't read the file")} (${esc(e.message || e)}).</p>`; }
}
async function renderImporter() {
  const box = $("#importer"); if (!box || !pending) return;
  const infos = await DB.all("info");
  const p = pending;
  box.innerHTML = `
    <div class="panel" style="background:var(--pen-soft);border-color:transparent">
      <p style="margin:0"><b class="num">${nf(p.src.length)}</b> ${tr("zdań z tłumaczeniami. Przykład:", "sentences with translations. Example:")} <i>${esc(p.src[Math.floor(p.src.length / 2)])}</i></p>
      <div class="grid2">
        <label class="f"><span>${tr("Nazwa talii", "Deck name")}</span><input class="field" id="imp-name" value="${esc(p.name)}"></label>
        <label class="f"><span>${tr("Zapisz jako", "Save as")}</span><select class="field" id="imp-target"><option value="">${tr("Nowa talia", "New deck")}</option>${infos.map(i => `<option value="${esc(i.id)}">${tr("Zastąp", "Replace")}: ${esc(deckLabel(i))} ${tr("(postęp zostaje)", "(progress kept)")}</option>`).join("")}</select></label>
        <label class="f"><span>${tr("Język zdania", "Sentence language")}</span><input class="field" id="imp-src-lang" value="${esc(p.srcLang)}" placeholder="es-ES"></label>
        <label class="f"><span>${tr("Język tłumaczenia", "Translation language")}</span><input class="field" id="imp-tgt-lang" value="${esc(p.tgtLang)}" placeholder="en-US"></label>
      </div>
      <div class="row"><button class="btn primary" id="imp-save" type="button">${tr("Zapisz i ucz się", "Save and study")}</button><button class="btn" id="imp-cancel" type="button">${tr("Anuluj", "Cancel")}</button></div>
    </div>`;
  $("#imp-cancel").onclick = () => { pending = null; box.innerHTML = ""; };
  $("#imp-save").onclick = async () => {
    const name = $("#imp-name").value.trim() || p.name, target = $("#imp-target").value;
    let sourceLanguage, targetLanguage;
    try {
      const readLanguage = id => Intl.getCanonicalLocales($(id).value.trim() || [])[0];
      sourceLanguage = readLanguage("#imp-src-lang");
      targetLanguage = readLanguage("#imp-tgt-lang");
    } catch (e) {
      toast(tr("Podaj kody języków w formacie es lub es-ES.", "Use language codes such as es or es-ES."));
      return;
    }
    box.innerHTML = `<div class="busy"><span class="spin"></span><span>${tr("Liczę słownictwo i zapisuję talię…", "Counting vocabulary and saving the deck…")}</span></div>`;
    await new Promise(r => setTimeout(r, 30));
    try {
      const id = target || ("d" + Date.now().toString(36));
      const old = target ? await DB.get("info", target) : null;
      const srcLang = sourceLanguage || old?.srcLang || "", tgtLang = targetLanguage || old?.tgtLang || "";
      const entry = withVocabulary({ id, keys: p.keys, src: p.src, tgt: p.tgt, srcLang, tgtLang });
      await DB.put("decks", entry);
      await DB.put("info", { id, name, count: p.src.length, srcLang, tgtLang, created: old?.created || Date.now() });
      pending = null;
      await loadDeck(id);
      toast(tr(`Wczytano talię „${name}”.`, `Deck “${name}” loaded.`));
      renderHome();
    } catch (e) { box.innerHTML = `<p class="note" style="color:var(--bad)">${tr("Nie udało się zapisać talii", "Couldn't save the deck")} (${esc(e.message || e)}). ${tr("Może brakuje miejsca w przeglądarce.", "The browser may be out of space.")}</p>`; }
  };
}

/* ---------------- settings view ---------------- */
function renderSettings() {
  sess = null; curView = "settings";
  view().innerHTML = `
  <div style="display:flex;flex-direction:column;gap:18px">
    <section class="panel">
      <h2>${tr("Język interfejsu", "Interface language")}</h2>
      <div class="row" role="radiogroup" aria-label="${tr("Język interfejsu", "Interface language")}"><button type="button" class="mode ${EN() ? "" : "on"}" data-ui="pl" role="radio" aria-checked="${!EN()}">Polski</button><button type="button" class="mode ${EN() ? "on" : ""}" data-ui="en" role="radio" aria-checked="${EN()}">English</button></div>
    </section>
    <section class="panel">
      <h2>${tr("Nauka", "Learning")}</h2>
      <div class="grid2">
        <label class="f"><span>${tr("Zdań w sesji", "Sentences per session")}</span><input class="field num" id="set-size" type="number" min="1" max="100" value="${S.sessionSize}"></label>
        <label class="f"><span>${tr("Najdłuższe nowe zdanie (słów)", "Longest new sentence (words)")}</span><input class="field num" id="set-max" type="number" min="3" max="60" value="${S.maxWords}"></label>
      </div>
      <label class="f"><span>${tr("Odstępy między powtórkami (dni, po przecinku)", "Review intervals (days, comma-separated)")}</span><input class="field num" id="set-iv" value="${S.intervals.join(", ")}"></label>
      <p class="note">${tr("Pierwsza dobra odpowiedź ustawia pierwszy odstęp, każda kolejna następny. Dobra odpowiedź po ostatnim odstępie oznacza, że zdanie jest opanowane i schodzi z gry. Krótsza lista to szybsze wysycanie zbioru.", "The first right answer sets the first interval, each further one the next. A right answer after the last interval means the sentence is mastered and leaves the game. A shorter list covers the set faster.")}</p>
      <div class="grid2">
        <label class="f"><span>${tr("Luka w", "Gap in")}</span><select class="field" id="set-side"><option value="src">${tr("zdaniu (np. po francusku)", "the sentence (e.g. French)")}</option><option value="tgt">${tr("tłumaczeniu (np. po angielsku)", "the translation (e.g. English)")}</option></select></label>
        <label class="f"><span>${tr("Tłumaczenie", "Translation")}</span><select class="field" id="set-trans"><option value="always">${tr("widoczne od razu", "shown right away")}</option><option value="click">${tr("zasłonięte, odsłaniane stuknięciem", "hidden until tapped")}</option></select></label>
      </div>
      <label class="f"><span>${tr("Rodzajniki, zaimki, przyimki i inne słowa funkcyjne w luce", "Articles, pronouns, prepositions and other function words in the gap")}</span><select class="field" id="set-func"><option value="rare">${tr("rzadko (domyślnie)", "rarely (default)")}</option><option value="never">${tr("nigdy", "never")}</option><option value="normal">${tr("tak samo jak inne słowa", "like any other word")}</option></select></label>
      <label class="check"><input type="checkbox" id="set-speak" ${S.speak ? "checked" : ""}> ${tr("Czytaj zdanie na głos po odpowiedzi", "Read the sentence aloud after answering")}</label>
      <div class="row"><button class="btn primary" id="set-save" type="button">${tr("Zapisz ustawienia", "Save settings")}</button></div>
    </section>
    <section class="panel">
      <h2>${tr("Kopia zapasowa postępu", "Progress backup")}</h2>
      <p class="note">${tr("Postęp jest zapisany tylko w tej przeglądarce. Skopiuj go i przechowaj w pliku, żeby przenieść naukę na inny komputer albo nie stracić jej po wyczyszczeniu danych przeglądarki. Kopia obejmuje wszystkie talie.", "Progress is stored only in this browser. Copy it and keep it in a file to move to another device or to keep it safe if browser data is cleared. The backup covers all decks.")}</p>
      <div class="row"><button class="btn" id="bk-copy" type="button">${tr("Kopiuj postęp", "Copy progress")}</button>${APP() ? `<button class="btn" id="bk-share" type="button">${tr("Udostępnij lub zapisz kopię", "Share or save backup")}</button>` : ONLINE ? "" : `<button class="btn" id="bk-save" type="button">${tr("Zapisz kopię do pliku", "Save backup to file")}</button>`}</div>
      <div class="row"><button class="btn" id="bk-restore" type="button">${tr("Wczytaj z pola poniżej", "Restore from the box below")}</button><label class="btn" for="bk-file" style="cursor:pointer">${tr("Wczytaj kopię z pliku", "Restore from file")}</label><input type="file" id="bk-file" accept=".json,.txt,application/json,text/plain" hidden></div>
      <textarea class="field" id="bk-text" placeholder="${tr("Tu pojawi się kopia albo wklej tu zapisaną kopię", "The backup appears here, or paste a saved backup here")}"></textarea>
    </section>
  </div>`;
  $("#set-side").value = S.gapSide; $("#set-trans").value = S.showTrans; $("#set-func").value = S.funcWords;
  view().querySelectorAll("[data-ui]").forEach(b => b.onclick = () => { setUi(b.dataset.ui); renderSettings(); });
  $("#set-save").onclick = () => {
    const iv = $("#set-iv").value.split(/[,;\s]+/).map(Number).filter(n => n > 0 && Number.isFinite(n)).map(Math.round);
    if (!iv.length) { toast(tr("Podaj co najmniej jeden odstęp w dniach, np. 3, 30, 90.", "Enter at least one interval in days, e.g. 3, 30, 90.")); return; }
    S.sessionSize = Math.max(1, Math.min(100, +$("#set-size").value || 10));
    S.maxWords = Math.max(3, Math.min(60, +$("#set-max").value || 12));
    S.intervals = iv;
    const side = $("#set-side").value; const changed = side !== S.gapSide; S.gapSide = side;
    S.showTrans = $("#set-trans").value; S.speak = $("#set-speak").checked; S.funcWords = $("#set-func").value;
    saveSettings(); if (changed) setSide();
    toast(tr("Zapisano ustawienia.", "Settings saved.")); renderHome();
  };
  const backupText = async () => {
    const all = await DB.all("progress");
    const progress = all.map(saved => cleanProgress(saved.deckId, saved));
    return JSON.stringify({ app: "sentenced", v: 1, saved: new Date().toISOString(), progress });
  };
  const backupName = () => `sentenced-${tr("postep", "progress")}-${new Date().toISOString().slice(0, 10)}.json`;
  $("#bk-copy").onclick = async () => {
    const txt = await backupText();
    const ta = $("#bk-text"); ta.value = txt;
    if (APP() && APP().copy(txt)) { toast(tr("Skopiowano postęp do schowka.", "Progress copied to the clipboard.")); return; }
    try { await navigator.clipboard.writeText(txt); toast(tr("Skopiowano postęp do schowka.", "Progress copied to the clipboard.")); }
    catch (e) { ta.focus(); ta.select(); toast(tr("Zaznaczyłem kopię. Skopiuj ją skrótem Ctrl+C.", "Backup selected. Copy it with Ctrl+C.")); }
  };
  if ($("#bk-share")) $("#bk-share").onclick = async () => { APP().share(await backupText(), backupName()); };
  if ($("#bk-save")) $("#bk-save").onclick = async () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([await backupText()], { type: "application/json" }));
    a.download = backupName(); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $("#bk-file").onchange = async () => {
    const f = $("#bk-file").files[0]; if (!f) return;
    $("#bk-text").value = await f.text();
    $("#bk-restore").click();
  };
  $("#bk-restore").onclick = async () => {
    const button = $("#bk-restore");
    if (button.disabled) return;
    button.disabled = true;
    const activeId = deck.id;
    try {
      const data = JSON.parse($("#bk-text").value);
      if (!isBackup(data)) throw new Error("Invalid progress backup");
      // progress from a deck this device does not have (e.g. the same Tatoeba file loaded elsewhere) goes into the active deck
      const known = new Set([STARTER.id, activeId, ...(await DB.all("info")).map(i => i.id)]);
      const byDeck = new Map();
      for (const p of data.progress) {
        const target = known.has(p.deckId) ? p.deckId : activeId;
        if (!byDeck.has(target)) byDeck.set(target, []);
        byDeck.get(target).push(p);
      }
      const restored = await DB.restoreProgress(byDeck);
      if (restored.has(deck.id)) prog = restored.get(deck.id);
      toast(tr("Wczytano postęp.", "Progress restored."));
      if (button.isConnected) renderHome();
    } catch (e) {
      toast(tr("Nie udało się wczytać postępu. Sprawdź, czy kopia jest kompletna i pochodzi z Sentenced.", "Couldn't restore progress. Check that the Sentenced backup is complete."));
    } finally {
      button.disabled = false;
    }
  };
}

/* ---------------- keyboard ---------------- */
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && etymClose()) { e.preventDefault(); return; }
  if (e.target.closest && e.target.closest("#etym")) return;
  if (!sess || e.target.matches("input, textarea, select")) return;
  if (e.key === "0") { e.preventDefault(); knowCurrent(); }
  else if (!sess.answered && /^[1-4]$/.test(e.key)) { e.preventDefault(); answer(+e.key - 1); }
  else if (!sess.answered && e.key === "Enter" && $("#check") && !$("#check").disabled) { e.preventDefault(); checkTiles(); }
  else if (sess.answered && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); next(); }
});
document.addEventListener("click", e => {
  const w = e.target.closest(".w");
  if (w && w.dataset.w) etymOpen(w.dataset.w);
});
$("#etym-close").onclick = etymClose;
$("#etym-ctx").onclick = () => { const w = etymWord; etymClose(); if (sess && sess.results.length) { toast(tr("Sesja zakończona.", "Session ended.")); } renderContext(w); };
$("#go-home").onclick = renderHome;
$("#go-decks").onclick = renderDecks;
$("#go-settings").onclick = renderSettings;
// switch language in place: re-render whatever view is open (a running session stays as it is until the next question)
$("#go-lang").onclick = () => {
  setUi(EN() ? "pl" : "en");
  if (sess) return;
  ({ home: renderHome, decks: renderDecks, settings: renderSettings, context: () => renderContext(CTX ? CTX.word : "") }[curView] || renderHome)();
};

// Android back button: close the panel, leave a session, go back to the deck summary, then exit
window.appBack = () => {
  if (etymClose()) return true;
  if (sess) { $("#quit").click(); return true; }
  if (curView !== "home") { renderHome(); return true; }
  return false;
};

/* ---------------- boot ---------------- */
async function ensureBundled(force) {
  if (!BUNDLED || !DB.ok) return;
  if (await DB.get("info", BUNDLED.id)) return;
  let removed = false;
  try { removed = localStorage.getItem(bundledRemovalKey) === "removed"; } catch (e) {}
  if (removed && !force) return;
  view().innerHTML = `<div class="busy"><span class="spin"></span><span>${tr(`Przygotowuję talię startową (${esc(BUNDLED.name)}). Robię to tylko przy pierwszym uruchomieniu.`, `Preparing the starter deck (${esc(deckLabel(BUNDLED))}). This only happens on first launch.`)}</span></div>`;
  try {
    const response = await fetch(BUNDLED.file);
    if (!response.ok) throw new Error("Cannot load bundled deck");
    const d = await response.json();
    const { id, name, srcLang, tgtLang, attribution } = BUNDLED;
    const entry = withVocabulary({ ...d, id, srcLang, tgtLang });
    await DB.put("decks", entry);
    await DB.put("info", { id, name, count: d.src.length, srcLang, tgtLang, attribution, created: 0 });
    if (!S.active || S.active === STARTER.id) { S.active = BUNDLED.id; saveSettings(); }
  } catch (e) { toast(tr("Nie udało się przygotować talii startowej.", "Couldn't prepare the starter deck.")); }
}
(async () => {
  applyStatic();
  view().innerHTML = `<div class="busy"><span class="spin"></span><span>${tr("Otwieram talię…", "Opening the deck…")}</span></div>`;
  await DB.open();
  await ensureBundled();
  const first = S.active || (BUNDLED ? BUNDLED.id : STARTER.id);
  try { await loadDeck(first); } catch (e) { await loadDeck(STARTER.id); }
  renderHome();
})();
