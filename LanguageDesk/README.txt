LanguageDesk — Chinese and Norwegian study desks for Windows 10/11
=====================================================================

Two study desks, each with its own wallpaper, on your 1920×1080 screen. Pick Chinese or Norwegian with
Win+Alt+P, and stop studying to get your normal desktop back. Your other screens are not touched.

Install (once)
  1. Put this LanguageDesk folder anywhere, mainly that it's accessible in the future if I need to bug fix it for
you, e.g. Documents\LanguageDesk or for me I have a Tony/Background for all my background profile stuff.
  2. Double-click LanguageDesk.exe. It runs quietly in the tray (bottom right thing that shows all the currently
running stuff) and starts with Windows from now on. If you dislike it you can right click LanguageDesk and turn
that off. (Windows may say "Windows protected your PC" the first time, because it's a new program it doesn't know
yet: More info → Run anyway.)

Use it
  - Win+Alt+P (or click the tray icon): choose Chinese or Norwegian. "Stop studying" closes the desk and puts
    your own wallpaper back.
  - The desk is part of your desktop, like a live wallpaper: every window and the taskbar stay on top of it, and
    Show desktop (Win+D) leaves it in place. Click it to study.
  - Keyboard: 1–4 pick an answer, Enter continues, R (Chinese) / Ctrl+R (Norwegian) repeats the sound.
  - ⚙ (top right): daily goal, new words per day, sound, voice, speech speed, microphone, and backing up
    your progress to a file (do that now and then — progress lives in %LOCALAPPDATA%\LanguageDesk).
  - Aim for 15–30 minutes a day. The streak counts days where you reached the daily goal (the day starts at 04:00).

What you need
  - Microsoft Edge (already part of Windows).
  - Windows' Chinese and Norwegian voices, which the desks speak with (they work offline). LanguageDesk installs
    them on its first start: click Yes on the Windows prompt and give it a few minutes. If that was skipped,
    right-click the LanguageDesk tray icon → Install offline voices.
  - A microphone for speaking practice. The desk checks what you say with a speech recognizer that runs on this
    PC, so nothing leaves it (the first check after opening a desk takes a few seconds while it loads).
    ⚙ → "Checking your speaking" can switch to judging by ear (record, then hear the native voice and yourself)
    or to Microsoft's online recognition, which sends your voice to Microsoft. The Chinese tone trace also uses
    the microphone, measured on the PC. The desk uses the microphone without asking each time.
  - ⚙ → "Keep a practice log" (off unless you turn it on) keeps your last 300 speaking attempts with their
    recordings on this PC. "Save practice log" puts them in one file in Downloads, to send if you'd like the
    checking tuned to your voice.

How the desks teach
  Chinese  — sounds first: the four tones, tone pairs and pinyin, with your own pitch drawn over the target shape.
             Then HSK 3.0 words (bands 1 → 7–9, about 11,000 words), each practised as hearing it, reading it
             (pinyin with tones), saying it from memory and — for the first three bands — writing its characters.
             Characters are explained through their parts (meaning part + sound part). Grammar patterns arrive with
             their band and are practised by rebuilding real sentences. Reading, listening and shadowing use only
             sentences made of words you've met.
  Norwegian — sounds first (æ ø å, silent letters, the two word melodies). Then the 8,000 most used words (A1 → C1),
             nouns always with en / ei / et; English look-alikes come as a bonus. Each word: hearing it, saying it
             from memory, in sentences, and its forms (bilen, biler · spiste, har spist · stort, store). Grammar like
             "the verb comes second" and where "ikke" goes is practised by building sentences. Reading, listening,
             dictation and shadowing with sentences of words you know.
  Both schedule reviews with FSRS: everything comes back just before you would forget it.

Settings (%LOCALAPPDATA%\LanguageDesk\settings.ini; the tray menu has most of them)
  monitor=1080    the 1920×1080 screen (else your main display); main, or a number (1, 2…) to pick a screen
  hotkey=#!p      the shortcut (^ Ctrl, ! Alt, + Shift, # Win); avoid Win+L, which locks Windows
  own_wallpaper   the wallpaper "Stop studying" (and Exit) puts back, remembered each time you start studying

Moving to a new PC: ⚙ → Back up progress on the old one, ⚙ → Restore on the new one.

Word lists and data: HSK 3.0 list (ivankra/hsk30, MIT), CC-CEDICT (CC BY-SA), Make Me a Hanzi (Arphic Public License /
LGPL), Hanzi Writer (MIT), Wiktionary via kaikki.org (CC BY-SA), OpenSubtitles frequency lists (hermitdave/FrequencyWords),
Tatoeba sentences (CC BY 2.0 FR).
