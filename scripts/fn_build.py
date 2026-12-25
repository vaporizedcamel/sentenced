"""Builds framenet-fr.js for Sentenced from the ASFALDA French FrameNet (folder french-framenet-main).
Usage: python fn_build.py french-framenet-main deck.json out.js"""
import sys, os, re, json, glob, html
import xml.etree.ElementTree as ET

ROOT, DECK, OUT = sys.argv[1:4]
NS = "{http://framenet.icsi.berkeley.edu}"
deck = json.load(open(DECK, encoding="utf-8"))
voc = deck["vocab"]["src"]
count = dict(zip(voc["words"], voc["counts"]))

PL = {
 "Adducing": "Przytaczanie", "Appointing": "Mianowanie", "Be_in_agreement_on_action": "Uzgodnienie działania",
 "Be_in_agreement_on_assessment": "Zgodność ocen", "Bragging": "Przechwalanie się", "Carry_goods": "Mieć w ofercie",
 "Categorization": "Kategoryzowanie", "Causation": "Powodowanie", "Coming_to_believe": "Dochodzenie do przekonania",
 "Commerce_buy": "Kupowanie", "Commerce_collect": "Pobieranie opłat", "Commerce_goods-transfer": "Przekazanie towaru",
 "Commerce_money-transfer": "Przekazanie pieniędzy", "Commerce_pay": "Płacenie", "Commerce_sell": "Sprzedawanie",
 "Communication_response": "Odpowiadanie", "Complaining": "Narzekanie", "Convey_importance": "Podkreślanie wagi",
 "Earnings_and_losses": "Zyski i straty", "Evidence": "Świadczenie o czymś", "Evoking": "Przywoływanie skojarzeń",
 "Explaining_the_facts": "Wyjaśnianie faktów", "Exporting": "Eksport",
 "FR_Agree_or_refuse_to_act_in_favor_of": "Zgoda lub odmowa na rzecz kogoś", "FR_Agree_or_refuse_to_act": "Zgoda lub odmowa działania",
 "FR_Attempt_suasion.legitimacy": "Przekonywanie o słuszności", "FR_Attempt_suasion.to_do": "Namawianie do działania",
 "FR_Attempt_suasion.veracity": "Przekonywanie o prawdzie", "FR_Attempt_suasion": "Perswazja",
 "FR_Attempt_supported_suasion": "Perswazja z argumentami", "FR_Attributed_information": "Informacja przypisana źródłu",
 "FR_Attributing_cause": "Przypisywanie przyczyny", "FR_Awareness-Certainty-Opinion": "Wiedza, pewność, opinia",
 "FR_Be_in_agreement": "Bycie w zgodzie", "FR_Becoming_aware": "Uświadamianie sobie", "FR_Being_in_favor_of": "Bycie za czymś",
 "FR_Being_named": "Nazywanie się", "FR_Cause_earning": "Przynoszenie dochodu", "FR_Cause_enunciation": "Wskazywanie przyczyny",
 "FR_Cause_to_start-Launch_process": "Zapoczątkowanie", "FR_Chatting-Discussion": "Rozmowa, dyskusja",
 "FR_Cognizer_affecting.legitimacy": "Wpływ na ocenę słuszności", "FR_Cognizer_affecting.to_do": "Wpływ na decyzję",
 "FR_Cognizer_affecting.veracity": "Wpływ na przekonanie", "FR_Cognizer_affecting": "Wpływanie na czyjeś myślenie",
 "FR_Commerce_scenario": "Scenariusz handlowy", "FR_Commercial_transaction": "Transakcja handlowa",
 "FR_Commitment.to_do": "Zobowiązanie do działania", "FR_Commitment.veracity": "Zapewnianie o prawdzie", "FR_Commitment": "Zobowiązanie",
 "FR_Contacting": "Kontaktowanie się", "FR_Contingency-Objective_influence": "Zależność, wpływ", "FR_Deciding": "Decydowanie",
 "FR_Deserving": "Zasługiwanie", "FR_Encoding": "Ujmowanie w słowa", "FR_Expectation": "Oczekiwanie",
 "FR_Expressing_decision": "Ogłaszanie decyzji", "FR_Expressing_side": "Opowiadanie się po stronie", "FR_Expressing_stance": "Wyrażanie stanowiska",
 "FR_Expressing_truth_of_proposition": "Stwierdzanie prawdziwości", "FR_Getting_money": "Otrzymywanie pieniędzy",
 "FR_Giving_money": "Dawanie pieniędzy", "FR_Grant_permission-Permitting": "Pozwalanie", "FR_Hail": "Pozdrawianie, wołanie",
 "FR_Having_commercial_agreement": "Umowa handlowa", "FR_Influence_of_event_on_cognizer-Subjective_influence": "Wpływ zdarzenia na kogoś",
 "FR_Insult": "Obrażanie", "FR_Judgment_communication_no_reason": "Wypowiedziana ocena (bez powodu)",
 "FR_Judgment_communication": "Wypowiedziana ocena", "FR_Justifying": "Usprawiedliwianie",
 "FR_Make_agreement_on_assessment": "Dochodzenie do zgodnej oceny", "FR_Make_agreement": "Zawieranie porozumienia",
 "FR_Making_speech": "Wygłaszanie przemówienia", "FR_Means_for_purpose": "Środek do celu",
 "FR_Memory-Remembering_experience-Remembering_information": "Pamiętanie", "FR_Personal_stance": "Osobiste stanowisko",
 "FR_Proving": "Dowodzenie", "FR_Purpose": "Cel", "FR_Questioning_oneself": "Zastanawianie się", "FR_Quoting": "Cytowanie",
 "FR_Reason": "Powód", "FR_Reimbursement": "Zwrot kosztów", "FR_Reliance_on_expectation": "Liczenie na coś",
 "FR_Remembering": "Przypominanie sobie", "FR_Renunciation": "Rezygnacja", "FR_Request": "Prośba, żądanie",
 "FR_Speak_on_topic": "Mówienie na temat", "FR_Spending": "Wydawanie pieniędzy", "FR_Statement-manner-noise": "Mówienie (sposób, głos)",
 "FR_Support_verb": "Czasownik wspierający", "FR_Taking_sides": "Opowiadanie się za lub przeciw", "FR_Telling": "Mówienie komuś",
 "Importing": "Import", "Judgment_direct_address": "Ocena wprost do kogoś", "Judgment": "Ocenianie",
 "Make_agreement_on_action": "Uzgadnianie działania", "Make_possible_to_do": "Umożliwianie", "Name_conferral": "Nadawanie imienia",
 "Other_sense": "Inne znaczenie", "Predicting": "Przewidywanie", "Prevarication": "Kłamanie, kręcenie", "Preventing": "Zapobieganie",
 "Quarreling": "Kłótnia", "Questioning": "Pytanie", "Ratification": "Zatwierdzanie", "Reading_aloud": "Czytanie na głos",
 "Referring_by_name": "Nazywanie", "Regard": "Poważanie", "Religious_belief": "Wiara religijna", "Remembering_to_do": "Pamiętanie o zrobieniu",
 "Renting_out": "Wynajmowanie komuś", "Renting": "Wynajmowanie od kogoś", "Repayment": "Spłata", "Respond_to_proposal": "Odpowiedź na propozycję",
 "Response": "Reakcja", "Reveal_secret": "Wyjawianie tajemnicy", "Spelling_and_pronouncing": "Literowanie i wymowa",
 "Successfully_communicate_message": "Skuteczne przekazanie", "Summarizing": "Streszczanie", "Text_creation": "Tworzenie tekstu",
 "Willingness": "Gotowość",
}
SKIP = {"Other_sense", "FR_Support_verb"}

