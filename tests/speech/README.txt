Speech test rigs

Recordings are played into headless Chromium as its microphone, and the desk's own code listens (LD.hear with
offline Whisper, LD.recordPitch for tones) and judges. No microphone or Windows machine is needed. The recordings
are third-party audio and are not in the repository; the fetch scripts download them into real/ and audio/.

Rigs
  run-de.mjs    German words and sentences, real speakers (fetch-real-alpha.py de), and the sound-fit margins
  run-alpha.mjs Spanish (and any alphabet desk) words and sentences, real speakers (fetch-real-alpha.py es),
                judged by the desk's own listen and judge
  run-ja.mjs    Japanese words and sentences, real speakers (fetch-real-ja.py, fetch-words-ja.py, then prep-ja.py)
  run.mjs       Chinese tones and speech; synthetic voices (make-audio.sh, Piper) or SET=real (fetch-real.py)
  offline.mjs   Chinese tone analysis on decoded WAVs without a browser, for fast tracker experiments

Each script's header lists its options. Whisper results are cached in cache/, keyed by recording, hint and the
speech code, so changes to judging re-run in seconds; a change to whisper.js or LD.hear transcribes again.
Results are written to last-run*.json.

Regression data
  heard-de.json is what Whisper transcribed for the German set, with the verdict for each case. verdicts.mjs
  re-judges it with the current code and is part of tests/run.sh. After a deliberate tuning change, accept the
  new verdicts with --update; after a new full run, rebuild it with --from last-run-de-clean.json.

Windows (run.mjs VM=1)
  Runs the cases against LanguageDesk.exe in a Windows VM, through WebView2 as shipped. Requires a build of
  LanguageDesk.exe that passes --remote-debugging-port=9222 to WebView2, with that port forwarded to
  127.0.0.1:9333 on this machine, and the VM's microphone fed from a PipeWire null sink named ldtest:
    pactl load-module module-null-sink sink_name=ldtest
    pactl load-module module-remap-source master=ldtest.monitor source_name=ldmic channels=1
  Then: VM=1 VM_DESK=https://languagedesk.example node run.mjs speech clean

Requirements: Node 22+, Chromium, ffmpeg; Python 3 for the fetch scripts; Piper for make-audio.sh (PIPER=<path>).
The *.before files used by BEFORE=1 are local snapshots and not in the repository.
