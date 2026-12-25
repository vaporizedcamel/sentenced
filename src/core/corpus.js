const WORD_RE = /[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu;
function tokenize(sentence, lang) {
  const { tokenizer, elisions } = languagePack(lang);
  if (tokenizer) return tokenizer(sentence);
  const result = [];
  for (const match of sentence.matchAll(WORD_RE)) {
    let text = match[0];
    let start = match.index;
    if (elisions) {
      let cut = text.search(/['’]/);
      while (cut >= 0 && elisions.has(text.slice(0, cut).toLowerCase())) {
        start += cut + 1;
        text = text.slice(cut + 1);
        cut = text.search(/['’]/);
      }
    }
    result.push({ text, start, end: start + text.length });
  }
  return result;
}

function buildVocab(sentences, lang) {
  const cnt = new Map(), cap = new Map(), non = new Map();
  let total = 0;
  for (const s of sentences) {
    const tk = tokenize(s, lang);
    for (let j = 0; j < tk.length; j++) {
      const w = tk[j].text, lw = w.toLowerCase();
      cnt.set(lw, (cnt.get(lw) || 0) + 1); total++;
      if (j > 0) { non.set(lw, (non.get(lw) || 0) + 1); if (w[0] !== lw[0]) cap.set(lw, (cap.get(lw) || 0) + 1); }
    }
  }
  const words = [...cnt.keys()].sort((a, b) => cnt.get(b) - cnt.get(a));
  return {
    words, total,
    counts: words.map(w => cnt.get(w)),
    // 1 = mostly written with a capital letter mid-sentence, i.e. a name (Tom, Paris) — never gapped or offered
    proper: words.map(w => { const n = non.get(w) || 0; return n >= 2 && (cap.get(w) || 0) / n > 0.5 ? 1 : 0; })
  };
}

function vocabularyKey(srcLang, tgtLang) {
  const key = tag => {
    const pack = languagePack(tag);
    const version = pack.tokenizerVersion ?? (pack.tokenizer || pack.elisions ? 1 : 0);
    return `${languageCode(tag)}@${version}`;
  };
  return `1:${key(srcLang)}:${key(tgtLang)}`;
}

function withVocabulary(deck) {
  const vocabKey = vocabularyKey(deck.srcLang, deck.tgtLang);
  if (deck.vocab && deck.vocabKey === vocabKey) return deck;
  const vocab = {
    src: buildVocab(deck.src, deck.srcLang),
    tgt: buildVocab(deck.tgt.map(text => text.split("\n")[0]), deck.tgtLang)
  };
  return { ...deck, vocab, vocabKey };
}

function parseText(text) {
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  const lines = text.split(/\r?\n/);
  const map = new Map(), keys = [], src = [], tgt = [];
  let fmt = 0;
  for (const line of lines) {
    if (!line.trim()) continue;
    const c = line.split("\t");
    if (!fmt) fmt = (c.length >= 4 && /^\d+$/.test(c[0]) && /^\d+$/.test(c[2])) ? 4 : (c.length >= 2 ? 2 : 0);
    let k, s, t;
    if (fmt === 4) { if (c.length < 4) continue; k = c[0]; s = c[1]; t = c[3]; }
    else if (fmt === 2) { if (c.length < 2) continue; s = c[0]; t = c[1]; }
    else continue;
    s = s.trim().normalize("NFC"); t = t.trim().normalize("NFC");
    if (!s || !t) continue;
    if (fmt === 2) k = s;
    let i = map.get(k);
    if (i === undefined) { i = src.length; map.set(k, i); keys.push(k); src.push(s); tgt.push(t); }
    else if (!tgt[i].split("\n").includes(t)) tgt[i] += "\n" + t;
  }
  return { keys, src, tgt, fmt };
}