def clean_def(raw):
    t = html.unescape(raw or "")
    t = re.sub(r"<asf>.*?</asf>.*", "", t, flags=re.S)       # drop the ASFALDA editorial comment
    t = re.sub(r"<ex>.*?</ex>", "", t, flags=re.S)
    t = re.sub(r"<[^>]+>", "", t)
    t = re.sub(r"\s+", " ", t).strip()
    sents = re.split(r"(?<=[.!?])\s+", t)
    out = ""
    for s in sents:
        if len(out) + len(s) > 320: break
        out += (" " if out else "") + s
    return out or t[:320]

frames = {}
for path in sorted(glob.glob(os.path.join(ROOT, "frame", "*.xml"))):
    root = ET.parse(path).getroot()
    name = root.get("name")
    f = {"pl": PL.get(name, name), "dom": root.get("domains") or "", "def": clean_def(root.findtext(NS + "definition")),
         "core": [], "rel": {}, "lus": []}
    for fe in root.findall(NS + "FE"):
        if fe.get("coreType") in ("Core", "Core-Unexpressed"):
            f["core"].append(fe.get("name"))
    for rel in root.findall(NS + "frameRelation"):
        rs = [r.text for r in rel.findall(NS + "relatedFrame") if r.text]
        if rs: f["rel"][rel.get("type")] = rs
    for lu in root.findall(NS + "lexUnit"):
        nm = lu.get("name") or ""
        if "." not in nm: continue
        lem, pos = nm.rsplit(".", 1)
        lem, pos = lem.strip(), pos.strip()
        if " " in lem: continue
        f["lus"].append([lem, pos, int(lu.get("nbocc") or 0)])
    frames[name] = f

