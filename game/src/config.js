// MOTHLIGHT — every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends
// on the screen size. All art is generated illustration on pure black, drawn additively
// so the black vanishes into the grove.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const MOTH = {
  width: 108,
  height: 100,
  speed: 420,
  accel: 2600,
  friction: 5.2,
  invulnerable: 1.6,
  dashSpeed: 980,
  dashTime: 0.16,
  dashCooldown: 1.1,
  fireInterval: 0.16,
  boltSpeed: 760,
};

export const LIVES = 3;
export const MAX_LIVES = 5;

export const WASP = {
  width: 84,
  height: 84,
  speed: 150,
  speedPerWave: 16,
  sineAmp: 46,
  sineFreq: 2.6,
  points: 50,
};

export const BAT = {
  width: 106,
  height: 64,
  speed: 210,
  speedPerWave: 18,
  diveSpeed: 340,
  points: 75,
};

export const BOSS = {
  width: 150,
  height: 260,
  hp: 20,
  hpPerWave: 2,
  speed: 60,
  spitInterval: 1.7,
  sporeSpeed: 230,
  points: 500,
};

export const ORB = {
  size: 46,
  fallSpeed: 42,
  points: 25,
  interval: 1.15,
};

export const LANTERN = {
  size: 52,
  fallSpeed: 55,
  spreadSeconds: 8,
};

export const HEART = {
  size: 44,
  fallSpeed: 50,
};

export const COMBO = {
  window: 2.5,
  max: 5,
  nearMissRadius: 46,
  nearMissPoints: 15,
};

/** Enemies per wave: budget grows, and every third wave a gloomshroom boss arrives. */
export const WAVE = {
  baseBudget: 8,
  budgetPerWave: 5,
  spawnInterval: 0.55,
  minInterval: 0.22,
  clearBonus: 100,
  breather: 2.2,
};

/** Ambient pollen motes drifting through the grove, always, so no frame is empty. */
export const MOTES = 70;

export const PALETTE = {
  backdrop: '#070d16',
  hudBand: 'rgba(4, 10, 18, 0.55)',
  panel: 'rgba(6, 14, 24, 0.82)',
  panelEdge: '#2e5f6e',
  text: '#fff3d6',
  muted: '#9fd8c9',
  gold: '#ffc46b',
  cyan: '#7fe7ff',
  magenta: '#ff5fd2',
  violet: '#b07cff',
  green: '#8dff5f',
  red: '#ff5a6e',
  bolt: '#ffe9a8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'mothlight.best';
