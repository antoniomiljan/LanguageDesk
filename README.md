# LanguageDesk

Language study desks for Windows that sit on your desktop like a live wallpaper. Every window and the taskbar
stay on top of the desk; press **Win+Alt+P**, pick a language, and study a few minutes whenever you look at your
desktop. Everything runs on your PC, including the check of your pronunciation.

![Choosing a desk](docs/screenshots/picker.jpg)

<table>
  <tr>
    <td><img src="docs/screenshots/chinese.jpg" alt="Chinese desk"><br><b>Chinese</b></td>
    <td><img src="docs/screenshots/norwegian.jpg" alt="Norwegian desk"><br><b>Norwegian</b></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/german.jpg" alt="German desk"><br><b>German</b></td>
    <td><img src="docs/screenshots/japanese.jpg" alt="Japanese desk"><br><b>Japanese</b></td>
  </tr>
</table>

## Languages

| Language | What it covers |
|---|---|
| Chinese | HSK 3.0, about 10,800 words; the four tones with your own pitch drawn over the target, pinyin, writing characters stroke by stroke |
| Norwegian (Bokmål) | the 8,000 most used words, A1 to C1; en / ei / et, word forms, word melody |
| German | the 8,000 most used words, A1 to C1; der / die / das, plurals, cases, verb forms |
| Spanish | the 8,000 most used words, A1 to C1; el / la, verbs in four tenses, adjective agreement |
| French | the 8,000 most used words, A1 to C1; le / la, the passé composé with avoir or être, nasal vowels and liaison |
| Japanese | A kana course for beginners, then JLPT N5 to N1, about 8,000 words; kanji, writing |

Each language is its own small download: Setup installs only the ones you pick.

## What it does

- **Starts where you are.** Pick your level, or let a short test find it; the words below it count as known, and a
  few quick checks a day catch any gaps.
- **Words in the order people use them.** Each one is heard, read, said and used in sentences. Reviews are
  scheduled with FSRS, so a word comes back just before you'd forget it.
- **Speaking check, offline.** With the speech pack the desk listens and checks what you said with Whisper,
  running on your PC. Without it, you compare your recording with the native voice yourself.
- **Windows' own voices.** They read every word and sentence, offline; LanguageDesk offers to install missing ones.
- **Grammar, reading, listening, dictation and shadowing.** All with sentences built from words you've already met.

## Install

1. Download `Setup.exe` from the [latest release](https://github.com/antoniomiljan/LanguageDesk/releases/latest)
   and run it. It installs for your Windows user, with no administrator rights, and downloads only the languages
   you pick. Or unzip `LanguageDesk-full.zip` anywhere and run `LanguageDesk.exe`.
2. LanguageDesk runs in the tray. **Win+Alt+P** (or a click on the tray icon) picks a desk; **Stop studying** gives
   you your normal desktop back.

The program isn't signed yet, so you may see two warnings the first time:

- **Edge** may say "Setup.exe isn't commonly downloaded". In its downloads list, point at Setup.exe and click
  **…**, then **Keep**; in the box that opens, click the arrow on **Delete**, then **Keep anyway**.
- **Windows** may then say "Windows protected your PC" when you run it: **More info → Run anyway**.

Each release lists the SHA-256 of every file in `SHA256SUMS.txt`, and Setup verifies each download against it.

It needs Windows 10 (version 1903 or newer) or Windows 11, 64-bit, with Microsoft Edge WebView2, which both
already include. LanguageDesk brings its own .NET runtime.

## Privacy

Your progress, settings and recordings stay on your PC (`%LOCALAPPDATA%\LanguageDesk`), and the speaking check
runs offline. LanguageDesk goes online only for:

- Setup's downloads of the parts you pick, from this project's GitHub releases;
- the update check, which reads one small file from the releases once a day (turn it off with **Check for
  updates** in the tray menu);
- Microsoft's online voices, used only when Windows has no voice installed for the language;
- Microsoft's online speech recognition, used only if you select it in the desk's settings.

## Code signing policy

The programs are not yet code-signed, so Windows warns before running them (see [Install](#install)). Signing
through [SignPath Foundation](https://signpath.org) is planned. Once it is in place, only `LanguageDesk.exe`,
`LanguageDesk.dll` and `Setup.exe` will be signed, built from this repository by
[GitHub Actions](.github/workflows/release.yml), with each release's signing approved manually.

- Committers and reviewers: [antoniomiljan](https://github.com/antoniomiljan)
- Approvers: [antoniomiljan](https://github.com/antoniomiljan)

Privacy: this program will not transfer any information to other networked systems unless specifically requested
by the user or the person installing or operating it. The connections it makes are listed under
[Privacy](#privacy); Microsoft's voices and speech recognition are covered by
[Microsoft's privacy statement](https://privacy.microsoft.com/privacystatement).

## Building from source

The programs are C#: `LanguageDesk.exe` (.NET 10, WinForms + WebView2) and `Setup.exe` (.NET Framework 4.8). The
desks are plain HTML and JavaScript in `LanguageDesk/app/`. The .NET SDK cross-compiles the Windows programs, so
Linux and macOS work as build machines too (with bash, zip and Python 3). See
[ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the parts fit together.

| Folder | What's in it |
|---|---|
| `src/` | `LanguageDesk` (the tray program that shows the desks) and `Setup` |
| `LanguageDesk/` | the install folder as shipped; `app/` holds the desks |
| `data/` | word-list builders and their pinned sources |
| `build/` | packaging and release scripts |
| `tests/` | tests (`run.sh`) and the speech test rig (`speech/`) |
| `docs/` | architecture and screenshots |

```bash
bash data/fetch-data.sh         # word lists and speech model (not in git; pinned in data/data.txt)
bash build/package-public.sh    # build a release into dist/public/
bash tests/run.sh               # run the tests
```

The word lists are generated by `data/build-<language>.py` from the sources listed in
[NOTICE.txt](build/public/NOTICE.txt). To build them instead of downloading them:

```bash
bash data/fetch-sources.sh      # the pinned sources (data/sources.txt)
bash data/build-data.sh         # LanguageDesk/app/*/data.js, identical to the release
```

`bash data/fetch-sources.sh --latest` fetches the current upstream versions instead.

The tests need Node 22 or newer and Chromium or Chrome, and run on every push
([tests.yml](.github/workflows/tests.yml)).

To release: set the version in `src/Directory.Build.props`, rename `## Unreleased` in
[CHANGELOG.md](CHANGELOG.md) to it, and push the tag `v<version>`. [release.yml](.github/workflows/release.yml) builds
a draft release with that changelog section as its notes; `bash build/release-notes.sh <version>` previews them.

## Licence

The code is MIT ([LICENSE.txt](LICENSE.txt)). The word lists, dictionaries, sentences and the speech model come
from Wiktionary, Tatoeba, CC-CEDICT, Make Me a Hanzi, OpenSubtitles frequency lists, Whisper and others, each
under its own licence: see [NOTICE.txt](build/public/NOTICE.txt).
