# RetTech — Official Brand Film

An 86-second, 16:9 (1920×1080, 30 fps) black-and-white launch film for RetTech. Everything in it is generated in code: the 3D products, lighting, particles, typography and the soundtrack.

**Final output:** `build/RetTech_Brand_Film_web.mp4` (37 MB, committed). The master `build/RetTech_Brand_Film.mp4` (182 MB, CRF 17) is too large to commit; rebuild it with the ffmpeg command below.

## Structure (120 BPM, so every cut lands on a beat)

| Time | Beat | Shot |
|---|---|---|
| 0–6 s | Opening | Darkness. A sweeping light reveals the chrome R mark. |
| 6–12 s | Brand intro | Sunrise over a planet with city lights. "RetTech: Technology for what's next." |
| 12–22 s | Artificial intelligence | A face assembles from particles sampled from the reference art, then a holographic AI system with a dotted globe and glass panels. |
| 22–34 s | Devices | RetTech One, Book (lid opens) and Watch (face wakes). |
| 34–47 s | Innovation | Robotics (the eye ignites), Vision headset over a light ring, Core chip with live circuit traces. |
| 47–55 s | Ecosystem | Product lineup on lit pedestals, with connection arcs drawn between devices. |
| 55–63 s | Product close-ups | Macro passes over the camera lens rings, the titanium frame and the chip's light edge. |
| 63–71 s | Vision | The planet connected by light arcs. "Shaping the technology of tomorrow." |
| 71–76 s | Brand reveal | Beat-cut montage, then particles converge into the R mark. |
| 76–86 s | Closing | Logo, wordmark and "INTELLIGENCE. INNOVATION. INFINITE POSSIBILITIES." |

## Build

```bash
npm install                      # three.js and fonts (Sora, Inter)
pip install numpy scipy
python3 audio.py                 # builds the score: build/soundtrack.wav
node render.mjs 0 2580           # renders the frames: build/frames/ (split into ranges to run in parallel)
ffmpeg -framerate 30 -i build/frames/f%05d.jpg -i build/soundtrack.wav \
  -vf "hue=s=0,format=yuv420p" -c:v libx264 -preset slow -crf 16 -c:a aac -b:a 256k -shortest \
  build/RetTech_Brand_Film.mp4
node stills.mjs 4.5 24.5 80      # optional: render review stills at given seconds
```

Set `PW` to Playwright's path if it is installed globally.

## Files

- `src/main.js`: the timeline, title cards, fades, grain, vignette and post-processing (bloom, ACES tone mapping).
- `src/shots.js`: every shot, written as a pure function of time, so any frame can be rendered independently.
- `src/assets.js`: the studio light environment, materials, logo geometry and product models.
- `audio.py`: the original score (pads, arpeggios, bass and drums) plus sound design (impacts, whooshes, risers, UI blips, ticks).
