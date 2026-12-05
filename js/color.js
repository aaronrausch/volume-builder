// Layer colors, worked out in OKLCH: a color space where equal steps look
// like equal steps. L is lightness (0 to 1), C is how colorful (0 is gray)
// and h is the hue in degrees. No drawing here, so it is tested on its own
// (tests/color.test.js).

export const LAYER_COUNT = 12; // layers with a color of their own

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;

export const isHex = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
}

export function rgbToHex(rgb) {
  return `#${rgb.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function linearToOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

function oklabToLinear([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
}

export function toOklch(hex) {
  const [L, a, b] = linearToOklab(hexToRgb(hex).map(toLinear));
  const C = Math.hypot(a, b);
  const h = C < 1e-4 ? 0 : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  return { L, C, h };
}

function lchToLinear({ L, C, h }) {
  const r = (h * Math.PI) / 180;
  return oklabToLinear([L, C * Math.cos(r), C * Math.sin(r)]);
}

const fits = (rgb) => rgb.every((v) => v >= -1e-4 && v <= 1 + 1e-4);

// A hex color for { L, C, h }. A color the screen can't show keeps its
// lightness and hue and loses just enough colorfulness to fit.
export function fromOklch({ L, C, h }) {
  const light = clamp(L, 0, 1);
  let rgb = lchToLinear({ L: light, C, h });
  if (!fits(rgb)) {
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (fits(lchToLinear({ L: light, C: mid, h }))) lo = mid; else hi = mid;
    }
    rgb = lchToLinear({ L: light, C: lo, h });
  }
  return rgbToHex(rgb.map((v) => toGamma(clamp(v, 0, 1))));
}

// The short way round from hue a to hue b, in degrees (−180 to 180)
export const hueStep = (a, b) => ((((b - a) % 360) + 540) % 360) - 180;

export function mixOklch(a, b, t) {
  // A gray has no hue of its own: it takes the other color's
  const ha = a.C < 0.02 ? b.h : a.h;
  const hb = b.C < 0.02 ? a.h : b.h;
  return { L: lerp(a.L, b.L, t), C: lerp(a.C, b.C, t), h: (ha + hueStep(ha, hb) * t + 360) % 360 };
}

// Lightness bounces between these as a run of layers walks along
const L_LOW = 0.4;
const L_HIGH = 0.9;
function bounce(L) {
  const span = L_HIGH - L_LOW;
  const x = (((L - L_LOW) % (2 * span)) + 2 * span) % (2 * span);
  return L_LOW + (x <= span ? x : 2 * span - x);
}

// The step for layers beyond the picks: always a little lighter going up
// (darker going down), drifting round the wheel the same way the picks do,
// but gently, so the run never turns muddy. Neighbors always look different:
// colorful runs move round the wheel a little, gray ones step in lightness.
const MIN_HUE_STEP = 0.038; // in OKLab distance, from the hue alone
const GRAY_STEP = 0.06;
function gentle(step, C) {
  const out = {
    L: clamp(step.L, 0.015, 0.035),
    C: 0,
    h: clamp(step.h, -16, 16),
  };
  if (C >= 0.04) {
    const least = Math.min(40, (MIN_HUE_STEP / C) * (180 / Math.PI));
    if (Math.abs(out.h) < least) out.h = (out.h < 0 ? -1 : 1) * least;
  } else {
    out.L = GRAY_STEP;
    out.gray = true;
  }
  return out;
}

// Grays wrap round from light back to dark, so no two neighbors match
const wrap = (L) => L_LOW + ((((L - L_LOW) % (L_HIGH - L_LOW)) + (L_HIGH - L_LOW)) % (L_HIGH - L_LOW));

const walk = (from, step, n) => ({
  L: (step.gray ? wrap : bounce)(from.L + step.L * n),
  C: Math.max(0, from.C + step.C * n),
  h: (((from.h + step.h * n) % 360) + 360) % 360,
});

// The default run, when nothing is picked: deep blue at the bottom through
// teal to a light lime at the top
const DEFAULT_START = { L: 0.52, C: 0.15, h: 268 };
const DEFAULT_STEP = { L: 0.03, C: 0, h: -14 };
// One pick: the other layers drift lighter and round the color wheel from it
const SINGLE_STEP = { L: 0.022, C: 0, h: 20 };

// The color of every layer, bottom first, from the teacher's picks (a hex
// color or null for each layer). Layers between two picks blend from one to
// the other; layers beyond the picks carry on the same way, gently.
export function autoLayers(picks = [], count = LAYER_COUNT) {
  const pins = [];
  for (let i = 0; i < count; i++) if (isHex(picks[i])) pins.push({ i, c: toOklch(picks[i]), hex: picks[i].toUpperCase() });
  if (!pins.length) return Array.from({ length: count }, (_, i) => fromOklch(walk(DEFAULT_START, DEFAULT_STEP, i)));

  const out = new Array(count);
  for (const pin of pins) out[pin.i] = pin.hex;
  for (let k = 0; k + 1 < pins.length; k++) {
    const a = pins[k];
    const b = pins[k + 1];
    for (let i = a.i + 1; i < b.i; i++) out[i] = fromOklch(mixOklch(a.c, b.c, (i - a.i) / (b.i - a.i)));
  }

  const stepBetween = (a, b) => {
    const span = b.i - a.i;
    const ha = a.c.C < 0.02 ? b.c.h : a.c.h;
    const hb = b.c.C < 0.02 ? a.c.h : b.c.h;
    return { L: (b.c.L - a.c.L) / span, C: (b.c.C - a.c.C) / span, h: hueStep(ha, hb) / span };
  };
  const first = pins[0];
  const last = pins[pins.length - 1];
  const down = gentle(pins.length > 1 ? stepBetween(pins[0], pins[1]) : SINGLE_STEP, first.c.C);
  const up = gentle(pins.length > 1 ? stepBetween(pins[pins.length - 2], last) : SINGLE_STEP, last.c.C);
  for (let i = first.i - 1; i >= 0; i--) out[i] = fromOklch(walk(first.c, down, i - first.i));
  for (let i = last.i + 1; i < count; i++) out[i] = fromOklch(walk(last.c, up, i - last.i));
  return out;
}

// A few colors spread evenly over all the layers (for the layer palettes)
export function spreadLayers(colors, count = LAYER_COUNT) {
  const picks = new Array(count).fill(null);
  colors.forEach((c, k) => { picks[Math.round((k * (count - 1)) / (colors.length - 1))] = c; });
  return autoLayers(picks, count);
}

// The three faces of a box from one color per layer (the front face's
// color): the top lighter, the side darker, so every face reads.
export function layerFaces(fronts) {
  const f = fronts.map(toOklch).map((c) => ({ ...c, L: clamp(c.L, 0.38, 0.84) }));
  const hue = meanHue(f);
  const mid = hexToRgb(fronts[Math.floor(fronts.length / 2)]).map((v) => Math.round(v * 255));
  return {
    top: f.map((c) => fromOklch({ L: c.L + 0.12, C: c.C * 0.8, h: c.h })),
    front: f.map((c) => fromOklch(c)),
    side: f.map((c) => fromOklch({ L: c.L - 0.2, C: c.C * 0.95, h: c.h })),
    edge: fromOklch({ L: 0.97, C: 0.015, h: hue }),
    glow: `rgba(${mid.join(', ')}, 0.4)`,
  };
}

// The average hue, going round the wheel (colorful colors count more)
export function meanHue(colors) {
  let x = 0;
  let y = 0;
  for (const c of colors) {
    x += c.C * Math.cos((c.h * Math.PI) / 180);
    y += c.C * Math.sin((c.h * Math.PI) / 180);
  }
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

// How much of the color wheel the colorful ones cover, in degrees
export function hueSpread(colors) {
  const hues = colors.filter((c) => c.C >= 0.04).map((c) => c.h).sort((a, b) => a - b);
  if (hues.length < 2) return 0;
  let gap = 360 - hues[hues.length - 1] + hues[0];
  for (let i = 1; i < hues.length; i++) gap = Math.max(gap, hues[i] - hues[i - 1]);
  return 360 - gap;
}

export const meanChroma = (colors) => colors.reduce((sum, c) => sum + c.C, 0) / Math.max(colors.length, 1);
