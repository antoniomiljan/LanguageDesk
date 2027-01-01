# Changes

Changes in each release. Each section is also the release's notes on GitHub.

## Unreleased

- New: rounds. Set a round length in settings (10 to 50 answers, or 5 to 20 minutes of study time); off by default.
  A round ends with its answers, share right and time, then "One more round" or "Done for now". A counter under
  the study area shows how far the round is, and half an hour away starts a fresh one.
- New: rest days. In settings, pick up to three weekdays off, or take today or tomorrow off. On a rest day the streak
  neither breaks nor grows, unless you reach the goal anyway; the header says "rest day" and the calendar marks it.
  A change to the weekdays counts from the day it is made.
- German: a der · die · das section in the right panel shows how often you pick the right article for each gender,
  over your last 40 answers of each (the der/die/das cards and nouns typed with their article), and names the gender
  most of your mistakes are on.
- German: the der/die/das hint after an answer covers more endings (-tät, -enz, -erei, -ie, -ur, -e; -ett, -um, -tum;
  -ig, -eur, -ist, -ant, -ich, -er) and says how sure each is (always, almost always, often), as counted on the word
  list. A noun that breaks a sure rule is called an exception (der Junge).
- Fixed: crude or bodily meanings that the dictionary lists after a word's everyday ones are left out of the German,
  Norwegian, Spanish and French word lists (die Milch no longer also means "white semen of a male fish"). About 20
  words a language; a word whose main meaning is one of these keeps it.
- New: the kana chart on the Japanese desk shows hiragana or katakana with each reading, coloured by how well you
  know each kana. Readings hide while a question is open. Clicking a kana goes over it: its lesson, then one
  question (it was only spoken before).
- New: look back. ← (or the Back button under the study area) shows the last cards again: a lesson skipped with one
  Enter too many, or feedback that moved on before you read it. A card you answered wrong by accident can be counted
  as right from there; its schedule is set as if you had answered it right.
- New: a kana course on the Japanese desk, for learners who can't read Japanese yet. A new desk asks first; the
  path panel can switch it on or off later. All 211 kana in order, each with a memory hint before its first
  question: hiragana, its voiced forms and blends, small っ, then katakana and ー. Wrong options are look-alikes
  (ぬ / め, シ / ツ), and words made only of kana you know are read along the way. Words begin once hiragana is done,
  while katakana carries on.
- New: a French desk, A1 to C1. The 8,000 most used words with le / la / l’, verbs with the passé composé, adjective
  agreement, the vowels, nasals, silent letters and liaison, and the offline speaking check.
- New: Settings → Practice in Learn chooses what Learn mixes in between new words and reviews: speaking,
  listening and dictation, reading, and handwriting in Chinese and Japanese. The tabs still offer every kind.
- New: a limit on reviews a day (Settings, 200 to start with). After a break the backlog comes back a day's worth
  at a time, most overdue first, instead of all at once; words still being learned are never held back.
- New: text size (100 to 150%) and high contrast in Settings. A large text size on a smaller screen moves the side
  columns under the study area, as a small screen does.
- New: a mistakes round. The header shows how many cards you answered wrong this week; click it to go over each
  once. Those you get right come off the list, and cards that weren't due keep their schedule.
- New: in Settings, export a language's progress to a spreadsheet (CSV), and start one language over without
  touching the others. Starting over keeps that desk's settings and asks for a second click.
- New: a Spanish desk, A1 to C1. The 8,000 most used words with el / la, verbs in four tenses, adjective
  agreement, the sounds and the stress rules, and the offline speaking check.
- The offline speaking check is about twice as fast, using several CPU cores.
- German and Norwegian now share one desk. Norwegian gains what German already had: above A1 the level no longer
  shows as "Sounds", the Today panel counts the day's quick checks, and words a quick check found unknown are
  marked as such.
- Fixed: removing Chinese in Setup broke the Japanese writing pad.
- Fixed: the German Formen tab showed "Something went wrong" before any words were learned.
- Fixed: Setup restarted LanguageDesk even when an update changed nothing, and reported the desk as reopened when
  none had been open.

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
