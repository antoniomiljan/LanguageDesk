# Architecture

LanguageDesk turns the Windows desktop into a place to study a language. Pick a desk and it fills a monitor, beneath
all your windows, where the wallpaper would be. Stop studying and your wallpaper comes back.

It is built from three things that know very little about each other:

- **The desks**: web pages, one per language. Everything you study with is here: the method, the scheduling, the
  speaking checks, your progress.
- **LanguageDesk.exe**: a small tray program that puts a desk page on the desktop and takes it away again.
- **Setup.exe**: installs, updates and removes the files, in parts, so people download only the languages they want.

## Map

`LanguageDesk/app/` holds the desks as they ship. Each language has a page (`de.html`) and a folder (`de/`). The
code they share is in `shared/`, starting with `core.js`, which is the place to begin reading. `src/` holds the
two programs. `data/` builds each language's word list, `tests/` checks the desks, and `build/` makes a release.

## The desks

A desk is a page and plain scripts, with no build step: the files in the repository are the files that ship, and
a change shows on reload. `core.js` provides the engine every desk uses: scheduling (FSRS), the study day, speech
in and out, and the widgets an exercise is made of. A language adds its method on top.

Languages written with an alphabet share most of their method: hear the sounds, learn words in frequency order,
drill their forms, build sentences. German and Norwegian are therefore profiles of one shared desk (`alpha.js`).
Each describes its language (sounds, articles, forms, how to judge what you said), and the shared desk does the
rest, so a fix or a feature there reaches every such language. Chinese and Japanese need a different method
(tones, characters, readings), so they are written on `core.js` directly. When a second language of their kind
arrives, the shared part will be drawn out of them the same way.

The word lists are data, not code. `data/` builds them reproducibly from open sources pinned by checksum
(Wiktionary, Tatoeba, CC-CEDICT, frequency lists). They aren't kept in git: they are large and generated, and
anyone can rebuild them byte for byte. The offline speech model stays out of git for the same reason.

A desk page never talks to the program. All it gets is its address, plus two hints in the query string: whether the
offline speaking check is installed, and which picture to show behind it. So a desk runs in any browser, and the
tests open the pages straight from disk in headless Chromium.

## The programs

The desk sits in the desktop layer, so every window stays above it, and it is drawn by WebView2, the Edge engine
that comes with Windows. That keeps the download small and the page on an engine that gets security updates.
LanguageDesk.exe serves the install folder to the page itself, at an address that can never be a real site. It
adds the headers that let the speaking check run on several cores, and it refuses anything outside the folder.

Setup is written for .NET Framework 4.8 because that is already on every Windows 10 and 11. Setup has to run before
anything else is installed, while LanguageDesk.exe brings its own .NET runtime as one of the parts. A release
lists every part with its checksum. Setup takes only files that match, downloads only parts that changed, and
records what each part installed, so an update can remove what a part no longer has.

The daily update check reads one small file from the release and sends nothing. The only other network use is
Microsoft's voices and, if you choose it, its online speech recognition.

## Rules that must hold

- **A desk's address is where its progress lives.** Progress is the page's local storage, and local storage
  belongs to the address (`https://languagedesk.example/app/de.html`). Change a page's name, folder or host and
  everyone's progress seems to vanish. Everything the page loads can move freely.
- **Progress is saved by the word itself**, not by its place in the list, so a rebuilt word list keeps everyone's
  progress, and a word that leaves the list keeps its progress in storage in case it returns.
- **The program folder holds only what Setup installs.** Everything a person makes (settings, progress, their
  pictures) is in `%LOCALAPPDATA%\LanguageDesk`, which updates and reinstalls never touch.
- **Nothing personal ships.** The public build carries no wallpapers, presets or test files. The packaging script
  checks for them and stops if any slip in.
- **Every file Setup installs is checked against the release's checksums**, so a broken or tampered download is
  refused rather than installed.
