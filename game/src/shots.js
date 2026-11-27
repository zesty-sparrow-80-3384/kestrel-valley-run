// Kestrel Valley Run — screenshot staging. The game reads ?shot= from the
// URL and poses itself deterministically, so the four screenshots are real
// renders of the game's own code, reproducible from shots.json.
import { CONFIG } from './config.js';

// stageShot(game, shot): put the game into the pose a screenshot needs.
// 'start'  — title screen over the valley, autopilot flying.
// 'play'   — mid-flight in leg 1, two rings ahead, full HUD (the cover).
// 'pass'   — leg 3, the mountain pass in storm, balloon in frame.
// 'end'    — the LANDED screen, grade S, full stats.
export function stageShot(game, shot) {
  const plane = game.plane;
  // Freeze the clock where the pose wants it BEFORE staging, so banners
  // pushed during staging age from the right time: the play shot at
  // golden hour, the pass shot deeper into the storm.
  game.time = shot === 'pass' ? 40 : 12;
  switch (shot) {
    case 'play':
      game.startRun();
      game.frozen = true; // hold the pose — the plane must not fly
      // into the next ring while the screenshot is taken.
      game.banners = []; // no GO! banner on the cover
      plane.z = 520;
      plane.alt = 120;
      plane.x = -0.1;
      plane.speed = CONFIG.SPEED_CRUISE;
      game.mode = 'playing';
      game.hideOverlays();
      break;
    case 'pass':
      game.startRun();
      game.frozen = true;
      game.banners = [];
      plane.z = 2560;
      plane.alt = 150;
      plane.x = 0.15;
      plane.speed = 250;
      // Bank a few rings as passed so the HUD reads mid-run:
      // 9 rings x 100 + 2 leg clears x 250 = 1400.
      game.track.rings.forEach((r) => { if (r.z < 2560) { r.passed = true; r.result = 'hit'; } });
      game.score = 1400;
      game.legIndex = 2; // the HUD's leg number must match the leg name
      game.banner('LEG 3 — MOUNTAIN PASS', '+250 LEG CLEAR', 2.6, 32, CONFIG.HUD_AMBER);
      game.mode = 'playing';
      game.hideOverlays();
      break;
    case 'end':
      game.startRun();
      game.banners = [];
      game.score = 2350;
      game.stats.rings = 11;
      game.stats.nearMiss = 2;
      game.stats.crashes = 0;
      game.stats.timeSec = 142;
      game.grade = 'S';
      game.legIndex = 2; // the HUD's leg number must match the leg name
      // Make the HUD behind the panel agree: 11 rings banked, on the
      // runway, stopped.
      game.track.rings.forEach((r, i) => { if (i < 11) { r.passed = true; r.result = 'hit'; } });
      plane.z = CONFIG.RUNWAY_END;
      plane.alt = 0;
      plane.speed = 0;
      game.mode = 'landed';
      game.showEndOverlay(true);
      break;
    case 'start':
    default:
      game.mode = 'title';
      game.showTitleOverlay();
      break;
  }
}
