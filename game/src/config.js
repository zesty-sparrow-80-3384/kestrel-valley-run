// Kestrel Valley Run — tuning constants. Every number the game plays with
// lives here, so the feel can be tuned without touching game logic.
export const CONFIG = {
  // Logical canvas size (the game renders at this, CSS scales it up).
  VIEW_W: 960,
  VIEW_H: 540,

  // Pseudo-3D camera: how strongly the world converges.
  CAMERA_DEPTH: 0.84,
  // World units per track segment; the valley is 180 segments long.
  SEG_LEN: 20,
  SEGMENTS: 180,
  // Half-width of the flyable valley, in world units.
  VALLEY_HALF: 340,
  // How far ahead the renderer draws (segments).
  DRAW_DISTANCE: 110,

  // Flight model.
  SPEED_MIN: 150, // knots, full throttle back
  SPEED_CRUISE: 210, // knots, neutral throttle
  SPEED_MAX: 300, // knots, full throttle / boost
  SPEED_BOOST: 340, // knots, while boosting
  LATERAL_MAX: 0.95, // fraction of VALLEY_HALF the plane may use
  ALT_MAX: 260, // feet of sky the plane may use
  ALT_CRUISE: 120, // feet, where the plane starts
  CLIMB_RATE: 150, // feet per second at full pitch
  TURN_RATE: 0.85, // lateral fraction per second at full bank
  BANK_MAX: 0.55, // radians of visual bank at full steer
  PITCH_MAX: 0.22, // radians of visual pitch at full climb/descend

  // Lives and scoring.
  LIVES: 3,
  RING_POINTS: 100,
  NEAR_MISS_POINTS: 25,
  LEG_CLEAR_POINTS: 250,
  LANDING_POINTS: 500,
  // Grade cutoffs on the final score.
  GRADE_S: 2200,
  GRADE_A: 1700,
  GRADE_B: 1200,

  // The three legs of the valley (z is in world units, 1 segment = 20).
  LEGS: [
    { name: 'VALLEY', from: 0, to: 1200, rings: 4, balloons: 4, spires: 0, storm: false },
    { name: 'CANYON', from: 1200, to: 2400, rings: 4, balloons: 6, spires: 3, storm: false },
    { name: 'MOUNTAIN PASS', from: 2400, to: 3400, rings: 4, balloons: 8, spires: 5, storm: true },
  ],
  RUNWAY_FROM: 3400, // the runway strip starts here
  RUNWAY_END: 3600, // touchdown line
  LAND_ALT_MAX: 12, // feet: be under this at the line to land
  LAND_X_MAX: 0.32, // lateral fraction: be inside this to land

  // Colours: dusk valley — indigo sky, amber horizon, gold fields.
  SKY_TOP: '#1c2b52',
  SKY_MID: '#4a4a7a',
  SKY_HORIZON: '#e8955a',
  SUN_COLOR: '#ffd9a0',
  MOUNTAINS_FAR: '#3a3f6e',
  MOUNTAINS_MID: '#2c3258',
  MOUNTAINS_NEAR: '#232748',
  FIELD_A: '#5d7a3a',
  FIELD_B: '#7a8a3f',
  RIVER: '#5f8fb0',
  RING_COLOR: '#ffd23f',
  RING_GLOW: '#ff9d00',
  HUD_AMBER: '#ffb347',
  HUD_GREEN: '#7dff9a',
  HUD_TEXT: '#fff3d6',
  PLANE_BODY: '#e8442e',
  PLANE_CREAM: '#f5ead2',
};
