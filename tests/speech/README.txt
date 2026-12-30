Mic-free tests for LanguageDesk's speaking features (run on the Linux host, no VM or microphone needed)

  ./make-audio.sh                 speak every line in cases.json with Piper (voices/), clean + noisy + quiet
  node run.mjs                    run everything (about 10 min; Whisper reloads for each speech case)
  node run.mjs tones clean        only the tone trace, only clean audio
  node run.mjs speech noisy 你好  only cases whose label contains the text
  CURVE=1 node run.mjs tones      also print each pitch curve (semitones above 100 Hz)

Each WAV becomes headless Chromium's microphone (--use-file-for-fake-audio-capture). The desk's own
LD.recordPitch and LD.hear (offline Whisper, LanguageDesk/app/whisper.js) listen; classify() is read straight
from app/zh/desk.js. Results go to last-run.json. Add cases to cases.json, then run make-audio.sh again
(it only makes the missing ones).

Limits: Piper's Chinese voice is a stand-in for a learner, and its tones aren't always clean (烫, 马 come
out nearly flat). A real-mic check in the VM is still worth it before shipping.

VM=1: the same cases against the desk in the Windows VM (WebView2, as LanguageDesk.exe runs it)
  pactl load-module module-null-sink sink_name=ldtest; pactl load-module module-null-sink sink_name=ldout
  pactl load-module module-remap-source master=ldtest.monitor source_name=ldmic channels=1
  start a Windows VM with its mic on ldmic, speakers on ldout and a QMP socket (the VM tools are kept outside this repo)
  In the VM (admin PowerShell): quit LanguageDesk, start it again with the environment variable
  WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 set, open a desk on the main display, and
  netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=9333 connectaddress=127.0.0.1 connectport=9222
  plus a firewall rule for 9333; on the host: echo "hostfwd_add tcp:127.0.0.1:9333-:9333" | socat - UNIX-CONNECT:<monitor socket>
  SET=real VM=1 VM_DESK=file:///C:/Users/<you>/Documents/LanguageDesk/LanguageDesk VM_ALLOW="<command that clicks Allow>" \
    CASES=... node run.mjs speech clean
  Undo afterwards: portproxy delete, Remove-NetFirewallRule, restart LanguageDesk normally, unload the pactl modules.
