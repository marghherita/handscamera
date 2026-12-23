// A shader is a tiny program that runs on the graphics card and decides the
// color of EVERY pixel, 60 times a second.

export const VERTEX_SHADER = `#version 300 es
in vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}`

export const FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D u_video;    // the webcam image
uniform sampler2D u_glyphs;   // the strip of characters
uniform vec2 u_resolution;    // canvas size in pixels
uniform vec2 u_videoSize;     // size of the video on screen
uniform vec2 u_videoOffset;   // where the video starts on screen
uniform vec2 u_topLeft, u_topRight, u_bottomRight, u_bottomLeft; // frame corners
uniform vec2 u_grid;          // how many cells fit in the frame (columns, rows)
uniform vec2 u_frameSize;     // frame width and height in pixels
uniform float u_opacity;      // 0 = frame hidden, 1 = frame solid
uniform float u_glyphCount;
uniform float u_borderWidth;  // outline thickness in pixels
uniform int u_pass;           // 0 = draw only the webcam, 1 = draw the frame
uniform int u_background;     // 0 black, 1 dimmed video
uniform int u_letterColor;    // 0 white, 1 green, 2 video color
uniform float u_melt;         // 0 = intact, 1 = fully melted
uniform int u_meltType;       // 0 drip, 1 wax, 2 fall, 3 puddle
uniform float u_extent;       // how many times the frame is stretched downward to reach the screen bottom
uniform float u_time;         // seconds elapsed, makes the liquid wobble

out vec4 outColor;

const vec3 WHITE = vec3(0.96, 0.95, 0.92);
const vec3 GREEN = vec3(0.25, 1.0, 0.45);

const int DRIP = 0;
const int WAX = 1;
const int FALL = 2;
const int PUDDLE = 3;

// Webcam color at a screen position (mirrored, like a selfie).
vec3 webcam(vec2 pixel) {
  vec2 uv = (pixel - u_videoOffset) / u_videoSize;
  uv.x = 1.0 - uv.x;
  return texture(u_video, uv).rgb;
}

// From a position inside the frame (0..1, 0..1) to screen pixels.
vec2 frameToScreen(vec2 uv) {
  return mix(mix(u_topLeft, u_topRight, uv.x), mix(u_bottomLeft, u_bottomRight, uv.x), uv.y);
}

// "Random" numbers that are always the same for the same input: they give
// each column and each letter its own behavior.
float hash(float n) {
  return fract(sin(n * 127.1) * 43758.5453);
}
float hash2(vec2 n) {
  return fract(sin(dot(n, vec2(127.1, 311.7))) * 43758.5453);
}
// Like hash(), but changing smoothly from one number to the next.
float smoothNoise(float x) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash(i), hash(i + 1.0), f);
}
// Two overlapping waves, one wide and one narrow: a soft, irregular profile.
float liquidProfile(float x) {
  return smoothNoise(x) * 0.65 + smoothNoise(x * 2.3 + 7.0) * 0.35;
}

float cross2(vec2 a, vec2 b) {
  return a.x * b.y - a.y * b.x;
}

vec2 solveU(float v, vec2 e, vec2 f, vec2 g, vec2 h) {
  vec2 denominator = e + g * v;
  float u = abs(denominator.x) > abs(denominator.y)
    ? (h.x - f.x * v) / denominator.x
    : (h.y - f.y * v) / denominator.y;
  return vec2(u, v);
}

// The reverse of frameToScreen: from screen pixels to a position inside a
// quad whose top edge is the frame's and whose bottom corners are given.
// Pixels outside the quad get a value outside 0..1.
// (Known as "inverse bilinear", by Inigo Quilez.)
vec2 screenToQuad(vec2 pixel, vec2 bottomRight, vec2 bottomLeft) {
  vec2 e = u_topRight - u_topLeft;
  vec2 f = bottomLeft - u_topLeft;
  vec2 g = u_topLeft - u_topRight + bottomRight - bottomLeft;
  vec2 h = pixel - u_topLeft;
  float k2 = cross2(g, f);
  float k1 = cross2(e, f) + cross2(h, g);
  float k0 = cross2(h, e);
  if (abs(k2) < 0.001 * abs(k1) + 0.0001) {
    return solveU(-k0 / k1, e, f, g, h);
  }
  float discriminant = k1 * k1 - 4.0 * k0 * k2;
  if (discriminant < 0.0) return vec2(-1.0);
  float root = sqrt(discriminant);
  // The equation has two solutions: keep the one that lands inside the quad.
  vec2 uv = solveU((-k1 - root) / (2.0 * k2), e, f, g, h);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    uv = solveU((-k1 + root) / (2.0 * k2), e, f, g, h);
  }
  return uv;
}

