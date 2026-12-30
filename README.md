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
| Japanese | JLPT N5 to N1, about 8,000 words; kana, kanji, writing |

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

Each release lists every file's SHA-256 in `SHA256SUMS.txt`, and Setup checks each
download against its SHA-256 before using it.

It needs Windows 10 (version 1903 or newer) or Windows 11, 64-bit, with Microsoft Edge WebView2, which both
already include. LanguageDesk brings its own .NET runtime.

## Privacy

Your progress, settings and recordings stay on your PC (`%LOCALAPPDATA%\LanguageDesk`). The speaking check runs
offline. The only things that go online are Setup's downloads of the parts you pick, the update check, which
reads one small file from this project's GitHub releases once a day (tray menu → **Check for updates** turns it
off), and Microsoft's online speech recognition, but only if you switch to it in the desk's settings.

## Code signing policy

The programs are not code-signed yet, so Windows warns before running them (see [Install](#install)). Signing is
planned through [SignPath Foundation](https://signpath.org)'s free signing for open-source projects, which takes
projects once they are more widely known. When it's in place, only `LanguageDesk.exe`, `LanguageDesk.dll` and
`Setup.exe`, built from this repository by [GitHub Actions](.github/workflows/release.yml), will be signed, and
each release's signing will be approved by hand.

- Committers and reviewers: [antoniomiljan](https://github.com/antoniomiljan)
- Approvers: [antoniomiljan](https://github.com/antoniomiljan)

Privacy: this program will not transfer any information to other networked systems unless specifically requested
by the user or the person installing or operating it. The requests it makes are the ones listed under
[Privacy](#privacy): the daily update check and the downloads Setup makes (from this project's GitHub releases),
and Microsoft's online speech recognition if you switch to it
([Microsoft's privacy statement](https://privacy.microsoft.com/privacystatement)).

## Building from source

The programs are C#: `LanguageDesk.exe` (.NET 10, WinForms + WebView2) and `Setup.exe` (.NET Framework 4.8). The
desks themselves are HTML and JavaScript in `LanguageDesk/app/`. The .NET SDK builds the Windows programs on any
OS, so a Linux or macOS machine works as well as Windows (with bash, zip and Python 3).

| Folder | What's in it |
|---|---|
| `src/` | the two programs: `LanguageDesk` (the tray app that shows the desks) and `Setup` |
| `LanguageDesk/` | the installed folder as it ships: in `app/`, a page and a folder per language, the code they share (`shared/`), outside libraries (`vendor/`) and the offline speaking check (`whisper.js`, with its model in `models/`) |
| `docs/` | [ARCHITECTURE.md](docs/ARCHITECTURE.md): how the desks and the two programs fit together, and the rules that must hold |
| `data/` | the word data: the scripts that build each language's `data.js` from its sources, and fetch them |
| `build/` | building, packaging and releasing |
| `tests/` | the tests (`run.sh` runs them all), and the speaking check's test rig on real recordings (`speech/`) |

```bash
bash data/fetch-data.sh         # the word data and speech model, which aren't in git (see data/data.txt)
bash build/package-public.sh    # builds everything into dist/public/, as in a release
```

The word data is generated by `data/build-<language>.py` from the sources listed in
[NOTICE.txt](build/public/NOTICE.txt). To make it yourself instead of downloading it:

```bash
bash data/fetch-sources.sh      # the sources the release's word data was built from (see data/sources.txt)
bash data/build-data.sh         # makes LanguageDesk/app/*/data.js from them, the same files as in the release
```

`bash data/fetch-sources.sh --latest` gets today's versions from each project instead, to update the word lists.

`bash tests/run.sh` runs the tests in headless Chromium or Chrome (Node 22 or newer): every interface text is in
the text table, the German speaking check judges what Whisper heard on real recordings as before, saved progress
and old backups load, the level test places a learner at the expected level, and a click through each desk shows no
errors. They take about five minutes, and run on every push ([tests.yml](.github/workflows/tests.yml)).

To make a release: set the version in `src/Directory.Build.props`, rename `## Unreleased` in
[CHANGELOG.md](CHANGELOG.md) to that version, and push a tag `v<version>`. GitHub Actions then builds a draft release
with that section as its notes ([release.yml](.github/workflows/release.yml)); `bash build/release-notes.sh <version>`
shows the notes beforehand.

## Licence

The code is MIT ([LICENSE.txt](LICENSE.txt)). The word lists, dictionaries, sentences and the speech model come
from Wiktionary, Tatoeba, CC-CEDICT, Make Me a Hanzi, OpenSubtitles frequency lists, Whisper and others, each
under its own licence: see [NOTICE.txt](build/public/NOTICE.txt).
