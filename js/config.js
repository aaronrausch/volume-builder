// Every limit, timing and color lives here, so a change starts in one place.

// Box sizes
export const CUBE_LIMIT = 12;   // Up to this many per side, the box is drawn as separate cubes
export const MAX_SIDE = 100;    // Largest side the controls allow
export const MIN_SIDE = 1;
export const HUNT_MAX = 1000;   // Largest Hunt target volume
export const LAYERS_MAX = 24;   // Above this height, "Separate layers" is hidden
export const LAYER_GAP = 0.5;   // Separate layers: the gap between layers, in cubes

// Motion: one easing curve and a small set of durations (milliseconds)
export const EASE = [0.22, 1, 0.36, 1];
export const DURATION = {
  ui: 150,         // buttons, panel crossfades
  small3d: 250,    // cubes fading and scaling in or out
  crossfade: 400,  // cubes <-> solid when a side crosses CUBE_LIMIT
  layers: 400,     // separate or join layers
  camera: 500,     // view buttons, auto-fit
  split: 500,      // Composite split or join
  count: 400,      // numbers counting to a new value
};

// Build animation (seconds at Normal speed). See buildTimeline in math.js.
export const BUILD = {
  oneAtATimeMax: 30,     // bases with this many cubes or fewer drop one cube at a time; bigger ones, one row at a time
  baseSpread: 3,         // the base's drops are spread over about this long...
  itemGap: [0.12, 0.5],  // ...with this much time between drops, so the base takes about 2 to 4 s
  drop: 0.4,             // one cube or layer falling into place
  dropHeight: 1.2,       // how far above its place it starts, in cubes
  layerGap: 0.6,         // time between layers, before shrinking for tall boxes
  lead: 0.25,            // the old box clears away first
  end: 0.4,              // the accent color fades back at the end
  solidBase: 1,          // solid: the base slab sweeps across the floor
  solidRisePerLayer: 0.2,
  solidRise: [2, 4],     // the solid rises to full height in this long, however tall
  maxSeconds: 8,         // no build runs longer than this at Normal speed
};
export const SPEEDS = { slow: 2, normal: 1, fast: 0.4 }; // multiplies every build time

// Modes
export const MODES = ['build', 'predict', 'hunt', 'composite', 'missing'];
export const DEFAULTS = {
  build: [4, 3, 3],
  composite: { a: [4, 3, 2], b: [2, 3, 4], attach: 'right' },
  huntTarget: 24,
  missingWhich: 'height',
  difficulty: 'upTo8',
  timer: 30,
};
export const HUNT_QUICK_PICKS = [12, 24, 36, 48, 60, 64];
export const TIMER_CHOICES = [15, 30, 60];
export const TIMER_TICKS = 5; // soft tick in each of the last 5 seconds

// Random box sizes for Predict and Missing side. Big boxes always show as solids.
export const DIFFICULTY = {
  upTo5: { label: 'Up to 5', min: 2, max: 5 },
  upTo8: { label: 'Up to 8', min: 2, max: 8 },
  upTo12: { label: 'Up to 12', min: 2, max: 12 },
  big: { label: 'Big', min: 13, max: 50 },
};

// Units: one cube is always one cubic unit of the chosen kind
export const UNITS = {
  units: { menu: 'cubic units', side: ['unit', 'units'], volume: ['cubic unit', 'cubic units'] },
  cm: { menu: 'cm³', side: ['cm', 'cm'], volume: ['cm³', 'cm³'] },
  in: { menu: 'in³', side: ['in', 'in'], volume: ['in³', 'in³'] },
  ft: { menu: 'ft³', side: ['ft', 'ft'], volume: ['ft³', 'ft³'] },
};

// Solid grid: a line every 1, 5 or 10 units, whichever keeps lines at least this far apart on screen
export const GRID_MIN_PX = 8;
export const GRID_OPACITY = 0.3;

// Rendering
export const MAX_PIXEL_RATIO = 2;
export const CUBE_GAP = 0.07;   // thin gap between cubes, as a fraction of one cube
// Auto-fit: the shape fills this share of the stage's width or height, whichever
// is tighter. With its side labels, that's about 70% of the stage. Its center sits
// this far down the stage, leaving room for the view buttons underneath.
export const FIT = { width: 0.6, height: 0.56, centerY: 0.47 };
// Zoom limits, as multiples of the fitted zoom
export const ZOOM = { min: 0.45, max: 1.6 };
// The textbook view: turned toward the right side and tilted down to show the top (degrees)
export const START_VIEW = { turn: 35, tilt: 28 };

// Sound
export const MAX_CLICKS_PER_SECOND = 12;

// Saved in localStorage. Nothing else is stored.
export const STORAGE_KEY = 'volume-builder.settings';

// Colors
export const THEME_NAMES = ['dark', 'light'];
export const PAPER = '#F7F4EC';  // the light version's background
export const INK = '#0A0D16';

