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
export const MODES = ['build', 'predict', 'hunt', 'missing', 'flash']; // keys 1 to 5; Composite is a toggle (J)
export const DEFAULTS = {
  build: [4, 3, 3],
  huntTarget: 24,
  missingWhich: 'height',
  difficulty: 'upTo8',
  timer: 30,
};
export const HUNT_QUICK_PICKS = [12, 24, 36, 48, 60, 64];
export const TIMER_CHOICES = [15, 30, 60];
export const TIMER_TICKS = 5; // soft tick in each of the last 5 seconds
export const FLASH_SECONDS = [1, 2, 3, 5, 10]; // Flash: how long the box shows, the teacher's choice (3 to start)

// Random box sizes for Predict and Missing side. Big boxes always show as solids.
export const DIFFICULTY = {
  upTo5: { label: 'Up to 5', min: 2, max: 5 },
  upTo8: { label: 'Up to 8', min: 2, max: 8 },
  upTo12: { label: 'Up to 12', min: 2, max: 12 },
  big: { label: 'Big', min: 13, max: 50 },
};

// Units: one cube is always one cubic unit of the chosen kind
// Metric, then customary, small to large. A cube a kilometer or a mile on each
// side is no block to hold, so those units draw the box as a solid only
// (solidOnly: Auto is off while they're chosen).
export const UNITS = {
  units: { menu: 'cubic units', side: ['unit', 'units'], volume: ['cubic unit', 'cubic units'] },
  mm: { menu: 'mm³', side: ['mm', 'mm'], volume: ['mm³', 'mm³'] },
  cm: { menu: 'cm³', side: ['cm', 'cm'], volume: ['cm³', 'cm³'] },
  m: { menu: 'm³', side: ['m', 'm'], volume: ['m³', 'm³'] },
  km: { menu: 'km³', side: ['km', 'km'], volume: ['km³', 'km³'], solidOnly: true },
  in: { menu: 'in³', side: ['in', 'in'], volume: ['in³', 'in³'] },
  ft: { menu: 'ft³', side: ['ft', 'ft'], volume: ['ft³', 'ft³'] },
  yd: { menu: 'yd³', side: ['yd', 'yd'], volume: ['yd³', 'yd³'] },
  mi: { menu: 'mi³', side: ['mi', 'mi'], volume: ['mi³', 'mi³'], solidOnly: true },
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
// Zoom limits, as multiples of the fitted zoom: in far enough to fill the
// window, behind the columns, and out to a small box
export const ZOOM = { min: 0.2, max: 5 };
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
// and side always stay clearly different, so every face reads. A face lists
// 2 or more colors, which shading.js spreads up the layers.
//
// A palette is the teacher's choice of box color. Its accent shows the newest
// layer and the hidden cubes, and its partner colors Composite's Box B. The
// light version of each set is worked out from the dark one (shading.js)
// unless it is written here.
//
// Layer palettes give every layer a color of its own. They list a few colors
// (bottom layer first) that color.js spreads over 12 layers and turns into
// three faces, or a full set of faces. bands: 'spread' stretches the colors
// over however many layers the box has, one color per layer.
export const PALETTES = {
  ocean: {
    name: 'Ocean',
    dark: { top: ['#46BFEA', '#A8F2FF'], front: ['#3540C4', '#3C8CE4'], side: ['#1D1966', '#2656B0'], edge: '#D9F4FF', glow: 'rgba(70, 150, 255, 0.55)' },
    light: { top: ['#D3DEF3', '#EEF3FC'], front: ['#8EA3D3', '#B4C5EA'], side: ['#5B6FA6', '#7D92C6'], edge: '#1B2A41' },
    accent: 'pink', partner: 'gold', third: 'lime',
  },
  mint: {
    name: 'Mint',
    dark: { top: ['#36D9A8', '#B4FFE6'], front: ['#0C9C84', '#25C49C'], side: ['#064F4C', '#0B7D70'], edge: '#DDFFF3', glow: 'rgba(40, 220, 170, 0.42)' },
    accent: 'pink', partner: 'gold', third: 'sky',
  },
  grape: {
    name: 'Grape',
    dark: { top: ['#B08BFF', '#E4D6FF'], front: ['#5F3BD0', '#8E62F0'], side: ['#2E1670', '#52289E'], edge: '#F1E9FF', glow: 'rgba(150, 100, 255, 0.5)' },
    accent: 'pink', partner: 'gold', third: 'lime',
  },
  sunset: {
    name: 'Sunset',
    dark: { top: ['#FFB067', '#FFE2BC'], front: ['#E5582F', '#FF8A45'], side: ['#84261A', '#B93E25'], edge: '#FFEFE2', glow: 'rgba(255, 120, 60, 0.42)' },
    accent: 'cyan', partner: 'sky', third: 'lime',
  },
  berry: {
    name: 'Berry',
    dark: { top: ['#FF7EB8', '#FFD0E6'], front: ['#C92E78', '#F0559E'], side: ['#6E1446', '#A0215F'], edge: '#FFE6F2', glow: 'rgba(255, 80, 160, 0.42)' },
    accent: 'cyan', partner: 'gold', third: 'lime',
  },
  slate: {
    name: 'Slate',
    dark: { top: ['#9DB0C8', '#DCE5F0'], front: ['#4A5A74', '#73839E'], side: ['#222B3C', '#3A4760'], edge: '#EEF3FA', glow: 'rgba(150, 170, 210, 0.35)' },
    accent: 'pink', partner: 'gold', third: 'lime',
  },
  rainbow: {
    name: 'Rainbow',
    bands: 'spread',
    dark: {
      top: ['#FF8A80', '#FFD27A', '#8EF0A8', '#8FD8FF', '#C9B0FF'],
      front: ['#E8453C', '#F29B1E', '#2DBE60', '#2E8FE0', '#7B55E0'],
      side: ['#8E1F1A', '#9A5A08', '#13703A', '#174F8A', '#43278A'],
      edge: '#F6F8FF',
      glow: 'rgba(150, 140, 255, 0.4)',
    },
    accent: 'pearl', partner: 'gold', third: 'sky',
  },
  sunrise: { name: 'Sunrise', bands: 'spread', layers: ['#5B3FD1', '#C2389B', '#F0643A', '#F5B12E'], accent: 'cyan', partner: 'sky', third: 'lime' },
  sea: { name: 'Sea', bands: 'spread', layers: ['#2A3FB8', '#1580C0', '#13A89E', '#5CCB8A'], accent: 'pink', partner: 'gold', third: 'coral' },
  candy: { name: 'Candy', bands: 'spread', layers: ['#E8478F', '#A86AF0', '#4C9CF2', '#3CC7A8'], accent: 'pearl', partner: 'gold', third: 'lime' },
  forest: { name: 'Forest', bands: 'spread', layers: ['#17633F', '#2F9246', '#8CB431', '#E2B13C'], accent: 'pink', partner: 'sky', third: 'coral' },
  // Grays from charcoal at the bottom to near white at the top. (It took the
  // place of Your own colors, 2026-12-05.)
  gray: { name: 'Grayscale', bands: 'spread', layers: ['#444444', '#F2F2F2'], accent: 'pink', partner: 'gold', third: 'sky' },
};
export const PALETTE_NAMES = Object.keys(PALETTES);
// Old saved names
export const PALETTE_ALIASES = { layers: 'rainbow', custom: 'gray' };

// Backgrounds behind everything: a dark and a light version of each. bg is
// the top of the page, bg2 the bottom (and the panels), glow the soft light
// behind the box. grid draws graph paper.
export const BACKGROUNDS = {
  glow: {
    name: 'Glow',
    dark: { bg: '#07090F', bg2: '#0E1221', glow: 'rgba(78, 98, 255, 0.17)' },
    light: { bg: '#F7F4EC', bg2: '#F2EEE4', glow: 'rgba(27, 42, 65, 0.04)' },
  },
  plain: {
    name: 'Plain',
    dark: { bg: '#0B0D13', bg2: '#0B0D13', glow: 'transparent' },
    light: { bg: '#F8F7F3', bg2: '#F8F7F3', glow: 'transparent' },
  },
  ocean: {
    name: 'Ocean',
    dark: { bg: '#03101A', bg2: '#0A2536', glow: 'rgba(40, 170, 230, 0.16)' },
    light: { bg: '#EFF6F8', bg2: '#DCEBF1', glow: 'rgba(30, 120, 170, 0.06)' },
  },
  dusk: {
    name: 'Dusk',
    dark: { bg: '#0E0816', bg2: '#25112C', glow: 'rgba(255, 110, 170, 0.13)' },
    light: { bg: '#FAF1F2', bg2: '#F0DFE7', glow: 'rgba(190, 60, 120, 0.05)' },
  },
  forest: {
    name: 'Forest',
    dark: { bg: '#050F0B', bg2: '#0D2419', glow: 'rgba(70, 210, 140, 0.13)' },
    light: { bg: '#F2F6EE', bg2: '#E1EBDA', glow: 'rgba(40, 120, 60, 0.05)' },
  },
  grid: {
    name: 'Graph paper',
    grid: true,
    dark: { bg: '#0A0E18', bg2: '#0D1220', glow: 'rgba(78, 98, 255, 0.08)', line: 'rgba(160, 190, 255, 0.07)' },
    light: { bg: '#F8F8F3', bg2: '#F3F3EC', glow: 'transparent', line: 'rgba(40, 100, 170, 0.11)' },
  },
};
export const BACKGROUND_NAMES = Object.keys(BACKGROUNDS);

// Accents, partners (Composite's Box B) and thirds (Box C)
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
  lime: {
    dark: { top: ['#B6F07A', '#E6FFC4'], front: ['#56B52A', '#86D646'], side: ['#2A6511', '#438C1F'], edge: '#F1FFE2', glow: 'rgba(140, 230, 80, 0.42)' },
  },
  coral: {
    dark: { top: ['#FF9E8A', '#FFD6CC'], front: ['#E5553F', '#FF7A62'], side: ['#8A2416', '#B93A26'], edge: '#FFEDE8', glow: 'rgba(255, 110, 90, 0.42)' },
  },
};
