#!/bin/bash
# Makes the fake-microphone recordings for run.mjs: every line in cases.json spoken by a Piper voice,
# padded with silence, in three variants (clean, noisy at ~10 dB SNR, quiet at -24 dB).
set -e
cd "$(dirname "$0")"
PIPER=~/.local/share/german-desk/venv/bin/piper
mkdir -p audio
voice() { [ "$1" = zh ] && echo voices/zh_CN-huayan-medium.onnx || echo voices/no_NO-talesyntese-medium.onnx; }
jq -r '(.tones[] | "zh\t" + .say), (.speech[] | .lang + "\t" + .say)' cases.json | sort -u |
while IFS=$'\t' read -r lang text; do
  id=$(printf '%s|%s' "$lang" "$text" | md5sum | cut -c1-10)
  [ -f "audio/$id.quiet.wav" ] && continue
  echo "$text" | "$PIPER" -m "$(voice "$lang")" -f "audio/$id.raw.wav" 2>/dev/null
  ffmpeg -nostdin -loglevel error -y -i "audio/$id.raw.wav" -af "adelay=400:all=1,apad=pad_dur=2.5,aresample=48000" -ac 1 "audio/$id.clean.wav"
  ffmpeg -nostdin -loglevel error -y -i "audio/$id.clean.wav" -f lavfi -i "anoisesrc=color=pink:amplitude=0.06:r=48000" \
    -filter_complex "[0][1]amix=inputs=2:duration=first:normalize=0" "audio/$id.noisy.wav"
  ffmpeg -nostdin -loglevel error -y -i "audio/$id.clean.wav" -af "volume=-24dB" "audio/$id.quiet.wav"
  rm "audio/$id.raw.wav"
  echo "$id  $lang  $text"
done
