// Sunset Circuit GP — shared tuning and track layout.
// Every number here is original to this game: the circuit shape, the four
// cars and how they feel were picked for this entry, not copied from anywhere.

export const WORLD = { width: 1600, height: 1000 };

// The circuit centreline, as control points for a closed Catmull-Rom loop.
// The shape is a paperclip with a sting: a long bottom straight, a fast
// right-hand sweeper, a tight hairpin at the top right, an S through the
// middle of the top straight, and a second hairpin down the left side.
export const TRACK_POINTS = [
  [260, 760],
  [620, 810],
  [1020, 800],
  [1330, 700],
  [1450, 480],
  [1380, 250],
  [1150, 150],
  [930, 190],
  [800, 300],
  [640, 170],
  [420, 170],
  [240, 300],
  [170, 540],
  [190, 690],
];

export const ROAD_HALF_WIDTH = 56;
export const TOTAL_LAPS = 3;

// Four cars, told apart by silhouette and colour. The player picks one of
// the first three on the title screen; the fourth is AI-only.
export const CAR_DEFS = [
  {
    id: 'ember',
    name: 'Ember Comet',
    body: '#e8442e',
    roof: '#7d1a10',
    stripe: '#ffd23f',
    nose: 'pointed',
    topSpeed: 335,
    accel: 235,
    grip: 1.0,
    aiSkill: 0.0,
  },
  {
    id: 'azure',
    name: 'Azure Dart',
    body: '#2e7de8',
    roof: '#123a6e',
    stripe: '#ffffff',
    nose: 'rounded',
    topSpeed: 325,
    accel: 250,
    grip: 1.06,
    aiSkill: 0.0,
  },
  {
    id: 'lime',
    name: 'Lime Bolt',
    body: '#7dc72a',
    roof: '#2f5210',
    stripe: '#17301a',
    nose: 'flat',
    topSpeed: 345,
    accel: 220,
    grip: 0.94,
    aiSkill: 0.0,
  },
  {
    id: 'violet',
    name: 'Violet Wasp',
    body: '#8a4fd0',
    roof: '#3d1c63',
    stripe: '#ffd23f',
    nose: 'pointed',
    topSpeed: 330,
    accel: 240,
    grip: 1.0,
    aiSkill: 0.0,
  },
];

// The AI field: three rivals with different pace and different mistakes.
export const AI_DEFS = [
  { def: 0, skill: 0.97, aggression: 0.9, name: 'Mara' },
  { def: 1, skill: 0.94, aggression: 0.7, name: 'Juno' },
  { def: 3, skill: 0.99, aggression: 1.0, name: 'Kite' },
];

export const PHYSICS = {
  // px/s^2, px/s and radians/s, tuned so braking early into the hairpins pays.
  engineAccel: 250,
  brakeAccel: 420,
  reverseAccel: 140,
  maxReverse: 90,
  drag: 0.22,
  rollingDrag: 14,
  steerRate: 2.6,
  steerAtSpeed: 0.55,
  offTrackGrip: 0.45,
  offTrackDrag: 1.5,
  driftThreshold: 0.62,
  driftGripLoss: 0.55,
  collisionPush: 130,
};

export const COLOURS = {
  grassLight: '#5da24a',
  grassDark: '#548f42',
  asphalt: '#3a3f46',
  asphaltEdge: '#2c3036',
  centreLine: '#e8e4d2',
  curbRed: '#d8402e',
  curbWhite: '#f2efe4',
  sand: '#c9a86a',
  water: '#3f7fae',
  sky: '#1c2433',
  hudPanel: 'rgba(12, 16, 24, 0.72)',
  hudText: '#f5f1e6',
  hudAccent: '#ffd23f',
};
