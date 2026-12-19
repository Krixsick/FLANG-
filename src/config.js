// ─────────────────────────────────────────────────────────────
//  World settings — tweak freely.
//  "Map coordinates" = [x, z] on the terrain, from -50 to 50
//  (same as the terrain in Blender). Press P in-game to print
//  where Hammy Boom is standing, in map coordinates.
// ─────────────────────────────────────────────────────────────

export const WORLD_SCALE = 1.6 // terrain is 100 map units → 160 world units
export const PLAYER_HEIGHT = 1.6
export const WALK_SPEED = 4.2
export const RUN_SPEED = 8.5
export const JUMP_SPEED = 7.5
export const GRAVITY = 24
export const WORLD_LIMIT = 76 // invisible wall (world units from centre)

export const GRASS_DENSITY = 5 // clumps per square world unit
export const GRASS_HEIGHT = 0.85

export const LANDMARKS = {
  spawn: [2, 3],
  well: [-35, 16], // top of the big hill
}

export const MUSIC = 'audio/final-duet.mp3' // Final Duet (OMORI), loops
export const FALLBACK_MUSIC = 'audio/meadow.mp3'

// Low golden-hour sun (direction towards the sun).
export const SUN_DIR = [-0.32, 0.16, -0.93]

export const COLORS = {
  zenith: '#6d8fb4',
  horizon: '#f2d29a',
  sunGlow: '#ffc56b',
  fog: '#e2b66c',
  sunLight: '#ffcf8f',
  skyLight: '#ffe1b0',
  groundLight: '#3a2c12',
  grassRoot: '#1c1806',
  grassMid: '#86691a',
  grassTip: '#e9c24a',
  grassTipGreen: '#9a9a2c',
  grassGlow: '#ffcf5a',
  ground: '#5f4c16',
  groundHigh: '#6a5418',
  dirt: '#7a5a34',
  bark: '#6e3f1f',
  leaves: '#4b5a26',
  leavesWarm: '#6b6a24',
}

export const FOG_DENSITY = 0.0085

export const url = (p) => `${import.meta.env.BASE_URL}${p}`