# per lemma and frame: how often annotators chose that frame (ASFALDA corpus); share of "other sense"
ann, other = {}, {}
for lc in ET.parse(os.path.join(ROOT, "asfalda_lexicon_from_annotations.bylemma.xml")).getroot().iter("LEMMACAT"):
    lem = lc.get("name").rsplit(".", 1)[0]
    other[lem] = float(lc.get("ratio_other_sense") or 0)
    for lu in lc.iter("LU"):
        ann[(lem, lu.get("frame"))] = int(lu.get("annotated_occ") or 0)

# lemma -> frames, most often annotated frame first; keep lemmas present in the Tatoeba deck
idx = {}
for name, f in frames.items():
    if name in SKIP: continue
    for lem, pos, n in f["lus"]:
        if count.get(lem, 0) < 1 and pos != "v":
            continue
        idx.setdefault(lem, []).append([name, pos, ann.get((lem, name), 0)])
for lem in idx:
    idx[lem].sort(key=lambda x: -x[2])
# drop LUs that are not attested at all in the deck (verbs: infinitive or any form starting with the stem)
words = sorted(count)
import bisect
def attested(lem, pos):
    if count.get(lem): return True
    if pos == "v" and len(lem) > 4:
        stem = lem[:-2]
        i = bisect.bisect_left(words, stem)
        return i < len(words) and words[i].startswith(stem)
    return False
idx = {l: v for l, v in idx.items() if any(attested(l, p) for _, p, _ in v)}
for f in frames.values():
    f["lus"] = [x for x in f["lus"] if x[0] in idx]

risky = sorted(l for l in idx if other.get(l, 0) > 0.6)
data = {"frames": frames, "idx": idx, "risky": risky, "dom": {"Causality": "Przyczynowość", "Cognitive_positions": "Postawy poznawcze",
        "Verbal_communication": "Komunikacja werbalna", "Commercial_transactions": "Transakcje handlowe", "Other": "Inne", "Support_verbs": "Czasowniki wspierające"}}
with open(OUT, "w", encoding="utf-8") as fh:
    fh.write("/* Ramy z ASFALDA French FrameNet, przycięte do słów z talii. */\nwindow.FN_FR = ")
    json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
    fh.write(";\n")
print("frames", len(frames), "lemmas", len(idx))
