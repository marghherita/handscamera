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
  throws more sparks.
- **Keyboard**: Z removes the last string, X removes them all.

Up to 12 strings stay on screen; a thirteenth replaces the oldest.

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
5. **Sound** — each note is synthesized with the Karplus-Strong method: a
   burst of noise one vibration long, replayed while being smoothed, which is
   how a real string loses its brightness (`src/lib/audio.ts`).

## Project layout

| File                  | What it does                                        |
| --------------------- | --------------------------------------------------- |
| `src/App.tsx`         | Webcam, gestures, keyboard and the render loop      |
| `src/lib/config.ts`   | Every number worth tweaking                         |
| `src/lib/hands.ts`    | MediaPipe loading, pinches, fingertips              |
| `src/lib/strings.ts`  | Strings: crossing test, vibration, sparks, drawing  |
| `src/lib/audio.ts`    | The plucked-string synthesizer and its echo         |
| `src/lib/video.ts`    | Mirrored, dimmed webcam on the canvas               |
| `src/lib/skeleton.ts` | The hand skeleton overlay                           |

## Where to change things

| I want to change…                 | Where                                          |
| --------------------------------- | ---------------------------------------------- |
| which lengths give which notes    | `PITCH_CONSTANT` in `src/lib/config.ts`        |
| loudness                          | `MASTER_VOLUME` in `src/lib/config.ts`         |
| how dark the webcam is            | `VIDEO_DIM` in `src/lib/config.ts`             |
| how long notes ring               | `DAMPING`, `RING_SECONDS` in `src/lib/audio.ts`|
| string colors and glow            | `src/lib/strings.ts`                           |
| how easily a finger plucks        | `MIN_PLUCK_MOVE` in `src/lib/config.ts`        |
