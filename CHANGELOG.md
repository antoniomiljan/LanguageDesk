# Changes

What's new in each release of LanguageDesk. A release's notes on GitHub are its section here.

## 0.3.8 (2026-12-29)

- Your progress is now saved by word rather than by the word's place in the list, so later updates to the word lists
  keep it with the right words. Progress from 0.3.7 carries over by itself. Once you've run this version, don't go
  back to 0.3.7: it can't read the new progress.
- A language added later now gets its Windows voice offered too (before, only the first start offered voices), and
  the offer names only the voices that are missing.
- After the voices install, the open desk speaks with them straight away, without restarting LanguageDesk.
- Running Setup while LanguageDesk is open (to add a language or update) now opens it again afterwards, with the
  desk you had open, even if Setup fails partway. Before, the desk closed and stayed closed.
- Right-clicking a desk no longer opens the browser's menu (Back, Refresh, Save as, Print). Text boxes keep a menu
  with only Cut, Copy, Paste and Select all.
- Setup's download errors say what went wrong: no release at that address (or a file missing from it), the server
  having a problem, or no connection. Before, every one of them said to check the internet connection.
- When Setup finishes it says what changed ("Japanese added", "updated to 0.3.8"), or that everything was already
  up to date. Before, it always said "updated to" the version, even when only a language was added or nothing changed.
- Uninstalling no longer leaves an empty LanguageDesk folder behind when a browser that a desk link opened is still
  running.
- German: 42 of the rarer C1 words swapped places with a neighbour in the learning order.

For developers: the word data can be rebuilt from its sources (`build/fetch-sources.sh`, then `build/build-data.sh`),
and gives the same files as the release.

## 0.3.7 (2026-12-29)

The first public release.

- Study desks for Chinese (HSK 3.0), Norwegian, German (A1–C1) and Japanese (JLPT N5–N1) that sit on your desktop
  like a live wallpaper. **Win+Alt+P** picks one, or stops studying.
- `Setup.exe` installs only the languages you pick, and the offline speaking check if you want it. Updates download
  only the files that changed.
- The tray menu tells you when a new version is out (**Check for updates** turns that off).
