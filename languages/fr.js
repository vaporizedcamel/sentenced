(() => {
const irregular = Object.create(null);
[["être", "est es suis sommes êtes sont était étais étaient étions été sera serai seras serons serez seront serait serais fut furent soit soient sois"],
 ["avoir", "a ai as avons avez ont avait avais avaient eu eue eus aura aurai auras aurons aurez auront aurait aurais eut aie ait aient"],
 ["aller", "vais va vas allons allez vont allé allée allés allait allais ira irai iras irons irez iront irait irais aille aillent"],
 ["faire", "fait fais faites font faisait faisais faisons fera ferai ferait ferais fasse fassent faite faits"],
 ["dire", "dit dis disons dites disent disait disais dira dirai dirait dise dite dits"],
 ["pouvoir", "peux peut pouvons pouvez peuvent pu pouvait pouvais pourrait pourrais pourra pourrai puisse puissent"],
 ["vouloir", "veux veut voulons voulez veulent voulu voulait voulais voudrait voudrais voudra voudrai veuille"],
 ["savoir", "sais sait savons savez savent su savait savais saura saurai saurait saurais sache sachez"],
 ["devoir", "dois doit devons devez doivent dû due devait devais devrait devrais devra devrai doive"],
 ["voir", "vois voit voyons voyez voient vu vue vus vues voyait voyais verra verrai verrait vit"],
 ["prendre", "prends prend prenons prenez prennent pris prise prenait prenais prendra prendrai prenne"],
 ["venir", "viens vient venons venez viennent venu venue venus venait venais viendra viendrai viendrait vienne vint"],
 ["mettre", "mets met mettons mettez mettent mis mise mettait mettra"],
 ["tenir", "tiens tient tenons tenez tiennent tenu tenait tiendra"],
 ["croire", "crois croit croyons croyez croient cru croyait"],
 ["boire", "bois boit buvons buvez boivent bu buvait"],
 ["écrire", "écris écrit écrivons écrivez écrivent écrivait"],
 ["lire", "lis lit lisons lisez lisent lu lisait"],
 ["vivre", "vis vit vivons vivez vivent vécu vivait"],
 ["connaître", "connais connaît connaissons connaissez connaissent connu connaissait"],
 ["naître", "né née nés nées naît naquit"], ["mourir", "meurs meurt mort morte meurent mourut"],
 ["ouvrir", "ouvre ouvert ouverte ouvrait"], ["partir", "pars part partons partez partent parti partie partait"],
 ["sortir", "sors sort sortons sortez sortent sorti sortie sortait"], ["dormir", "dors dort dormons dormez dorment dormi"],
 ["falloir", "faut fallait faudra faudrait fallu"], ["pleuvoir", "pleut plu pleuvait"],
 ["œil", "yeux"], ["beau", "belle belles beaux bel"], ["nouveau", "nouvelle nouvelles nouveaux nouvel"], ["vieux", "vieille vieilles vieil"],
 ["fou", "folle folles fous fol"], ["mou", "molle"], ["blanc", "blanche blanches"], ["frais", "fraîche"], ["long", "longue longues"],
 ["le", "la les l"], ["un", "une"], ["ce", "cet cette ces"], ["mon", "ma mes"], ["ton", "ta tes"], ["son", "sa ses"]
].forEach(([lem, forms]) => forms.split(" ").forEach(f => irregular[f] = lem));
function frenchLemmaCandidates(w) {
  const c = [w];
  if (irregular[w]) c.push(irregular[w]);
  const add = (re, rep) => { if (re.test(w)) c.push(w.replace(re, rep)); };
  add(/s$/, ""); add(/x$/, ""); add(/aux$/, "al"); add(/es$/, ""); add(/e$/, ""); add(/es$/, "e");
  add(/euses?$/, "eux"); add(/ives?$/, "if"); add(/ères?$/, "er"); add(/elles?$/, "el"); add(/ennes?$/, "en"); add(/ettes?$/, "et");
  add(/(issons|issez|issent|issait|issais|issaient|issant|is|it)$/, "ir");
  const verb = /(erions|eriez|eraient|erais|erait|erons|erez|eront|era|erai|eras|aient|ions|iez|ais|ait|ant|ons|ez|ent|ées|és|ée|é|es|e)$/;
  if (verb.test(w)) { const st = w.replace(verb, ""); if (st.length > 1) c.push(st + "er", st + "ir", st + "re", st + "oir"); }
  if (/ge(ons|ait|ais|aient|ant)$/.test(w)) c.push(w.replace(/ge(ons|ait|ais|aient|ant)$/, "ger"));
  // stem alternations: achète → acheter, appelle → appeler, jette → jeter, paie → payer
  const m = w.match(/^(.*)è([^aeiouyè]+)(e|es|ent|era|erai|erait|eras|erons|erez|eront)$/); if (m) c.push(m[1] + "e" + m[2] + "er");
  const m2 = w.match(/^(.*)(ll|tt)(e|es|ent|era|erai|erait|eras|erons|erez|eront)$/); if (m2) c.push(m2[1] + m2[2][0] + "er");
  const m3 = w.match(/^(.*)i(e|es|ent|era|erait)$/); if (m3) c.push(m3[1] + "yer");
  if (/ç(ons|ait|ais|aient|ant)$/.test(w)) c.push(w.replace(/ç(ons|ait|ais|aient|ant)$/, "cer"));
  return [...new Set(c)];
}

registerLanguage("fr", {
  functionWords: new Set("le la les l un une des du de d au aux ce cet cette ces ça cela ceci mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs je j tu il elle on nous vous ils elles me m te t se s moi toi lui eux soi y en que qu qui quoi dont où à dans par pour sur sous avec sans chez vers entre et ou mais donc or ni car ne n pas si comme quand lorsque puisque est a ai as ont avons avez suis es sommes êtes sont".split(" ")),
  formSuffixes: new Set(["", "s", "x", "e", "es", "er", "ez", "ons", "ent", "ais", "ait", "aient", "ions", "iez", "é", "ée", "és", "ées", "ai", "as", "a", "âmes", "âtes", "èrent", "erai", "eras", "era", "erons", "erez", "eront", "erais", "erait", "eraient", "ant", "i", "ie", "is", "it", "ies", "ir", "irent", "issons", "issez", "issent", "issait", "issais", "issaient", "issant", "isse", "u", "ue", "us", "ues", "re", "rai", "ras", "ra", "rons", "rez", "ront", "rais", "rait", "raient", "eur", "euse", "euses", "eux", "ive", "ives", "if", "ifs", "al", "aux", "ale", "ales", "elle", "elles", "el", "els", "enne", "ennes", "ette", "ettes", "ère", "ères", "ien", "iens", "ienne", "iennes"]),
  formGroups: [["le", "la", "les"], ["un", "une", "des"], ["du", "au", "aux", "des"], ["ce", "cet", "cette", "ces"],
       ["mon", "ma", "mes", "ton", "ta", "tes", "son", "sa", "ses", "notre", "nos", "votre", "vos", "leur", "leurs"],
       ["je", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles"], ["qui", "que", "dont", "où", "quoi"],
       ["ce", "celui", "celle", "ceux", "celles"], ["quel", "quelle", "quels", "quelles"], ["tout", "toute", "tous", "toutes"]],
  elisions: new Set(["l", "d", "j", "m", "n", "s", "t", "c", "qu", "lorsqu", "puisqu", "jusqu", "quoiqu"]),
  irregular,
  lemmaCandidates: frenchLemmaCandidates,
  auxiliaries: new Set(["être", "avoir", "aller", "pouvoir", "vouloir", "devoir", "faire", "falloir"])
});
})();
