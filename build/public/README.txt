LanguageDesk
============

Language study desks for the Windows desktop. A desk takes the place of your wallpaper, with every window and the
taskbar above it. Pick a language and a starting level (or take the short placement test) and study a few minutes
at a time: words in order of frequency, spoken by Windows' voices, with sentences, grammar and an optional offline
pronunciation check.

Languages: see the Setup list (each language is its own small download).

Requires Windows 10 (version 1903 or newer) or Windows 11, 64-bit, with Microsoft Edge WebView2 (included in both).
LanguageDesk includes its own .NET runtime.

Starting
  - Setup.exe installs it for your Windows user (no administrator rights): pick your languages there. Run it again,
    or Settings → Apps → Installed apps → LanguageDesk → Modify, to add or remove a language or to update.
  - Or unzip LanguageDesk-full.zip anywhere and double-click LanguageDesk.exe.
  - LanguageDesk runs in the tray (bottom right). Win+Alt+P picks a desk; "Stop studying" puts your desktop back.
  - Windows may say "Windows protected your PC" the first time: More info → Run anyway.

Updates
  When installed with Setup, LanguageDesk checks once a day for a newer version (it reads one small file from the
  project's GitHub releases; nothing is sent) and offers it in the tray menu. Tray menu → Check for updates turns
  this off. An update downloads only the parts that changed, and every file is checked against its SHA-256
  before it's used (packs.json, SHA256SUMS.txt).

Your level
  The first time you open a language it asks where you are. Pick a level and the words below it count as known; a
  few quick checks a day find any gaps, and a word you miss becomes a new word. Not sure? "Test me" asks the meaning
  of a few words per level and stops where you stop knowing them (a few minutes). You can change the level, or take
  the test again, under Path on the left.

Background
  The desk shows your own wallpaper behind its panels. Tray menu → Background picture… picks another picture;
  Background: my own wallpaper goes back.

Voices
  The desks speak with Windows' voices for each language (offline). If one is missing, LanguageDesk offers to install
  it (tray menu → Install offline voices; Windows asks for permission). Without one, Microsoft's online voices are
  used.

Speaking check
  With the speech pack, the desk listens when you say a word or sentence and checks it on your PC (Whisper, offline;
  nothing is sent anywhere). Without it, you compare your recording with the voice yourself.

Your data
  Progress and settings stay on this PC in %LOCALAPPDATA%\LanguageDesk, separate from the program, so updating or
  reinstalling never touches them. The desk's settings (gear icon) export progress to a file and import it again.

Licences: LICENSE.txt (the program) and NOTICE.txt (word lists, dictionaries, sentences and the speech model).
