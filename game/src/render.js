// Kestrel Valley Run — the picture. A pseudo-3D chase view: the valley is
// a chain of segments projected with perspective, the plane hangs low in
// frame, and the HUD is lit instruments on dark glass. Draw order is
// sky → mountains → ground (far to near) → rings and obstacles → plane → HUD.
import { CONFIG } from './config.js';

const HORIZON_Y = 225; // screen line where the far sky meets the ground

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.trauma = 0; // screen-shake energy, 0..1
    this.flash = 0; // white-flash energy, 0..1
    this.hitStop = 0; // seconds of frozen frame after a ring
    this.clouds = [];
    for (let i = 0; i < 9; i++) {
      this.clouds.push({ x: Math.random(), y: 30 + Math.random() * 120, s: 0.5 + Math.random() * 1.1, v: 2 + Math.random() * 5 });
    }
    // Vignette, painted once and reused every frame.
    this.vignette = document.createElement('canvas');
    this.vignette.width = CONFIG.VIEW_W;
    this.vignette.height = CONFIG.VIEW_H;
    const vc = this.vignette.getContext('2d');
    const g = vc.createRadialGradient(480, 270, 240, 480, 270, 620);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(8,8,26,0.42)');
    vc.fillStyle = g;
    vc.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
  }

  addShake(amount) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  addFlash(amount) {
    this.flash = Math.min(1, this.flash + amount);
  }

  setHitStop(seconds) {
    this.hitStop = Math.max(this.hitStop, seconds);
  }

  // Project a world point into screen space. Null when behind the camera.
  project(wx, wy, wz, cam) {
    const dz = wz - cam.z;
    if (dz < 4) return null;
    const scale = CONFIG.CAMERA_DEPTH / dz;
    return {
      x: CONFIG.VIEW_W / 2 + scale * (wx - cam.x) * (CONFIG.VIEW_W / 2),
      y: HORIZON_Y - scale * (wy - cam.y) * (CONFIG.VIEW_H / 2),
      s: scale,
    };
  }

  draw(state) {
    const { ctx } = this;
    const { plane, track, time } = state;
    const cam = {
      x: track.centerAt(plane.z) + plane.x * CONFIG.VALLEY_HALF,
      y: track.groundAt(plane.z) + plane.alt,
      z: plane.z,
    };
    ctx.clearRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
    ctx.save();
    // Trauma shake: smooth noise, squared so small hits barely move.
    if (this.trauma > 0.01) {
      const sh = this.trauma * this.trauma * 9;
      const nx = Math.sin(time * 47.3) * sh;
      const ny = Math.cos(time * 39.7) * sh;
      ctx.translate(nx, ny);
      this.trauma = Math.max(0, this.trauma - 0.03);
    }
    this.drawSky(ctx, state, cam);
    this.drawMountains(ctx, state, cam);
    this.drawGround(ctx, state, cam);
    this.drawObjects(ctx, state, cam);
    this.drawParticles(ctx, state, cam);
    plane.draw(ctx);
    ctx.restore();
    this.drawHUD(ctx, state);
    this.drawBanners(ctx, state);
    ctx.drawImage(this.vignette, 0, 0);
    if (state.leg && state.leg.storm) this.drawStorm(ctx, state);
    if (this.flash > 0.01) {
      ctx.fillStyle = `rgba(255,255,255,${(this.flash * 0.5).toFixed(3)})`;
      ctx.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
      this.flash = Math.max(0, this.flash - 0.06);
    }
    // Speed lines: faint at cruise so every frame has motion, stronger
    // the faster the plane flies — frequency over subtlety.
    const spd = plane.speed;
    if (spd > 185 || this.trauma > 0.25) {
      const intensity = Math.min(1, Math.max(0.2, (spd - 185) / 155) + (this.trauma > 0.25 ? 0.25 : 0));
      this.drawSpeedLines(ctx, intensity, time);
    }
  }

  drawSky(ctx, state, cam) {
    const leg = state.leg;
    const g = ctx.createLinearGradient(0, 0, 0, HORIZON_Y + 40);
    if (leg && leg.storm) {
      g.addColorStop(0, '#141a33');
      g.addColorStop(0.6, '#2c2f52');
      g.addColorStop(1, '#7a5a52');
    } else {
      g.addColorStop(0, CONFIG.SKY_TOP);
      g.addColorStop(0.55, CONFIG.SKY_MID);
      g.addColorStop(1, CONFIG.SKY_HORIZON);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CONFIG.VIEW_W, HORIZON_Y + 40);
    // Low sun, right of frame, with a soft glow.
    const sunX = 720 - cam.x * 0.02;
    const sunY = 150;
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 90);
    glow.addColorStop(0, 'rgba(255,217,160,0.9)');
    glow.addColorStop(1, 'rgba(255,217,160,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 90, sunY - 90, 180, 180);
    ctx.fillStyle = CONFIG.SUN_COLOR;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
    ctx.fill();
    // Drifting clouds, parallaxed by the valley curve.
    ctx.fillStyle = 'rgba(255,240,220,0.75)';
    for (const c of this.clouds) {
      const cx = ((c.x * CONFIG.VIEW_W - cam.x * 0.05 - state.time * c.v) % (CONFIG.VIEW_W + 240) + CONFIG.VIEW_W + 240) % (CONFIG.VIEW_W + 240) - 120;
      const cy = c.y;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 46 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 26 * c.s, cy + 5, 30 * c.s, 10 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Three jagged silhouette layers, each slower than the one in front.
  drawMountains(ctx, state, cam) {
    const layers = [
      { color: CONFIG.MOUNTAINS_FAR, base: HORIZON_Y + 6, amp: 74, par: 0.012, seed: 3 },
      { color: CONFIG.MOUNTAINS_MID, base: HORIZON_Y + 14, amp: 96, par: 0.03, seed: 11 },
      { color: CONFIG.MOUNTAINS_NEAR, base: HORIZON_Y + 26, amp: 118, par: 0.06, seed: 27 },
    ];
    for (const L of layers) {
      ctx.fillStyle = L.color;
      ctx.beginPath();
      ctx.moveTo(-4, HORIZON_Y + 40);
      for (let x = -4; x <= CONFIG.VIEW_W + 4; x += 48) {
        const off = (x + cam.x * L.par * 100 + L.seed * 137) * 0.013;
        const peak = L.base - Math.abs(Math.sin(off) * 0.7 + Math.sin(off * 2.7) * 0.3) * L.amp;
        ctx.lineTo(x, peak);
      }
      ctx.lineTo(CONFIG.VIEW_W + 4, HORIZON_Y + 40);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawGround(ctx, state, cam) {
    const { track, plane } = state;
    const baseSeg = Math.floor(plane.z / CONFIG.SEG_LEN);
    const endSeg = Math.min(CONFIG.SEGMENTS - 1, baseSeg + CONFIG.DRAW_DISTANCE);
    for (let i = endSeg; i >= baseSeg; i--) {
      const s1 = track.segments[i];
      const s2 = track.segments[i + 1];
      if (!s2) continue;
      const p1L = this.project(s1.centerX - CONFIG.VALLEY_HALF, s1.elev, s1.z, cam);
      const p1R = this.project(s1.centerX + CONFIG.VALLEY_HALF, s1.elev, s1.z, cam);
      const p2L = this.project(s2.centerX - CONFIG.VALLEY_HALF, s2.elev, s2.z, cam);
      const p2R = this.project(s2.centerX + CONFIG.VALLEY_HALF, s2.elev, s2.z, cam);
      if (!p1L || !p1R || !p2L || !p2R) continue;
      // The runway strip replaces the fields on the final stretch — but
      // the fields beside it still need drawing, or the valley shows gaps.
      if (s1.z >= CONFIG.RUNWAY_FROM) {
        ctx.fillStyle = i % 2 === 0 ? CONFIG.FIELD_A : CONFIG.FIELD_B;
        ctx.beginPath();
        ctx.moveTo(p1L.x, p1L.y);
        ctx.lineTo(p1R.x, p1R.y);
        ctx.lineTo(p2R.x, p2R.y);
        ctx.lineTo(p2L.x, p2L.y);
        ctx.closePath();
        ctx.fill();
        this.drawRunwayStrip(ctx, s1, s2, cam);
        continue;
      }
      ctx.fillStyle = i % 2 === 0 ? CONFIG.FIELD_A : CONFIG.FIELD_B;
      ctx.beginPath();
      ctx.moveTo(p1L.x, p1L.y);
      ctx.lineTo(p1R.x, p1R.y);
      ctx.lineTo(p2R.x, p2R.y);
      ctx.lineTo(p2L.x, p2L.y);
      ctx.closePath();
      ctx.fill();
      // The river: a light ribbon winding down the left of the valley.
      const r1a = this.project(s1.centerX - CONFIG.VALLEY_HALF * 0.62, s1.elev + 0.5, s1.z, cam);
      const r1b = this.project(s1.centerX - CONFIG.VALLEY_HALF * 0.42, s1.elev + 0.5, s1.z, cam);
      const r2a = this.project(s2.centerX - CONFIG.VALLEY_HALF * 0.62, s2.elev + 0.5, s2.z, cam);
      const r2b = this.project(s2.centerX - CONFIG.VALLEY_HALF * 0.42, s2.elev + 0.5, s2.z, cam);
      if (r1a && r1b && r2a && r2b) {
        ctx.fillStyle = CONFIG.RIVER;
        ctx.beginPath();
        ctx.moveTo(r1a.x, r1a.y);
        ctx.lineTo(r1b.x, r1b.y);
        ctx.lineTo(r2b.x, r2b.y);
        ctx.lineTo(r2a.x, r2a.y);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  drawRunwayStrip(ctx, s1, s2, cam) {
    const w = 62;
    const a1 = this.project(s1.centerX - w, s1.elev + 0.5, s1.z, cam);
    const b1 = this.project(s1.centerX + w, s1.elev + 0.5, s1.z, cam);
    const a2 = this.project(s2.centerX - w, s2.elev + 0.5, s2.z, cam);
    const b2 = this.project(s2.centerX + w, s2.elev + 0.5, s2.z, cam);
    if (!a1 || !b1 || !a2 || !b2) return;
    ctx.fillStyle = '#3d3d46';
    ctx.beginPath();
    ctx.moveTo(a1.x, a1.y);
    ctx.lineTo(b1.x, b1.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.lineTo(a2.x, a2.y);
    ctx.closePath();
    ctx.fill();
    // Centreline dashes.
    if (Math.floor(s1.z / CONFIG.SEG_LEN) % 2 === 0) {
      const c1 = this.project(s1.centerX, s1.elev + 0.8, s1.z, cam);
      const c2 = this.project(s2.centerX, s2.elev + 0.8, s2.z, cam);
      if (c1 && c2) {
        ctx.strokeStyle = '#f5f5f0';
        ctx.lineWidth = Math.max(1, c1.s * 14);
        ctx.beginPath();
        ctx.moveTo(c1.x, c1.y);
        ctx.lineTo(c2.x, c2.y);
        ctx.stroke();
      }
    }
  }

  drawObjects(ctx, state, cam) {
    const { track, plane } = state;
    // Far to near so nearer objects draw over farther ones.
    const rings = track.rings.filter((r) => r.z > plane.z && r.z < plane.z + CONFIG.DRAW_DISTANCE * CONFIG.SEG_LEN);
    const obs = track.obstacles.filter((o) => o.z > plane.z && o.z < plane.z + CONFIG.DRAW_DISTANCE * CONFIG.SEG_LEN);
    const items = [
      ...rings.map((r) => ({ z: r.z, kind: 'ring', o: r })),
      ...obs.map((o) => ({ z: o.z, kind: o.kind, o })),
    ].sort((a, b) => b.z - a.z);
    for (const it of items) {
      if (it.kind === 'ring') this.drawRing(ctx, it.o, state, cam);
      else if (it.kind === 'balloon') this.drawBalloon(ctx, it.o, state, cam);
      else this.drawSpire(ctx, it.o, state, cam);
    }
  }

  drawRing(ctx, ring, state, cam) {
    const { track } = state;
    const cx = track.centerAt(ring.z) + ring.x * CONFIG.VALLEY_HALF;
    const cy = track.groundAt(ring.z) + ring.alt;
    const p = this.project(cx, cy, ring.z, cam);
    if (!p) return;
    const r = Math.max(2, ring.r * p.s * (CONFIG.VIEW_W / 2) * 0.62);
    // Ground tether: a faint line down to the valley floor so the ring's
    // height reads at a glance.
    const g = this.project(cx, track.groundAt(ring.z), ring.z, cam);
    if (g) {
      ctx.strokeStyle = 'rgba(255,210,63,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(g.x, g.y);
      ctx.stroke();
    }
    const pulse = 1 + Math.sin(state.time * 4 + ring.z) * 0.06;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1, 0.82); // a ring seen slightly from above
    ctx.lineWidth = Math.max(2, r * 0.16);
    ctx.strokeStyle = CONFIG.RING_GLOW;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, r * pulse * 1.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = CONFIG.RING_COLOR;
    ctx.lineWidth = Math.max(2, r * 0.11);
    ctx.beginPath();
    ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff8dd';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1.5, r * 0.08), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawBalloon(ctx, o, state, cam) {
    const { track } = state;
    const cx = track.centerAt(o.z) + o.x * CONFIG.VALLEY_HALF;
    const p = this.project(cx, track.groundAt(o.z) + o.alt, o.z, cam);
    if (!p) return;
    // A balloon right beside the camera would fill the screen — cap it.
    const r = Math.min(64, Math.max(3, o.r * p.s * (CONFIG.VIEW_W / 2) * 0.62));
    const bob = Math.sin(state.time * 1.3 + o.z) * r * 0.08;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    // Striped envelope.
    ctx.fillStyle = '#d64541';
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5ead2';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.55, r * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d64541';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.2, r * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
    // Basket.
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(-r * 0.28, r * 1.25, r * 0.56, r * 0.4);
    ctx.restore();
  }

  drawSpire(ctx, o, state, cam) {
    const { track } = state;
    const cx = track.centerAt(o.z) + o.x * CONFIG.VALLEY_HALF;
    const base = this.project(cx, track.groundAt(o.z), o.z, cam);
    const top = this.project(cx, track.groundAt(o.z) + o.h, o.z, cam);
    if (!base || !top) return;
    const w = Math.max(2, o.r * base.s * (CONFIG.VIEW_W / 2) * 0.62);
    ctx.fillStyle = '#4a4458';
    ctx.beginPath();
    ctx.moveTo(base.x - w, base.y);
    ctx.lineTo(top.x, top.y);
    ctx.lineTo(base.x + w, base.y);
    ctx.closePath();
    ctx.fill();
    // Snow cap.
    ctx.fillStyle = '#e8ecf5';
    ctx.beginPath();
    ctx.moveTo(top.x - w * 0.28, top.y + (base.y - top.y) * 0.22);
    ctx.lineTo(top.x, top.y);
    ctx.lineTo(top.x + w * 0.28, top.y + (base.y - top.y) * 0.22);
    ctx.closePath();
    ctx.fill();
  }

  drawParticles(ctx, state, cam) {
    const { track, plane } = state;
    for (const p of state.particles) {
      const wp = this.project(track.centerAt(p.z) + p.x * CONFIG.VALLEY_HALF, track.groundAt(p.z) + p.y, p.z, cam);
      if (!wp) continue;
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, Math.max(1, p.size * wp.s * 40 * a), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Exhaust puffs behind the plane (screen space, they trail it).
    for (const t of plane.trail) {
      ctx.globalAlpha = Math.max(0, t.life / 0.7) * 0.4;
      ctx.fillStyle = '#cfd6e4';
      ctx.beginPath();
      ctx.arc(plane.screenPos().x + (t.x - plane.x) * 30, plane.screenPos().y + 34, 3 + (0.7 - t.life) * 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawSpeedLines(ctx, intensity, time) {
    const n = Math.round(4 + intensity * 10);
    ctx.strokeStyle = `rgba(255,255,255,${(0.10 + 0.28 * intensity).toFixed(3)})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + time * 0.12;
      const r1 = 300 + (i % 3) * 40;
      const r2 = r1 + 60 + intensity * 60;
      ctx.beginPath();
      ctx.moveTo(480 + Math.cos(a) * r1, 270 + Math.sin(a) * r1 * 0.55);
      ctx.lineTo(480 + Math.cos(a) * r2, 270 + Math.sin(a) * r2 * 0.55);
      ctx.stroke();
    }
  }

  drawStorm(ctx, state) {
    // Rain streaks, diagonal, plus a rare soft lightning wash.
    ctx.strokeStyle = 'rgba(180,200,230,0.4)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 46; i++) {
      const x = ((i * 197 + state.time * 900) % 1000) - 20;
      const y = ((i * 131 + state.time * 1400) % 560) - 20;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 9, y + 22);
      ctx.stroke();
    }
    if (Math.sin(state.time * 0.7) > 0.995) {
      ctx.fillStyle = 'rgba(220,230,255,0.10)';
      ctx.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
    }
  }

  // ---- HUD: lit instruments on dark glass -------------------------------
  panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(10,14,28,0.62)';
    ctx.strokeStyle = 'rgba(255,179,71,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
  }

  text(ctx, str, x, y, size, color, align = 'left', bold = true) {
    ctx.fillStyle = color;
    ctx.font = `${bold ? '700' : '400'} ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  drawHUD(ctx, state) {
    const { plane, track } = state;
    const leg = state.leg;
    const distPct = Math.min(100, Math.floor((plane.z / CONFIG.RUNWAY_END) * 100));
    const heading = Math.floor(((90 + plane.x * 18 + track.segmentAt(plane.z).curve * 130) % 360 + 360) % 360);

    // Top-left: score, rings, leg.
    this.panel(ctx, 12, 12, 218, 86);
    this.text(ctx, 'SCORE', 24, 34, 11, CONFIG.HUD_AMBER);
    this.text(ctx, String(state.score), 24, 66, 30, CONFIG.HUD_TEXT);
    this.text(ctx, `RINGS ${track.ringsPassed()}/12`, 150, 40, 15, CONFIG.HUD_GREEN);
    this.text(ctx, leg ? `LEG ${state.legIndex + 1} · ${leg.name}` : '', 150, 62, 13, CONFIG.HUD_TEXT, 'left', false);
    this.text(ctx, `DIST ${distPct}%`, 150, 84, 13, CONFIG.HUD_TEXT, 'left', false);

    // Top-right: lives + speed.
    this.panel(ctx, CONFIG.VIEW_W - 230, 12, 218, 86);
    this.text(ctx, 'LIVES', CONFIG.VIEW_W - 218, 34, 11, CONFIG.HUD_AMBER);
    for (let i = 0; i < CONFIG.LIVES; i++) {
      ctx.save();
      ctx.translate(CONFIG.VIEW_W - 200 + i * 26, 56);
      ctx.fillStyle = i < state.lives ? CONFIG.PLANE_BODY : 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.moveTo(-9, 2); ctx.lineTo(9, 2); ctx.lineTo(9, 6); ctx.lineTo(-9, 6);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-3, -6); ctx.lineTo(3, -6); ctx.lineTo(1, 4); ctx.lineTo(-1, 4);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    this.text(ctx, `${Math.round(plane.speed)} KT`, CONFIG.VIEW_W - 24, 66, 22, CONFIG.HUD_TEXT, 'right');
    this.text(ctx, state.boosting ? 'BOOST' : 'CRUISE', CONFIG.VIEW_W - 24, 86, 12, state.boosting ? CONFIG.HUD_GREEN : CONFIG.HUD_AMBER, 'right', false);

    // Left: altitude tape.
    this.panel(ctx, 12, 116, 64, 210);
    this.text(ctx, 'ALT', 44, 136, 11, CONFIG.HUD_AMBER, 'center');
    ctx.save();
    ctx.beginPath();
    ctx.rect(16, 142, 56, 170);
    ctx.clip();
    const alt = Math.round(plane.alt * 10); // feet, scaled for the readout
    for (let f = 0; f <= 2600; f += 100) {
      const y = 312 - (f - alt) * 0.09;
      if (y < 140 || y > 316) continue;
      ctx.strokeStyle = f % 500 === 0 ? CONFIG.HUD_AMBER : 'rgba(255,243,214,0.5)';
      ctx.lineWidth = f % 500 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(f % 500 === 0 ? 22 : 30, y);
      ctx.lineTo(44, y);
      ctx.stroke();
      if (f % 500 === 0) this.text(ctx, String(f), 48, y + 4, 10, CONFIG.HUD_TEXT, 'left', false);
    }
    ctx.restore();
    this.text(ctx, `${alt} FT`, 44, 344 - 8, 13, CONFIG.HUD_GREEN, 'center');

    // Right: speed tape + throttle + boost meter.
    this.panel(ctx, CONFIG.VIEW_W - 76, 116, 64, 210);
    this.text(ctx, 'SPD', CONFIG.VIEW_W - 44, 136, 11, CONFIG.HUD_AMBER, 'center');
    const spd = Math.round(plane.speed);
    ctx.save();
    ctx.beginPath();
    ctx.rect(CONFIG.VIEW_W - 72, 142, 56, 170);
    ctx.clip();
    for (let s = 100; s <= 360; s += 20) {
      const y = 312 - (s - spd) * 0.9;
      if (y < 140 || y > 316) continue;
      ctx.strokeStyle = s % 100 === 0 ? CONFIG.HUD_AMBER : 'rgba(255,243,214,0.5)';
      ctx.lineWidth = s % 100 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(CONFIG.VIEW_W - 66, y);
      ctx.lineTo(CONFIG.VIEW_W - (s % 100 === 0 ? 44 : 52), y);
      ctx.stroke();
      if (s % 100 === 0) this.text(ctx, String(s), CONFIG.VIEW_W - 40, y + 4, 10, CONFIG.HUD_TEXT, 'left', false);
    }
    ctx.restore();
    this.text(ctx, 'BOOST', CONFIG.VIEW_W - 44, 344 - 8, 11, CONFIG.HUD_AMBER, 'center');
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(CONFIG.VIEW_W - 66, 352, 44, 8);
    ctx.fillStyle = plane.boostLeft > 25 ? CONFIG.HUD_GREEN : CONFIG.HUD_AMBER;
    ctx.fillRect(CONFIG.VIEW_W - 66, 352, 44 * (plane.boostLeft / 100), 8);

    // Bottom centre: compass strip with heading.
    this.panel(ctx, 330, CONFIG.VIEW_H - 52, 300, 40);
    const hdg = heading;
    this.text(ctx, `HDG ${String(hdg).padStart(3, '0')}°`, 480, CONFIG.VIEW_H - 22, 16, CONFIG.HUD_TEXT, 'center');
    ctx.save();
    ctx.beginPath();
    ctx.rect(336, CONFIG.VIEW_H - 46, 288, 18);
    ctx.clip();
    for (let d = -60; d <= 60; d += 15) {
      const deg = (hdg + d + 360) % 360;
      const x = 480 + d * 2.4;
      ctx.strokeStyle = 'rgba(255,243,214,0.6)';
      ctx.beginPath();
      ctx.moveTo(x, CONFIG.VIEW_H - 44);
      ctx.lineTo(x, CONFIG.VIEW_H - 34);
      ctx.stroke();
      const label = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[deg];
      if (label) this.text(ctx, label, x, CONFIG.VIEW_H - 30, 9, CONFIG.HUD_AMBER, 'center', false);
    }
    ctx.restore();

    // Bottom-left: artificial horizon.
    const hx = 52, hy = CONFIG.VIEW_H - 92, hr = 34;
    ctx.save();
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(hx, hy);
    ctx.rotate(-plane.bank);
    ctx.translate(0, plane.pitchVis * 60);
    ctx.fillStyle = '#3d6fa8';
    ctx.fillRect(-hr - 2, -hr - 2, hr * 2 + 4, hr + 2);
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(-hr - 2, 0, hr * 2 + 4, hr + 2);
    ctx.restore();
    ctx.strokeStyle = CONFIG.HUD_AMBER;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = CONFIG.HUD_TEXT;
    ctx.beginPath();
    ctx.moveTo(hx - 12, hy);
    ctx.lineTo(hx + 12, hy);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hx, hy, 3, 0, Math.PI * 2);
    ctx.fillStyle = CONFIG.HUD_TEXT;
    ctx.fill();

    // Next-ring callout, centre-top of the play field.
    const next = track.nextRing(plane.z);
    if (next && state.mode === 'playing') {
      const dist = Math.max(0, Math.round((next.z - plane.z) * 0.55));
      const relX = (next.x - plane.x) * 160;
      const relY = (next.alt - plane.alt) * 0.35;
      this.text(ctx, `NEXT RING ${dist}m`, 480 + relX * 0.4, 132, 13, CONFIG.RING_COLOR, 'center');
      ctx.strokeStyle = CONFIG.RING_COLOR;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(480 + relX, 150 + relY);
      ctx.lineTo(480 + relX - 8, 150 + relY + 10);
      ctx.moveTo(480 + relX, 150 + relY);
      ctx.lineTo(480 + relX + 8, 150 + relY + 10);
      ctx.stroke();
    }
  }

  drawBanners(ctx, state) {
    const now = state.time;
    for (const b of state.banners) {
      const age = now - b.at;
      if (age < 0 || age > b.life) continue;
      const a = age < 0.25 ? age / 0.25 : age > b.life - 0.5 ? (b.life - age) / 0.5 : 1;
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      this.text(ctx, b.text, 480, b.y, b.size || 34, b.color || CONFIG.HUD_TEXT, 'center');
      if (b.sub) this.text(ctx, b.sub, 480, b.y + 28, 15, CONFIG.HUD_TEXT, 'center', false);
      ctx.globalAlpha = 1;
    }
  }
}
