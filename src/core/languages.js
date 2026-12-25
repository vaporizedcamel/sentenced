const LANGUAGE_PACKS = new Map();
const DEFAULT_LANGUAGE_PACK = Object.freeze({});

function languageCode(tag) {
  return /^([a-z]{2,8})(?=-|$)/i.exec(String(tag || "").trim())?.[1].toLowerCase() || "";
}

function registerLanguage(code, pack) {
  if (code !== languageCode(code) || !code) throw new Error(`Invalid language pack ID: ${code}`);
  if (LANGUAGE_PACKS.has(code)) throw new Error(`Duplicate language pack: ${code}`);
  LANGUAGE_PACKS.set(code, Object.freeze({ ...pack }));
}

function languagePack(tag) {
  return LANGUAGE_PACKS.get(languageCode(tag)) || DEFAULT_LANGUAGE_PACK;
}
