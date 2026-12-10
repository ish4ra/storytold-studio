#!/usr/bin/env python3
"""Generate the Tacoma Narrows narration (ElevenLabs `brian`) in one pass and
write word-level timestamps. Key is injected by the network proxy (no header sent)."""
import base64, json, sys, urllib.request
from pathlib import Path

OUT = Path(sys.argv[1])
VOICE_ID = "nPczCjzI2devNBz1zQrb"  # brian
TEXT = (
    "This isn't CGI. A steel bridge, twisting like a rubber ribbon. "
    "The wind? Just forty-two miles an hour. It was built for a hundred and twenty. "
    "Locals called the four-month-old bridge Galloping Gertie. "
    "That morning, Leonard Coatsworth drove on with his daughter's dog, Tubby. "
    "Then the deck began to twist. His car slammed curb to curb. "
    "He left the car, and crawled five hundred yards on hands and knees, concrete cracking beneath him. "
    "Professor Frederick Farquharson crawled back for the dog. Tubby bit him, and wouldn't leave. "
    "At eleven oh two, six hundred feet of steel and concrete tore loose, "
    "and fell one hundred ninety feet into Puget Sound. "
    "Tubby was the only casualty. "
    "Every suspension bridge since is wind-tunnel tested, because of this. "
    "Be honest, would you have crawled back for the dog?"
)
body = json.dumps({
    "text": TEXT, "model_id": "eleven_multilingual_v2",
    "voice_settings": {"stability": 0.42, "similarity_boost": 0.78, "style": 0.4, "use_speaker_boost": True},
}).encode()
req = urllib.request.Request(
    f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE_ID}/with-timestamps?output_format=mp3_44100_128",
    data=body, headers={"Content-Type": "application/json"}, method="POST")
data = json.loads(urllib.request.urlopen(req, timeout=120).read())
OUT.mkdir(parents=True, exist_ok=True)
(OUT / "narration.mp3").write_bytes(base64.b64decode(data["audio_base64"]))
al = data["alignment"]
words, buf, ws, we = [], "", None, None
for ch, st, en in zip(al["characters"], al["character_start_times_seconds"], al["character_end_times_seconds"]):
    if ch.isspace():
        if buf: words.append({"w": buf, "s": round(ws, 3), "e": round(we, 3)}); buf, ws = "", None
    else:
        ws = st if ws is None else ws; buf += ch; we = en
if buf: words.append({"w": buf, "s": round(ws, 3), "e": round(we, 3)})
(OUT / "words.json").write_text(json.dumps(words, indent=1))
print(len(words), "words; last end", words[-1]["e"])
