// Driftlight's tuning, sector layout and words, all in one place. The view is a fixed
// 1280x720 logical frame; the sector itself is much larger and the camera pans across it.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2600, height: 1800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SHIP_NAME = 'ISV Kestrel';
export const BEST_KEY = 'driftlight.best';

export const SHIP = {
  radius: 11,
  maxSpeed: 360,
  accel: 560,
  /** How far from a body's centre the ship settles when it arrives. */
  orbitGap: 46,
};

export const FUEL = {
  max: 100,
  start: 100,
  /** Fuel burned per world unit travelled under power. */
  burnPerUnit: 1 / 85,
  scanCost: 1,
  surveyCost: 2,
  /** Extra Data a survey earns when the body was scanned first. */
  scanBonus: 5,
  starScoopRate: 7,
  nebulaScoopRate: 3,
  /** Distance beyond the star's edge where its corona can still be scooped. */
  coronaReach: 130,
  lowWarning: 25,
};

/** Seconds a survey channel takes, ship holding position in orbit. */
export const SURVEY_SECONDS = 2.4;

/** The home star: bright, scoopable, and where every expedition starts. */
export const STAR = { x: 1300, y: 900, r: 72, name: 'Driftlight' };

/** Plasma nebulae: drifting inside one tops the tank up slowly. Positions in world units. */
export const NEBULAE = [
  { x: 2140, y: 800, r: 215, hue: 'teal' },
  { x: 720, y: 960, r: 195, hue: 'violet' },
];

/**
 * The nine bodies of the sector, hand-placed so a route between neighbours is a real
 * choice. `data` is what a full survey logs; `hint` is what a scan reports; `findings`
 * are the discovery lines a survey can write into the log (one is picked per seed).
 */
export const BODY_DEFS = [
  {
    type: 'ocean', x: 420, y: 380, r: 62, data: 45,
    hint: 'liquid oceans under a banded sky',
    findings: [
      'Tide-locked reefs hum at 40 Hz. Something down there is keeping time.',
      'Bioluminescent plankton spell the coastline in green fire after dark.',
      'A warm current circles the whole planet, carrying seeds of black coral.',
    ],
  },
  {
    type: 'desert', x: 880, y: 240, r: 54, data: 35,
    hint: 'dry seas of glass sand',
    findings: [
      'Glass dunes ring like bells when the night wind crosses them.',
      'A buried river still runs, three hundred metres under the sand.',
      'Salt flats mirror the star so well the ship logged two sunrises.',
    ],
  },
  {
    type: 'gasgiant', x: 1750, y: 300, r: 84, data: 55,
    hint: 'a ringed giant with a storm older than charts',
    findings: [
      'The great storm has a calm eye exactly one moon wide. No one knows why.',
      'Ring ice is pure enough to read a newspaper through, a kilometre down.',
      'Lightning in the upper bands spells the same pattern every nine hours.',
    ],
  },
  {
    type: 'ice', x: 2280, y: 430, r: 56, data: 40,
    hint: 'a frozen shell over dark water',
    findings: [
      'Under the ice: an ocean, and in it, slow shapes that avoid the light.',
      'The cracks sing as they heal. The crew recorded an hour of it.',
      'A geyser threw a plume clear into orbit. Samples taste of iron and mint.',
    ],
  },
  {
    type: 'volcanic', x: 2380, y: 1080, r: 58, data: 50,
    hint: 'a young world still building itself',
    findings: [
      'A new island rose while the ship watched. It is already growing moss.',
      'Lava tubes run in perfect hexagons. Geology does not do hexagons.',
      'Obsidian spires cool into chimes. The whole ridge plays one low note.',
    ],
  },
  {
    type: 'jungle', x: 1980, y: 1450, r: 60, data: 48,
    hint: 'canopy from pole to pole',
    findings: [
      'The canopy breathes as one forest. Sensors read a single slow pulse.',
      'Rain here falls upward at dusk, feeding clouds that never empty.',
      'A flower the size of a shuttle opened for exactly one minute. It was enough.',
    ],
  },
  {
    type: 'crystal', x: 1350, y: 1520, r: 52, data: 52,
    hint: 'crystalline growths of unknown age',
    findings: [
      'The crystals store light and replay it at night: last century, on loop.',
      'Every shard points at the same empty patch of sky. Nothing is there. Yet.',
      'Struck gently, the largest crystal answers in the ship’s own call sign.',
    ],
  },
  {
    type: 'station', x: 620, y: 1330, r: 40, data: 60,
    hint: 'a derelict station, power long gone',
    findings: [
      'The derelict’s log ends mid-sentence: “—they were never lost, they were—”',
      'Its garden ring still grows, a century untended, lit by emergency lamps.',
      'A docking clamp holds a ship with no registry and no dust on it at all.',
    ],
  },
  {
    type: 'ruins', x: 300, y: 820, r: 57, data: 58,
    hint: 'ruins older than any chart',
    findings: [
      'The ruin rings are a calendar, and they are still counting down.',
      'Every doorway faces the star. Every shadow points somewhere else.',
      'A stone choir stall amplifies whispers across a kilometre of plain.',
    ],
  },
];

/** Name pieces for the sector's bodies: a body's name is A + B, drawn from the seed. */
export const NAME_A = ['Pel', 'Tha', 'Ori', 'Kes', 'Vel', 'Mir', 'An', 'Dor', 'Sel', 'Ix', 'Tar', 'Nym'];
export const NAME_B = ['agia', 'ora', 'eth', 'une', 'aris', 'ion', 'ara', 'os', 'ira', 'ume', 'ath', 'essa'];

/** Display names for body types, shown after a scan. */
export const TYPE_NAMES = {
  ocean: 'Ocean world',
  desert: 'Desert world',
  gasgiant: 'Ringed gas giant',
  ice: 'Ice world',
  volcanic: 'Volcanic world',
  jungle: 'Jungle world',
  crystal: 'Crystal world',
  station: 'Derelict station',
  ruins: 'Ancient ruin world',
};

export const PALETTE = {
  spaceTop: '#04060f',
  spaceBottom: '#0a1730',
  teal: '#3fe0c5',
  tealDim: '#1d7a6b',
  amber: '#ffb454',
  amberDeep: '#e07f2e',
  text: '#d9e6f7',
  muted: '#8296b8',
  faint: '#55688c',
  danger: '#ff6b6b',
  panel: 'rgba(8, 16, 34, 0.82)',
  panelEdge: 'rgba(63, 224, 197, 0.35)',
  logPanel: 'rgba(6, 12, 26, 0.78)',
};

export const FONT_UI = '"Segoe UI", system-ui, -apple-system, sans-serif';
export const FONT_TITLE = 'Georgia, "Times New Roman", serif';
export const FONT_MONO = 'ui-monospace, "Cascadia Mono", Consolas, monospace';
