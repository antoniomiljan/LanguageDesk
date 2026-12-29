LanguageDesk
============

A language study desk that sits on your Windows desktop like a live wallpaper: every window and the taskbar stay on
top of it. Pick a language, say what level you're at (or take the short placement test), and study a few minutes a
day: words in the order people actually use them, heard and said with Windows' own voices, sentences, grammar and,
if you want it, an offline check of your pronunciation.

Languages: see the Setup list (each language is its own small download).

Needs Windows 10 (version 1903 or newer) or Windows 11, with Microsoft Edge WebView2, which both already have.
Nothing else to install: LanguageDesk brings its own .NET runtime.

Starting
  - Setup.exe installs it for your Windows user (no administrator rights): pick your languages there. Run it again,
    or Settings → Apps → Installed apps → LanguageDesk → Modify, to add or remove a language or to update.
  - Or unzip LanguageDesk-full.zip anywhere and double-click LanguageDesk.exe.
  - LanguageDesk runs in the tray (bottom right). Win+Alt+P picks a desk; "Stop studying" puts your desktop back.
  - Windows may say "Windows protected your PC" the first time: More info → Run anyway.

Updates
  Installed with Setup, LanguageDesk looks once a day whether a newer version is out (it reads one small file from
  the project's GitHub releases; nothing is sent) and offers it in the tray menu. Tray menu → Check for updates
  turns that off. An update downloads only the parts that changed, and every file is checked against its SHA-256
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
  it (tray menu → Install offline voices; Windows asks for permission).

Speaking check
  With the speech pack, the desk listens when you say a word or sentence and checks it on your PC (Whisper, offline;
  nothing is sent anywhere). Without it, you compare your recording with the voice yourself.

Your progress and settings stay on this PC in %LOCALAPPDATA%\LanguageDesk, apart from the program, so updating or
reinstalling never touches them. Settings (gear icon)
can export it to a file and import it again.

Licences: LICENSE.txt (the program) and NOTICE.txt (word lists, dictionaries, sentences and the speech model).
