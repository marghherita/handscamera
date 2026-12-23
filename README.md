# handscamera — air harp

An experiment on the `air-harp` branch: draw strings of light in mid-air with
your hands, then pluck them. Longer strings play lower notes.

(The ASCII frame and its melts live on `main`.)

## Run it

```
npm install
npm run dev
```

Open the address it prints (usually http://localhost:5173) and allow the
webcam. Click once anywhere to turn the sound on: browsers do not let a page
make sound before that. The first run needs internet for the hand tracking model.

## Controls

- **Stretch a string**: pinch thumb and index on both hands, then pull your
  hands apart. The string runs between the two pinches.
- **Leave it in the air**: open your fingers. The string stays where it was.
- **Pluck**: pass any fingertip through a string. Faster = louder, and it
  throws more sparks. One sweep of a hand plays the string once.
- **Break them all**: close both hands into fists for a moment. Every string
  rings one last time, low to high, throws sparks and dissolves.
- **Keyboard**: Z removes the last string, X removes them all silently.

Up to 12 strings stay on screen; a thirteenth replaces the oldest.

## The look

A "tracking overlay": hairlines, small squares (solid and hollow), tiny
numbers, and two accent colors used sparingly.

- **Hands** — bones as hairlines, joints as small squares, fingertips as larger
  white squares with a number, the wrist in cyan, and a box around each hand
  with its status (`OPEN`, `PINCH`, `FIST`). The thumb and index tips turn red
  when they touch.
- **Strings** — a hairline with ruler ticks, a black and a white square at the
  ends, and the note it plays next to it (`A3 220`). While it rings the label
  turns cyan, fainter copies trail behind it, a red square marks where it was
  plucked, and the sparks are tiny squares.

## How it works

1. **Hands** — MediaPipe returns 21 landmarks per hand on every video frame
   (`src/lib/hands.ts`).
2. **Strings** — a string is just two points. While both hands pinch it follows
   them; on release it is stored (`src/App.tsx`).
3. **Plucking** — on every video frame each fingertip draws a tiny line from
   where it was to where it is. If that line crosses a string, the string is
   plucked at that spot (`crossingPosition` in `src/lib/strings.ts`).
4. **Vibration** — the plucked string is drawn as a sum of a few standing
   waves that fade out; where you pluck decides which overtones are strong.
5. **Sound** — each note is built by adding up pure tones: the note itself
   plus a stack of quieter overtones that fade faster the higher they are, so
   a pluck starts bright and ends round. No noise is involved, which keeps it
   soft (`src/lib/audio.ts`).
6. **Tuning** — a string's length picks a rough pitch, which is then snapped
   to the nearest note of a pentatonic scale (C D E G A). Any mix of those
   notes sounds pleasant, so the harp cannot play a wrong chord.

## Project layout

| File                  | What it does                                        |
| --------------------- | --------------------------------------------------- |
| `src/App.tsx`         | Webcam, gestures, keyboard and the render loop      |
| `src/lib/config.ts`   | Every number worth tweaking                         |
| `src/lib/hands.ts`    | MediaPipe loading, pinches, fingertips              |
| `src/lib/strings.ts`  | Strings: crossing test, vibration, sparks, drawing  |
| `src/lib/audio.ts`    | The harp-tone synthesizer and its echo              |
| `src/lib/video.ts`    | Mirrored, dimmed webcam on the canvas               |
| `src/lib/skeleton.ts` | The hand tracking overlay                           |
| `src/lib/style.ts`    | Shared colors, squares and labels                   |

## Where to change things

| I want to change…                 | Where                                          |
| --------------------------------- | ---------------------------------------------- |
| which lengths give which notes    | `PITCH_CONSTANT` in `src/lib/config.ts`        |
| loudness                          | `MASTER_VOLUME` in `src/lib/config.ts`         |
| how dark the webcam is            | `VIDEO_DIM` in `src/lib/config.ts`             |
| how long notes ring               | `RING_SECONDS` in `src/lib/audio.ts`           |
| how bright or round the tone is   | `ROLLOFF`, `OVERTONES` in `src/lib/audio.ts`   |
| which notes are allowed           | `SCALE` in `src/lib/config.ts`                 |
| colors and label font             | `src/lib/style.ts`                             |
| how strings are drawn             | `drawString` in `src/lib/strings.ts`           |
| how hands are drawn               | `src/lib/skeleton.ts`                          |
| how easily a finger plucks        | `MIN_PLUCK_MOVE` in `src/lib/config.ts`        |
| how tight a fist must be          | `FIST_CURL`, `FIST_HOLD_MS` in `config.ts`     |
