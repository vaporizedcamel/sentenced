# Sentenced

Sentenced turns bilingual sentences into gap and word-order exercises. Progress
is stored on the device. French has extra linguistic tools, while basic
practice works with a bilingual deck and no dictionaries.

Yes, it was vibe-coded, first in Opus 5.5, then polished in Sol 6.2. 
You can fork it as you wish, for non-commercial use.
It uses the mighty abundance of Tatoeban sentence treasure trove.

You can chuck a dollar if you like how I spend my time:
https://ko-fi.com/artykulynaukowe

## Screenshots

Android build preview.

| Demo deck | Gap exercise | Word-order exercise |
|---|---|---|
| <img src="docs/screenshots/deck.png" alt="Sentenced demo deck and exercise choices" width="240"> | <img src="docs/screenshots/gap.png" alt="A Spanish sentence with a gap and four choices" width="240"> | <img src="docs/screenshots/word-order.png" alt="Spanish word tiles in the word-order exercise" width="240"> |

## Run the demo

With Node.js 20 or newer:

```sh
node scripts/build.mjs
node --test
```

Open `dist/web/index.html` in a browser. The default deck has 30 original
Spanish–English sentence pairs. Change **Settings → Gap in** to practise the
other side. The built-in deck and basic exercises need no network connection.
Dictionary previews may contact Wiktionary.

## Import from Tatoeba

Open [Tatoeba Downloads](https://tatoeba.org/en/downloads) and choose
**Sentence pairs**. Pick the language you want to practise and the translation
language, then download the TSV file. In Sentenced, go to **Decks → Choose
file**, select the TSV, and click **Save and study**.

## Add a deck

1. Copy `decks/es-en-demo.json` and give the copy a unique `id`.
2. Set `srcLang` and `tgtLang` to language tags, such as `it-IT` and `en-US`.
   Set `sentences` to the TSV filename relative to the manifest. Use UTF-8, no
   header, and one pair per line with a tab between the sentence and translation.
   The four-column Tatoeba export is also supported.
3. Set `starterDeck` in `sentenced.config.json` to the new manifest and rebuild.

The app also imports TSV files from the **Decks** screen. Set or confirm both
language codes during import, especially if they cannot be inferred from the filename. A deck
with too few recurring words can still work for word order while offering few
gap questions. Include several short sentences that reuse words in different
contexts.

## Add language rules

The files in `languages/` register optional rules by primary language code.
For example, `es.js` lists function words and `fr.js` also handles elisions
such as `l’école`. A new `.js` file in that folder is picked up on the next
build. The deck format and the language of the app interface are independent.

```js
registerLanguage("it", {
  functionWords: new Set(["il", "lo", "la", "di", "a", "e"])
});
```

Edit the existing file if the language is already registered. Other optional
fields are `elisions`, `formSuffixes`, `formGroups`, `irregular`,
`lemmaCandidates(word)`, `auxiliaries`, and `tokenizer(sentence)`. A custom
tokenizer returns `{ text, start, end }` for each token, with offsets matching
JavaScript string indices and `end` exclusive. Increment `tokenizerVersion`
(initially 1 for a language with custom segmentation) when changing token
boundaries so cached vocabularies are rebuilt. Start with `es.js` for the
smallest example and `fr.js` for a fuller one. The default word-order exercise
uses whitespace-delimited words. Languages that need different segmentation
may also need a change to that exercise.

- `src/core/` contains the language registry, tokenizer, TSV reader and
  vocabulary builder. The browser and `scripts/mkdeck.mjs` share them.
- `src/app.js` contains the exercise, scheduling, storage and UI logic.
- `src/app.html` contains the interface and styles.
- `android/` contains the native WebView wrapper and icons.

## Optional French data and existing decks

Keep local assets in the ignored `local-data/` folder. Build with
`node scripts/build.mjs sentenced.local.json` to use a private configuration:

```json
{
  "starterDeck": "local-data/sample.deck.json",
  "bundledDeck": "local-data/fra-eng.deck.json",
  "frenchResources": {
    "wordnet": "local-data/wordnet-fr.js",
    "framenet": "local-data/framenet-fr.js",
    "etymology": "local-data/etymologia-offline.js"
  }
}
```

All three dictionary entries are optional. Categories and Frames are shown on
the French side only, when the corresponding data is loaded. These two modes
still use the existing French-specific logic. The public demo does not include
the dictionaries or the Tatoeba corpus. Review [DATA_SOURCES.md](DATA_SOURCES.md)
before redistributing a build that includes third-party data.

`starterDeck` is embedded in both versions. `bundledDeck` is optional and is
packaged as a separate asset only on Android. A deck manifest can point to TSV,
legacy sample JSON rows `[id, source, translation]`, or a prebuilt JSON deck
with `keys`, `src` and `tgt` arrays. To keep existing progress for a French
edition of Sentenced, keep its original deck IDs (`sample` and `fra-eng`) and
sentence keys. Backups keep the same format. Export progress before switching
builds, since browser storage depends on the page origin and Android storage
depends on the installed app.

```sh
node scripts/mkdeck.mjs input.tsv local-data/deck.json fr-FR en-US
```

## Android

The default build creates `dist/android/assets/www/index.html`. For a test APK,
install JDK 21, Android SDK Platform 34 and Build Tools 36.0.0. Set
`ANDROID_HOME` and run `node scripts/build-android.mjs`. The output is
`dist/android/apk/Sentenced-debug.apk` and uses a locally generated debug key.
It cannot update an app signed with a different key. Use a separate package ID
for a fork that should install alongside Sentenced.

## License

The Sentenced code and the original demo are available under the
[PolyForm Noncommercial License 1.0.0](LICENSE). You can use, modify, and
distribute forks under its terms. Keep the [required notice](NOTICE) with
redistributed copies. See [Data and credits](DATA_SOURCES.md) for third-party
data and its separate terms.