void main() {
  // Screen pixel, with the origin at the top-left.
  vec2 pixel = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y);

  // First pass: just the webcam, full screen.
  if (u_pass == 0) {
    outColor = vec4(webcam(pixel), 1.0);
    return;
  }

  // Second pass: the frame. So letters can drip past the border, the draw
  // area is the frame stretched downward (u_extent times).
  vec2 longBottomLeft = u_topLeft + (u_bottomLeft - u_topLeft) * u_extent;
  vec2 longBottomRight = u_topRight + (u_bottomRight - u_topRight) * u_extent;
  vec2 uv = screenToQuad(pixel, longBottomRight, longBottomLeft);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
  uv.y *= u_extent; // now y = 1 is the real bottom border; beyond 1 is "below"

  float melt = u_melt;
  vec2 source = uv;               // which point of the frame the letter here comes from
  bool empty = false;             // no letter here
  bool insideShape = uv.y <= 1.0; // this pixel is inside the frame's silhouette
  float column = floor(uv.x * u_grid.x);
  float rows = u_grid.y;

  if (melt > 0.0) {
    // The idea is the same for every melt: for each pixel, work out which
    // point of the frame "arrives" there. When that mapping is smooth and
    // continuous, letters leave the grid: they stretch and bend.
    if (u_meltType == DRIP) {
      // The image runs like thick paint. Each area sinks by a different
      // amount (soft profile), and lower parts sink more, so letters stretch.
      // The liquid leaves the border in tongues.
      float profile = liquidProfile(uv.x * 3.0 + u_time * 0.03);
      float sink = melt * (0.05 + (u_extent - 0.45) * profile);
      // forward:  y = y0 + sink * (0.3 + 0.7 * y0)   →   solved here for y0
      source.y = (uv.y - 0.3 * sink) / (1.0 + 0.7 * sink);
      source.x = uv.x + melt * 0.012 * sin(uv.y * 9.0 + u_time * 1.4 + profile * 6.0);
      empty = source.y < 0.0 || source.y > 1.0;
    } else if (u_meltType == WAX) {
      // The whole silhouette sags. The bottom border stretches into drops and
      // the letters stretch with it. Lower parts stretch more.
      float drop = liquidProfile(uv.x * 4.0 + 3.0 + u_time * 0.02);
      float stretch = melt * (0.1 + (u_extent - 0.7) * pow(drop, 2.5));
      // find y0 such that  y0 + stretch * y0^3 = y  (a few Newton steps)
      float y0 = min(uv.y, 1.0);
      for (int i = 0; i < 6; i++) {
        y0 -= (y0 + stretch * y0 * y0 * y0 - uv.y) / (1.0 + 3.0 * stretch * y0 * y0);
      }
      if (y0 > 1.0) discard;
      source.y = y0;
      source.x = uv.x + melt * 0.015 * y0 * sin(y0 * 7.0 + u_time * 1.1 + drop * 5.0);
      insideShape = true;
    } else if (u_meltType == FALL) {
      // Letters come loose in waves (bottom ones first), like drops, and fall
      // to the bottom of the screen, stretching as they go. To know which
      // letter landed on this pixel, try the ones in the same column one by one.
      float here = uv.y * rows;                        // this pixel's height, in rows
      float floorDistance = (u_extent - 1.0) * rows;   // how far down the floor is
      float gravity = floorDistance / (0.25 * 0.25);   // a quarter of the time to land
      empty = true;
      float row = min(floor(here), rows - 1.0);
      for (int i = 0; i < 400; i++) {
        if (row < 0.0 || row + floorDistance + 3.5 <= here) break;
        float releaseTime = (1.0 - row / rows) * 0.4
          + smoothNoise(column * 0.21 + smoothNoise(row * 0.17) * 3.0) * 0.2
          + hash2(vec2(column, row)) * 0.12;
        float elapsed = max(0.0, melt - releaseTime);
        float fallen = min(elapsed * elapsed * gravity, floorDistance);
        // the faster it goes the longer it gets; back to normal once it lands
        float lengthened = fallen < floorDistance ? 1.0 + min(2.5, elapsed * gravity * 0.04) : 1.0;
        if (row + fallen <= here && here < row + fallen + lengthened) {
          source.y = (row + (here - row - fallen) / lengthened) / rows;
          source.x = uv.x + 0.004 * sin(fallen * 0.6 + column) * step(0.001, elapsed);
          empty = false;
          break;
        }
        row -= 1.0;
      }
    } else {
      // PUDDLE: it melts only inside the frame. The liquid sinks and gathers
      // at the bottom, squashed; above it a black void is left.
      float profile = liquidProfile(uv.x * 3.5 + 11.0);
      float puddleHeight = 0.1 + 0.07 * liquidProfile(uv.x * 2.0 + u_time * 0.15);
      float progress = clamp(melt * (1.0 + 0.8 * profile), 0.0, 1.0);
      progress = progress * progress * (3.0 - 2.0 * progress);
      // the liquid surface: sinks from 0 until only the puddle is left, and wobbles
      float surface = (1.0 - puddleHeight) * progress + melt * 0.006 * sin(uv.x * 38.0 + u_time * 2.2);
      empty = uv.y < surface;
      // everything that was in the column is now squashed between surface and bottom
      source.y = clamp((uv.y - surface) / (1.0 - surface), 0.0, 1.0);
      source.x = uv.x + melt * 0.014 * sin(uv.y * 14.0 + u_time * 1.6 + profile * 6.0);
    }
    source.x = clamp(source.x, 0.0, 0.9999);
  }

  // The frame is split into cells. Each cell looks at the webcam color at its
  // center: the brighter it is, the "fuller" the character it stamps.
  vec2 gridPosition = source * u_grid;
  vec2 cell = floor(gridPosition);
  vec2 inCell = fract(gridPosition);
  vec3 cellColor = webcam(frameToScreen((cell + 0.5) / u_grid));
  float brightness = smoothstep(0.05, 0.9, dot(cellColor, vec3(0.299, 0.587, 0.114)));
  float glyphIndex = floor(brightness * (u_glyphCount - 0.001));
  float ink = empty ? 0.0 : texture(u_glyphs, vec2((glyphIndex + inCell.x) / u_glyphCount, inCell.y)).r;

  // Letter color.
  vec3 tint = WHITE;
  if (u_letterColor == 1) tint = GREEN;
  if (u_letterColor == 2) {
    // the video color, brightened so it stands out from the background
    float peak = max(max(cellColor.r, cellColor.g), max(cellColor.b, 0.05));
    tint = mix(cellColor, cellColor / peak, 0.75);
  }

  // Below the frame there is no background: only the dripping letters show.
  if (!insideShape) {
    if (ink < 0.02) discard;
    outColor = vec4(tint, ink * u_opacity);
    return;
  }

  // What sits behind the letters: black, or the dimmed webcam.
  vec3 backdrop = u_background == 1 ? webcam(pixel) * 0.22 : vec3(0.02);
  // In the puddle, whatever the liquid uncovers turns pure black.
  if (u_meltType == PUDDLE) backdrop = mix(backdrop, vec3(0.0), smoothstep(0.0, 0.25, melt));
  vec3 color = mix(backdrop, tint, ink);

  // The thin outline, in the same color as the letters.
  vec3 borderColor = u_letterColor == 1 ? GREEN : WHITE;
  vec2 borderUv = u_meltType == WAX ? source : uv; // with wax the border follows the melted shape
  vec2 toEdge = min(borderUv, 1.0 - borderUv) * u_frameSize;
  float edgeDistance = min(toEdge.x, toEdge.y);
  color = mix(borderColor, color, smoothstep(u_borderWidth, u_borderWidth + 1.5, edgeDistance));

  outColor = vec4(color, u_opacity);
}`