// Cube colors. Each face (top, front, side) runs from its bottom-layer color
// to its top-layer color, so the box glows lighter toward the top. Top, front
// and side always stay clearly different, so every face reads. A face has 2
// colors (a smooth run) or 5 (shading.js spreads them up the layers).
//
// A palette is the teacher's choice of box color. Its accent shows the newest
// layer and the hidden cubes, and its partner colors Composite's Box B. The
// light version of each set is worked out from the dark one (shading.js)
// unless it is written here. bands: every layer gets one color.
export const PALETTES = {
  ocean: {
    name: 'Ocean',
    dark: { top: ['#46BFEA', '#A8F2FF'], front: ['#3540C4', '#3C8CE4'], side: ['#1D1966', '#2656B0'], edge: '#D9F4FF', glow: 'rgba(70, 150, 255, 0.55)' },
    light: { top: ['#D3DEF3', '#EEF3FC'], front: ['#8EA3D3', '#B4C5EA'], side: ['#5B6FA6', '#7D92C6'], edge: '#1B2A41' },
    accent: 'pink', partner: 'gold',
  },
  mint: {
    name: 'Mint',
    dark: { top: ['#36D9A8', '#B4FFE6'], front: ['#0C9C84', '#25C49C'], side: ['#064F4C', '#0B7D70'], edge: '#DDFFF3', glow: 'rgba(40, 220, 170, 0.42)' },
    accent: 'pink', partner: 'gold',
  },
  grape: {
    name: 'Grape',
    dark: { top: ['#B08BFF', '#E4D6FF'], front: ['#5F3BD0', '#8E62F0'], side: ['#2E1670', '#52289E'], edge: '#F1E9FF', glow: 'rgba(150, 100, 255, 0.5)' },
    accent: 'pink', partner: 'gold',
  },
  sunset: {
    name: 'Sunset',
    dark: { top: ['#FFB067', '#FFE2BC'], front: ['#E5582F', '#FF8A45'], side: ['#84261A', '#B93E25'], edge: '#FFEFE2', glow: 'rgba(255, 120, 60, 0.42)' },
    accent: 'cyan', partner: 'sky',
  },
  berry: {
    name: 'Berry',
    dark: { top: ['#FF7EB8', '#FFD0E6'], front: ['#C92E78', '#F0559E'], side: ['#6E1446', '#A0215F'], edge: '#FFE6F2', glow: 'rgba(255, 80, 160, 0.42)' },
    accent: 'cyan', partner: 'gold',
  },
  layers: {
    name: 'Layers',
    bands: true,
    dark: {
      top: ['#FF8A80', '#FFD27A', '#8EF0A8', '#8FD8FF', '#C9B0FF'],
      front: ['#E8453C', '#F29B1E', '#2DBE60', '#2E8FE0', '#7B55E0'],
      side: ['#8E1F1A', '#9A5A08', '#13703A', '#174F8A', '#43278A'],
      edge: '#F6F8FF',
      glow: 'rgba(150, 140, 255, 0.4)',
    },
    accent: 'pearl', partner: 'gold',
  },
};
export const PALETTE_NAMES = Object.keys(PALETTES);

// Accents and partners
export const ROLE_COLORS = {
  pink: {
    dark: { top: ['#FF8FC2', '#FFC9E1'], front: ['#D93C7B', '#FF5FA2'], side: ['#831C50', '#BC2F72'], edge: '#FFE3F0', glow: 'rgba(255, 79, 163, 0.55)' },
    light: { top: ['#F2C9AB', '#FBE6D6'], front: ['#D98A57', '#E9AA80'], side: ['#A9480E', '#C46A32'], edge: '#4A1F06' },
  },
  cyan: {
    dark: { top: ['#5CE1F5', '#C4F6FF'], front: ['#0E9DC4', '#2CC6E8'], side: ['#08516A', '#0F7896'], edge: '#E2FBFF', glow: 'rgba(60, 210, 245, 0.5)' },
  },
  pearl: {
    dark: { top: ['#E9EEF8', '#FFFFFF'], front: ['#C3CCDD', '#E9EDF5'], side: ['#7D889F', '#A6B0C4'], edge: '#FFFFFF', glow: 'rgba(200, 210, 255, 0.45)' },
  },
  gold: {
    dark: { top: ['#FFDB7A', '#FFF1C4'], front: ['#EFA235', '#FFD166'], side: ['#9E5C16', '#D68B28'], edge: '#FFF5DA', glow: 'rgba(255, 176, 70, 0.45)' },
    light: { top: ['#FFE48A', '#FFF3C4'], front: ['#F5C536', '#FFD84D'], side: ['#C99A12', '#DDB12A'], edge: '#5C4600' },
  },
  sky: {
    dark: { top: ['#7CCBFF', '#CDEBFF'], front: ['#2F7FE0', '#5AA8F5'], side: ['#173F87', '#2462B8'], edge: '#E6F4FF', glow: 'rgba(90, 170, 255, 0.45)' },
  },
};
