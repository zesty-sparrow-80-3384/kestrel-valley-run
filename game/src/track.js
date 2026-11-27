// Kestrel Valley Run — the valley itself. Builds the whole track from one
// seed, so every run (and every screenshot) flies the same valley.
import { CONFIG } from './config.js';

// mulberry32: a tiny seeded RNG. Same seed, same valley, every time.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Track {
  constructor(seed = 1) {
    this.rng = mulberry32(seed);
    this.segments = []; // { z, centerX, elev, curve }
    this.rings = []; // { z, x, alt, r, passed, result }
    this.obstacles = []; // { z, x, alt, r, kind: 'balloon' | 'spire', h }
    this.build();
  }

  build() {
    const { SEG_LEN, SEGMENTS, LEGS } = CONFIG;
    const rng = this.rng;
    let centerX = 0;
    let elev = 0;
    let curve = 0;
    // Gentle wandering valley: the curve and the ground drift slowly, with
    // one smooth hump per leg so the horizon keeps moving.
    for (let i = 0; i < SEGMENTS; i++) {
      const z = i * SEG_LEN;
      const leg = LEGS.find((l) => z >= l.from && z < l.to) || LEGS[2];
      const legT = (z - leg.from) / (leg.to - leg.from);
      curve += (rng() - 0.5) * 0.06;
      curve = Math.max(-0.5, Math.min(0.5, curve * 0.98));
      centerX += curve * SEG_LEN * 0.55;
      centerX = Math.max(-260, Math.min(260, centerX));
      elev = 26 * Math.sin(legT * Math.PI) + 8 * Math.sin(i * 0.11);
      this.segments.push({ z, centerX, elev, curve });
    }
    // Rings: four per leg, spread so the player is always lining up the
    // next one. Ring height wanders between low and high sky.
    for (const leg of LEGS) {
      for (let k = 0; k < leg.rings; k++) {
        const t = (k + 0.5) / leg.rings;
        const z = leg.from + t * (leg.to - leg.from);
        this.rings.push({
          z,
          x: (rng() - 0.5) * 1.1,
          alt: 55 + rng() * 130,
          r: 42,
          passed: false,
          result: null,
        });
      }
    }
    // Obstacles: balloons drift in the sky, spires grow out of the ground.
    // Never on top of a ring — the player must choose: ring or dodge.
    for (const leg of LEGS) {
      for (let k = 0; k < leg.balloons; k++) {
        const z = leg.from + rng() * (leg.to - leg.from);
        this.obstacles.push({ z, x: (rng() - 0.5) * 1.5, alt: 60 + rng() * 150, r: 30, kind: 'balloon', h: 0 });
      }
      for (let k = 0; k < leg.spires; k++) {
        const z = leg.from + rng() * (leg.to - leg.from);
        this.obstacles.push({ z, x: (rng() - 0.5) * 1.6, alt: 0, r: 26, kind: 'spire', h: 70 + rng() * 110 });
      }
    }
    this.obstacles.sort((a, b) => a.z - b.z);
  }

  segmentAt(z) {
    const i = Math.max(0, Math.min(CONFIG.SEGMENTS - 1, Math.floor(z / CONFIG.SEG_LEN)));
    return this.segments[i];
  }

  groundAt(z) {
    return this.segmentAt(z).elev;
  }

  centerAt(z) {
    return this.segmentAt(z).centerX;
  }

  legAt(z) {
    return CONFIG.LEGS.find((l) => z >= l.from && z < l.to) || CONFIG.LEGS[2];
  }

  legIndex(z) {
    const i = CONFIG.LEGS.findIndex((l) => z >= l.from && z < l.to);
    return i === -1 ? 2 : i;
  }

  nextRing(z) {
    return this.rings.find((r) => !r.passed && r.z > z) || null;
  }

  ringsPassed() {
    return this.rings.filter((r) => r.passed).length;
  }
}
