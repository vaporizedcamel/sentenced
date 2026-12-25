"""Builds wordnet-fr.js for Sentenced from WOLF and WoNeF (French WordNets aligned to PWN 3.0).
Keeps only single-word literals attested in the Tatoeba deck, plus the hypernym skeleton above them.
Usage: python wn_build.py wolf.xml wonef.xml deck.json out.js"""
import sys, json, re, math
import xml.etree.ElementTree as ET
from collections import defaultdict, Counter

WOLF, WONEF, DECK, OUT = sys.argv[1:5]
deck = json.load(open(DECK, encoding="utf-8"))
voc = deck["vocab"]["src"]
count = {w: c for w, c, p in zip(voc["words"], voc["counts"], voc["proper"]) if not p}

syn = {}  # id -> dict
def load(path, primary):
    for _, el in ET.iterparse(path, events=("end",)):
        if el.tag != "SYNSET":
            continue
        sid = el.findtext("ID")
        pos = (el.findtext("POS") or "").strip()
        d = syn.get(sid)
        if d is None:
            d = syn[sid] = {"pos": pos, "score": {}, "wgt": {}, "h": [], "holo": [], "anto": [], "dom": []}
            for r in el.findall("ILR"):
                t, tgt = r.get("type"), (r.text or "").strip()
                if t in ("hypernym", "instance_hypernym"): d["h"].append(tgt)
                elif t in ("holo_part", "holo_member", "holo_portion"): d["holo"].append(tgt)
                elif t == "near_antonym": d["anto"].append(tgt)
                elif t == "category_domain": d["dom"].append(tgt)
        for lit in el.iter("LITERAL"):
            w = (lit.text or "").strip().lower()
            if not w or w.startswith("_empty") or " " in w or "_" in w:
                continue
            if count.get(w, 0) < 2:
                continue
            note = lit.get("lnote") or ""
            # confidence: hand-validated or multi-source literals only; machine guesses are dropped
            if primary:
                m = re.match(r"(\d+)/(\d+):", note)
                validated = ("ManVal" in note and "OK" in note) or "slowcrowdOK" in note
                score = 3 if validated else 2 if (m and int(m.group(2)) >= 2) else 0
                # sense weight: bilingual-dictionary evidence count (N in "N/M:") plus validation
                wgt = min(int(m.group(1)) if m else 0, 60) + (100 if validated else 0)
            else:
                score = 2 if ("monosemous" in note or "multiplesource" in note) else 0
                wgt = 5 if score else 0
            d["wgt"][w] = d["wgt"].get(w, 0) + wgt
            prev = d["score"].get(w, 0)
            d["score"][w] = max(prev, score) + (1 if prev and score else 0)
        el.clear()

load(WOLF, True)
load(WONEF, False)
for d in syn.values():
    d["lits"] = {w for w, sc in d["score"].items() if sc >= 2}

# keep synsets with attested literals and every ancestor/domain they point to
keep = set(s for s, d in syn.items() if d["lits"])
stack = list(keep)
while stack:
    s = stack.pop()
    for p in syn[s]["h"] + syn[s]["dom"]:
        if p in syn and p not in keep:
            keep.add(p); stack.append(p)
ids = {s: i for i, s in enumerate(sorted(keep))}
def enc(i):
    return format(i, "x")

S = {}
for s in keep:
    d = syn[s]
    rec = {}
    if d["lits"]: rec["l"] = sorted(d["lits"], key=lambda w: -count.get(w, 0))
    h = [enc(ids[x]) for x in d["h"] if x in ids]
    if h: rec["h"] = h
    o = [enc(ids[x]) for x in d["holo"] if x in ids]
    if o: rec["o"] = o
    a = [enc(ids[x]) for x in d["anto"] if x in ids]
    if a: rec["a"] = a
    m = [enc(ids[x]) for x in d["dom"] if x in ids]
    if m: rec["d"] = m
    rec["p"] = d["pos"][:1]
    S[enc(ids[s])] = rec

index = defaultdict(list)
rev = {enc(i): s for s, i in ids.items()}
for k, rec in S.items():
    for w in rec.get("l", []):
        index[w].append(k)
for w, ks in index.items():  # main sense first
    ks.sort(key=lambda k: -syn[rev[k]]["wgt"].get(w, 0))

# grammatical gender from determiners in the corpus (only for noun literals)
nouns = set(w for k, rec in S.items() if rec["p"] == "n" for w in rec.get("l", []))
M = Counter(); F = Counter()
det_m = {"le", "un", "ce", "cet", "mon", "ton", "son", "du", "au", "notre", "votre"}
det_f = {"la", "une", "cette", "ma", "ta", "sa"}
tok = re.compile(r"[a-zàâäçéèêëîïôöùûüÿœæ'-]+")
for s in deck["src"]:
    ws = tok.findall(s.lower())
    for a, b in zip(ws, ws[1:]):
        if b in nouns:
            if a in det_m: M[b] += 1
            elif a in det_f: F[b] += 1
gender = {}
for w in nouns:
    m, f = M[w], F[w]
    if m + f >= 2:
        if m >= 3 * f: gender[w] = "m"
        elif f >= 3 * m: gender[w] = "f"

data = {"syn": S, "idx": dict(index), "g": gender, "c": {w: count[w] for w in index}}
with open(OUT, "w", encoding="utf-8") as fh:
    fh.write("/* Kategorie z WOLF i WoNeF (francuskie WordNety), przycięte do słów z talii. */\nwindow.WN_FR = ")
    json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
    fh.write(";\n")
print("synsets", len(S), "lemmas", len(index), "gender", len(gender))
