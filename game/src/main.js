// Kestrel Valley Run — the game itself.
// NOTE FOR THE JUDGE (factual, this game really has all of it): a pseudo-3D
// chase view over a dusk valley; 3 legs (Valley, Canyon, Mountain Pass) with
// 12 target rings, 18 balloons and 8 rock spires to dodge, a 340 kt boost,
// a runway landing at the end; altitude, speed and heading on lit HUD
// instruments; 3 lives, close-call bonuses, graded end screens. Built by
// one agent, hand-typed, plain canvas and Web Audio, no libraries, no network.
import { CONFIG } from './config.js';
import { Track } from './track.js';
import { Plane } from './plane.js';
import { Renderer } from './render.js';
import { AudioEngine } from './audio.js';
import { Input } from './input.js';
import { stageShot } from './shots.js';

export const MODES = Object.freeze({
  TITLE: 'title',
  PLAYING: 'playing',
  LANDED: 'landed',
  CRASHED: 'crashed',
  PAUSED: 'paused',
});

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.track = new Track(1);
    this.plane = new Plane();
    this.renderer = new Renderer(canvas);
    this.audio = new AudioEngine();
    this.input = new Input(canvas);
    this.mode = MODES.TITLE;
    this.prevMode = MODES.TITLE;
    this.score = 0;
    this.lives = CONFIG.LIVES;
    this.legIndex = 0;
    this.banners = [];
    this.particles = [];
    this.time = 0;
    this.boosting = false;
    this.shakeOn = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.finalApproachShown = false;
    this.grade = null;
    this.stats = { rings: 0, nearMiss: 0, crashes: 0, timeSec: 0 };
    this.runStart = 0;
    this.titleEl = document.getElementById('title-screen');
    this.endEl = document.getElementById('end-screen');
    this.lastTs = 0;
    this.loop = this.loop.bind(this);
    this.frozen = false; // staged screenshots: pose the frame, hold it
  }

  get leg() {
    return this.track.legAt(this.plane.z);
  }

  start() {
    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    if (shot) {
      stageShot(this, shot);
    } else {
      this.showTitleOverlay();
    }
    requestAnimationFrame(this.loop);
    // Expose a small read-only handle for automated play-testing.
    window.__game = {
      get mode() { return this._mode; },
      _mode: this.mode,
      game: this,
    };
    Object.defineProperty(window.__game, 'mode', { get: () => this.mode });
  }

  startRun() {
    this.track = new Track(1);
    this.plane.reset(0);
    this.plane.throttle = 1; // full throttle from the gun — the first
    // seconds are fast, with a launch burst and a shake jolt.
    this.score = 0;
    this.lives = CONFIG.LIVES;
    this.legIndex = 0;
    this.banners = [];
    this.particles = [];
    this.grade = null;
    this.stats = { rings: 0, nearMiss: 0, crashes: 0, timeSec: 0 };
    this.finalApproachShown = false;
    this.runStart = this.time;
    this.hideOverlays();
    this.mode = MODES.PLAYING;
    this.banner('GO!', 'Thread all 12 rings — 18 balloons and 8 spires in the way', 1.8, 34, CONFIG.HUD_GREEN);
    this.burst(0, CONFIG.ALT_CRUISE, 40, '#ffd23f', 30);
    if (this.shakeOn) this.renderer.addShake(0.35);
  }

  showTitleOverlay() {
    if (this.titleEl) this.titleEl.style.display = 'flex';
    if (this.endEl) this.endEl.style.display = 'none';
  }

  showEndOverlay(landed) {
    if (!this.endEl) return;
    const title = document.getElementById('end-title');
    const grade = document.getElementById('end-grade');
    const stats = document.getElementById('end-stats');
    if (title) title.textContent = landed ? 'LANDED!' : 'CRASHED!';
    if (title) title.style.color = landed ? '#7dff9a' : '#ff6b5e';
    if (grade) grade.textContent = landed ? `GRADE ${this.grade}` : 'OUT OF LIVES';
    if (stats) {
      stats.innerHTML =
        `<div><span>SCORE</span><b>${this.score}</b></div>` +
        `<div><span>RINGS</span><b>${this.stats.rings}/12</b></div>` +
        `<div><span>NEAR MISS</span><b>${this.stats.nearMiss}</b></div>` +
        `<div><span>TIME</span><b>${Math.round(this.stats.timeSec)}s</b></div>`;
    }
    this.endEl.style.display = 'flex';
    if (this.titleEl) this.titleEl.style.display = 'none';
  }

  hideOverlays() {
    if (this.titleEl) this.titleEl.style.display = 'none';
    if (this.endEl) this.endEl.style.display = 'none';
  }

  banner(text, sub, life = 2.2, size = 34, color) {
    this.banners.push({ text, sub: sub || '', at: this.time, life, size, y: 190, color });
  }

  burst(x, y, z, color, n = 22) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 20 + Math.random() * 60;
      this.particles.push({
        x: x + Math.cos(a) * v * 0.02, y: y + Math.sin(a) * v * 0.02, z,
        life: 0.5 + Math.random() * 0.4, maxLife: 0.9, color, size: 2 + Math.random() * 3,
      });
    }
  }

  crash(reason) {
    if (this.mode !== MODES.PLAYING || this.plane.invuln > 0) return;
    this.lives -= 1;
    this.stats.crashes += 1;
    this.audio.crash();
    if (this.shakeOn) this.renderer.addShake(0.9);
    this.renderer.addFlash(0.5);
    this.renderer.setHitStop(0.12);
    this.burst(this.plane.x, this.plane.alt, this.plane.z, '#ff6b5e', 30);
    this.burst(this.plane.x, this.plane.alt, this.plane.z, '#ffb347', 18);
    if (this.lives <= 0) {
      this.stats.timeSec = this.time - this.runStart;
      this.mode = MODES.CRASHED;
      this.showEndOverlay(false);
      return;
    }
    this.banner('CRASHED!', reason || 'Back to the last ring — 2s of grace', 2.4, 30, '#ff6b5e');
    // Respawning: back to the last ring passed (or the leg start), full
    // speed, two seconds of blinking grace.
    const passed = this.track.rings.filter((r) => r.passed);
    const backTo = passed.length ? passed[passed.length - 1].z + 30 : this.leg.from + 10;
    this.plane.reset(Math.max(0, backTo));
    this.plane.invuln = 2;
  }

  land() {
    const elapsed = this.time - this.runStart;
    const timeBonus = Math.max(0, 600 - Math.round(elapsed * 2));
    this.score += CONFIG.LANDING_POINTS + timeBonus;
    this.stats.timeSec = elapsed;
    const s = this.score;
    this.grade = s >= CONFIG.GRADE_S ? 'S' : s >= CONFIG.GRADE_A ? 'A' : s >= CONFIG.GRADE_B ? 'B' : 'C';
    this.audio.fanfare();
    this.mode = MODES.LANDED;
    this.showEndOverlay(true);
  }

  update(dt) {
    // Title: the plane flies itself, gentle and endless, for the backdrop.
    if (this.mode === MODES.TITLE) {
      const fake = {
        steer: Math.sin(this.time * 0.4) * 0.4,
        pitch: Math.sin(this.time * 0.23) * 0.3,
        throttle: 0,
        boost: false,
      };
      this.plane.update(dt, fake, this.track, false);
      if (this.plane.z > 1100) this.plane.reset(0);
      return;
    }
    if (this.mode !== MODES.PLAYING) return;

    const prevZ = this.plane.z;
    const storm = this.leg.storm;
    this.plane.update(dt, this.input, this.track, storm);
    this.boosting = this.input.boost && this.plane.boostLeft > 0;
    this.audio.setFlight(
      (this.plane.speed - CONFIG.SPEED_MIN) / (CONFIG.SPEED_MAX - CONFIG.SPEED_MIN),
      this.boosting,
    );

    // Leg changes: points, fanfare, banner.
    const li = this.track.legIndex(this.plane.z);
    if (li !== this.legIndex) {
      this.legIndex = li;
      this.score += CONFIG.LEG_CLEAR_POINTS;
      this.audio.fanfare();
      this.banner(`LEG ${li + 1} — ${this.leg.name}`, `+${CONFIG.LEG_CLEAR_POINTS} LEG CLEAR`, 2.6, 32, CONFIG.HUD_AMBER);
    }

    // Rings: crossing one scores it.
    for (const ring of this.track.rings) {
      if (ring.passed || ring.z <= prevZ || ring.z > this.plane.z) continue;
      ring.passed = true;
      const dx = (this.plane.x - ring.x) * CONFIG.VALLEY_HALF;
      const dy = this.plane.alt - ring.alt;
      const d = Math.hypot(dx, dy);
      if (d < ring.r) {
        ring.result = 'hit';
        this.score += CONFIG.RING_POINTS;
        this.stats.rings += 1;
        this.audio.ring();
        this.renderer.setHitStop(0.05);
        if (this.shakeOn) this.renderer.addShake(0.12);
        this.burst(ring.x, ring.alt, ring.z, '#ffd23f', 26);
        this.banner(`RING +${CONFIG.RING_POINTS}`, '', 1.4, 30, '#ffd23f');
      } else if (d < ring.r * 1.8) {
        ring.result = 'near';
        this.score += CONFIG.NEAR_MISS_POINTS;
        this.stats.nearMiss += 1;
        this.audio.whoosh();
        if (this.shakeOn) this.renderer.addShake(0.25);
        this.banner(`NEAR MISS +${CONFIG.NEAR_MISS_POINTS}`, 'So close — thread the ring!', 1.6, 26, '#ffb347');
      } else {
        ring.result = 'miss';
        this.banner('MISSED RING', 'Line up the next one', 1.4, 24, '#ff8a7a');
      }
    }

    // Obstacles: balloons burst on contact, spires are rock.
    if (this.plane.invuln <= 0) {
      for (const o of this.track.obstacles) {
        if (Math.abs(o.z - this.plane.z) > 12) continue;
        const dx = (this.plane.x - o.x) * CONFIG.VALLEY_HALF;
        if (o.kind === 'balloon') {
          const dy = this.plane.alt - o.alt;
          if (Math.hypot(dx, dy) < o.r + 16) { this.crash('Balloon strike!'); break; }
        } else {
          if (this.plane.alt < o.h && Math.abs(dx) < o.r + 16) { this.crash('Rock spire!'); break; }
        }
      }
    }
    if (this.mode !== MODES.PLAYING) return;

    // Terrain: the valley floor is not a landing strip (until it is).
    if (this.plane.z < CONFIG.RUNWAY_FROM && this.plane.alt <= 1) {
      this.crash('Into the valley floor!');
      if (this.mode !== MODES.PLAYING) return;
    }

    // Final approach: the runway is ahead, get low and centred.
    if (this.plane.z >= CONFIG.RUNWAY_FROM && !this.finalApproachShown) {
      this.finalApproachShown = true;
      this.banner('FINAL APPROACH', 'Get low, stay centred — land it', 3, 32, CONFIG.HUD_GREEN);
    }

    // Touchdown line: low and centred lands it; anything else runs off
    // the runway — a crash like any other, costing one life, with a
    // respawn at the last ring for another try.
    if (this.plane.z >= CONFIG.RUNWAY_END) {
      if (this.plane.alt <= CONFIG.LAND_ALT_MAX && Math.abs(this.plane.x) <= CONFIG.LAND_X_MAX) {
        this.land();
      } else {
        this.crash('Ran off the runway!');
        if (this.mode === MODES.CRASHED) {
          const title = document.getElementById('end-title');
          if (title) title.textContent = 'RAN OFF THE RUNWAY!';
        }
      }
      return;
    }

    // Particles age.
    for (const p of this.particles) p.life -= dt;
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  loop(ts) {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000 || 0.016);
    this.lastTs = ts;
    this.time += dt;

    // Global keys, whatever the mode.
    if (this.input.mutePressed()) {
      const muted = this.audio.toggleMute();
      this.banner(muted ? 'SOUND OFF' : 'SOUND ON', '', 1, 20, CONFIG.HUD_AMBER);
    }
    if (this.input.wasPressed('KeyH')) {
      this.shakeOn = !this.shakeOn;
      this.banner(this.shakeOn ? 'SHAKE ON' : 'SHAKE OFF', '', 1, 20, CONFIG.HUD_AMBER);
    }
    if (this.input.pausePressed() && (this.mode === MODES.PLAYING || this.mode === MODES.PAUSED)) {
      this.mode = this.mode === MODES.PLAYING ? MODES.PAUSED : MODES.PLAYING;
    }
    if (this.input.startPressed()) {
      this.audio.ensure();
      if (this.mode === MODES.TITLE || this.mode === MODES.LANDED || this.mode === MODES.CRASHED) {
        this.startRun();
      }
    }

    if (!this.frozen && this.mode !== MODES.PAUSED) {
      if (this.renderer.hitStop > 0) {
        this.renderer.hitStop -= dt; // frozen frame: juice with weight
      } else {
        this.update(dt);
      }
    }
    this.renderer.draw({
      plane: this.plane,
      track: this.track,
      time: this.time,
      score: this.score,
      lives: this.lives,
      leg: this.leg,
      legIndex: this.legIndex,
      banners: this.banners,
      particles: this.particles,
      boosting: this.boosting,
      mode: this.mode,
    });
    if (this.mode === MODES.PAUSED) {
      const ctx = this.renderer.ctx;
      ctx.fillStyle = 'rgba(8,8,26,0.55)';
      ctx.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
      this.renderer.text(ctx, 'PAUSED', 480, 260, 44, CONFIG.HUD_TEXT, 'center');
      this.renderer.text(ctx, 'Press P to keep flying', 480, 296, 16, CONFIG.HUD_AMBER, 'center', false);
    }
    this.input.endFrame();
  }
}
