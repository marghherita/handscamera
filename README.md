# handscamera

A webcam toy: hold your hands like a frame and whatever is in between is
redrawn with ASCII characters. Then melt it.

## Run it

```
npm install
npm run dev
```

Open the address it prints (usually http://localhost:5173). The page asks for
webcam permission straight away. The first run needs internet: the hand
tracking model is downloaded from the network.

## Controls

- **Frame**: bring both hands together. The tips of your thumbs and index
  fingers are the four corners.
- **Left hand**, quick thumb + index tap: changes the letter color (white,
  green, video color). After the last color the background inside the frame
  changes too (black, dimmed video) and the cycle restarts.
- **Right hand**, quick thumb + index tap: starts a melt. It runs on its own
  for about 5 seconds and then stays melted. Another right-hand tap restores
  the frame; the one after that melts it a different way.
- **Keyboard**: C next color, B next background, M melt or restore,
  1 2 3 4 start a specific melt.

A tap fires when you open your fingers again.

The tracking skeleton is drawn on your hands: 21 points per hand joined by
white lines.

## The four melts

In all of them the letters leave the grid: they stretch, bend and wobble like
a liquid. The motion starts slowly, speeds up and eases out.

1. **Drip** — the image runs like thick paint and leaves the border in tongues.
2. **Wax** — the whole silhouette sags; the bottom border stretches into drops.
3. **Fall** — letters come loose in waves, stretch as they fall and land at the
   bottom of the screen, where the image reassembles.
4. **Puddle** — it melts only inside the frame: the liquid gathers at the
   bottom, squashed, and a black void is left above it.

## How it works

1. **Webcam** — the browser provides a video stream (`src/App.tsx`).
2. **Hands** — MediaPipe looks at every video frame and returns 21 landmarks
   per hand, plus a left/right label (`src/lib/hands.ts`).
3. **Frame** — the thumb tip and index tip of each hand are the four corners,
   smoothed between video frames so they do not jitter.
4. **Letters** — a shader, a tiny program running on the graphics card, splits
   the frame into cells; for each cell it checks how bright the webcam is at
   that spot and stamps a more or less "full" character (`src/lib/shader.ts`).

## Project layout

| File                  | What it does                                             |
| --------------------- | -------------------------------------------------------- |
| `src/App.tsx`         | Webcam, gestures, keyboard and the render loop           |
| `src/lib/config.ts`   | Every number worth tweaking: density, durations, pinch   |
| `src/lib/hands.ts`    | MediaPipe loading, frame corners, pinch, left/right      |
| `src/lib/renderer.ts` | WebGL setup; draws the video, then the ASCII frame       |
| `src/lib/shader.ts`   | The ASCII effect, backgrounds, colors and the four melts |
| `src/lib/glyphs.ts`   | The characters used, lightest to heaviest                |
| `src/lib/skeleton.ts` | The hand skeleton overlay                                |

## Where to change things

| I want to change…              | Where                                         |
| ------------------------------ | --------------------------------------------- |
| how dense the letters are      | `CELL_SIZE` in `src/lib/config.ts`            |
| how long a melt takes          | `MELT_DURATION_MS` in `src/lib/config.ts`     |
| pinch sensitivity              | `PINCH_CLOSED` / `PINCH_OPEN` in `config.ts`  |
| the characters used            | `GLYPHS` in `src/lib/glyphs.ts`               |
| colors, backgrounds, the melts | `src/lib/shader.ts`                           |
| left and right hands swapped   | `LABELS_ARE_SWAPPED` in `src/lib/hands.ts`    |
| how the skeleton looks         | constants at the top of `src/lib/skeleton.ts` |
