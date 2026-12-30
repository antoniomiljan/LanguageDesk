# Changes

What's new in each release of LanguageDesk. A release's notes on GitHub are its section here.

## Unreleased

- Removing the Chinese desk in Setup no longer breaks the Japanese desk's writing pad (both used the same file).
- Setup leaves LanguageDesk running when an update finds nothing to change, and after an update it no longer says
  your desk is open again when none was open.
- The German desk's Formen tab no longer shows “Something went wrong” before you have learned any words.
- The offline speaking check is about twice as fast: it now uses several of the PC's cores.
- The German and Norwegian desks now run on one shared desk, which new languages will use too. The Norwegian desk
  gains what the German one already had: starting above A1 it no longer shows "Sounds" as your level, the Today
  panel counts the day's quick checks, and a word the quick checks found you didn't know says so.

## 0.3.8 (2026-12-29)

The first public release.

- Study desks for Chinese (HSK 3.0), Norwegian, German (A1–C1) and Japanese (JLPT N5–N1) that sit on your desktop
  like a live wallpaper. **Win+Alt+P** picks one, or stops studying.
- Each desk starts at your level: pick it, or take a short test that finds it.
- `Setup.exe` installs only the languages you pick, and the offline speaking check if you want it. Run it again, or
  use Installed apps → LanguageDesk → Modify, to add or remove a language; it tells you what changed and opens your
  desk again when it's done. Updates download only the files that changed.
- LanguageDesk offers to install Windows' voices for your languages, also for one you add later, and the desk speaks
  with them straight away.
- Your progress stays on your PC, saved by word, so later updates to the word lists keep it with the right words.
- The tray menu tells you when a new version is out (**Check for updates** turns that off).

Used a test build before this? Your progress carries over. Don't go back to the older build afterwards: it can't read
progress saved by this one.

For developers: the word data can be rebuilt from its sources (`build/fetch-sources.sh`, then `build/build-data.sh`),
and gives the same files as the release.
