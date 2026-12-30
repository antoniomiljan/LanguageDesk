# Architecture

LanguageDesk shows a language study page on the Windows desktop, in place of the wallpaper and beneath all
windows. It consists of three loosely coupled components:

- **Desks**: one web page per language, containing the whole study method, scheduling, speech checks and progress.
- **LanguageDesk.exe**: a tray program that places a desk page on the desktop and removes it.
- **Setup.exe**: installs, updates and removes the files, split into parts so that each language is optional.

## Map

- `LanguageDesk/app/`: the desks as shipped. Each language has a page (`de.html`) and a folder (`de/`); shared code
  is in `shared/`, of which `core.js` is the entry point.
- `src/LanguageDesk/`, `src/Setup/`: the two programs.
- `data/`: word-list builders. `tests/`: tests. `build/`: packaging and release.

## The desks

Desks are plain HTML and scripts with no build step; the repository files are the shipped files. `core.js`
provides what every desk uses: FSRS scheduling, the study day, speech synthesis and recognition, pitch tracking,
and the exercise widgets. Each language implements its method on top.

Alphabetic languages share most of their method (sounds, words in frequency order, inflection drills, sentence
building), so German, Norwegian, Spanish and French are profiles of a common desk, `alpha.js`. A profile describes
the language (sounds, articles, forms, speech judging) and the common desk provides the rest. Spanish and French
judge speech with `LD.alpha.speech`, given their spelling and sound rules, articles and small words; German and
Norwegian have their own, and German's adds forced scoring. Chinese and Japanese need a different method (tones,
characters, readings) and are written directly on `core.js`; a common base for them is deferred until another
language with similar needs is added.

Word lists are generated data. `data/` builds them reproducibly from open sources pinned by checksum (Wiktionary,
Tatoeba, CC-CEDICT, frequency lists). As on the desk side, alphabetic languages share one pipeline
(`data/alpha.py`), with each language a profile in `data/build-<code>.py`; Spanish and French build on `Romance`,
which handles lower-case nouns that carry a gender in their headword. Word lists are not in git because they are
large and reproducible; the same applies to the offline speech model. Both are distributed as a release asset
pinned in `data/data.txt`.

A desk page has no channel to the program. It receives only its URL, with two query parameters: `whisper=1` when
the offline speech check is installed, and `wall=` for the background picture. Desks therefore run in any browser,
which the tests rely on: they open the pages from disk in headless Chromium.

## The programs

The desk window is parented to the desktop layer, so all windows stay above it, and renders with WebView2, which
ships with Windows; no browser engine is bundled. LanguageDesk.exe serves the install folder to the page under
`https://languagedesk.example/` (a reserved domain), rejects paths outside the folder, and sets the COOP/COEP
headers that make the page cross-origin isolated, which multithreaded WebAssembly in the speech check requires.

Setup targets .NET Framework 4.8 because it is present on every supported Windows and Setup must run before
anything is installed. LanguageDesk.exe is self-contained; its .NET runtime is one of the install parts. Each
release publishes `packs.json`, listing every part with its size and SHA-256. Setup downloads only changed parts,
rejects any file that does not match, and records the files each part installed (`install.json`) so that updates
remove files a part no longer contains.

Network use is limited to Setup's downloads, a daily read of the latest `packs.json`, Microsoft's online voices when
Windows has no voice for the language, and Microsoft's online speech recognition when selected.

## Invariants

- **Page URLs are stable.** Progress is stored in local storage, which is keyed by origin, and each desk's state is
  under `ld-<code>`. Changing the host or a page's location would orphan existing progress. Files loaded by the
  pages can be moved freely.
- **Progress is keyed by word, not list position.** Rebuilt word lists keep existing progress; entries for words
  no longer in the list are preserved.
- **The program folder contains only installed files.** User data (settings, progress, pictures) lives in
  `%LOCALAPPDATA%\LanguageDesk` and is never touched by updates or reinstalls.
- **Public builds contain no personal or test files.** `build/package-public.sh` fails if wallpapers, presets or
  development files are present.
- **Installed files are verified.** Setup installs nothing whose SHA-256 differs from the release manifest.
