// Kestrel Valley Run — the plane. One small red-and-cream courier plane,
// "Kestrel", flown from a chase camera: the physics live here, the drawing
// too, so the sprite always matches what the physics did.
import { CONFIG } from './config.js';

export class Plane {
  constructor() {
    this.reset(0);
    this.bank = 0; // visual bank, radians
    this.pitchVis = 0; // visual pitch, radians
    this.trail = []; // fading exhaust puffs behind the plane
    this.invuln = 0; // seconds of post-crash grace
    this.boostLeft = 100; // boost meter, 0..100
  }

  reset(z) {
    this.x = 0; // lateral, -1..1 across the valley
    this.alt = CONFIG.ALT_CRUISE; // feet above the valley floor
    this.z = z; // distance down the valley
    this.speed = CONFIG.SPEED_CRUISE; // knots
    this.throttle = 0; // -1..1 around cruise
    this.bank = 0;
    this.pitchVis = 0;
    this.invuln = 0;
  }

  // dt seconds, input from Input, track for the valley shape, storm
  // gusts push the plane sideways in the mountain pass.
  update(dt, input, track, storm) {
    // Throttle: R/F move the target speed, Shift spends the boost meter.
    this.throttle = Math.max(-1, Math.min(1, this.throttle + input.throttle * dt * 1.4));
    const boosting = input.boost && this.boostLeft > 0;
    if (boosting) this.boostLeft = Math.max(0, this.boostLeft - 34 * dt);
    else this.boostLeft = Math.min(100, this.boostLeft + 7 * dt);
    const targetSpeed = boosting
      ? CONFIG.SPEED_BOOST
      : CONFIG.SPEED_CRUISE + this.throttle * (CONFIG.SPEED_MAX - CONFIG.SPEED_CRUISE) * 0.6
        + (this.throttle < 0 ? this.throttle * (CONFIG.SPEED_CRUISE - CONFIG.SPEED_MIN) : 0);
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 1.2);

    // Steer + climb: snappy at the stick, eased at the edges.
    const steer = input.steer;
    const pitch = input.pitch;
    this.x = Math.max(-CONFIG.LATERAL_MAX, Math.min(CONFIG.LATERAL_MAX,
      this.x + steer * CONFIG.TURN_RATE * dt));
    this.alt = Math.max(0, Math.min(CONFIG.ALT_MAX,
      this.alt + pitch * CONFIG.CLIMB_RATE * dt));
    // Storm gusts shove the plane sideways — the pass is a fight, not a ride.
    if (storm) this.x += Math.sin(this.z * 0.02) * 0.12 * dt * 10 * 0.1;
    // Down the valley: speed in knots maps to world units per second.
    this.z += this.speed * 0.55 * dt;
    // Visual bank and pitch chase the stick with a little lag (mass).
    this.bank += ((steer * CONFIG.BANK_MAX) - this.bank) * Math.min(1, dt * 6);
    this.pitchVis += ((-pitch * CONFIG.PITCH_MAX) - this.pitchVis) * Math.min(1, dt * 6);
    if (this.invuln > 0) this.invuln -= dt;
    // Exhaust puffs: one every few frames, drifting back and fading.
    if (Math.random() < dt * 30) {
      this.trail.push({ x: this.x, y: this.alt, z: this.z - 6, life: 0.7 });
    }
    for (const p of this.trail) p.life -= dt;
    this.trail = this.trail.filter((p) => p.life > 0);
  }

  // Screen position of the plane: fixed in the chase view, low centre.
  screenPos() {
    return { x: CONFIG.VIEW_W / 2, y: CONFIG.VIEW_H - 118 };
  }

  // Draw the plane from behind: cream fuselage, red wings and tail,
  // nav lights lit (red left, green right), prop wash shimmer.
  draw(ctx) {
    const { x, y } = this.screenPos();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.bank);
    ctx.scale(1, 1 - Math.abs(this.pitchVis) * 0.6);
    if (this.invuln > 0 && Math.floor(this.invuln * 12) % 2 === 0) ctx.globalAlpha = 0.35;
    // Tail fin.
    ctx.fillStyle = CONFIG.PLANE_BODY;
    ctx.beginPath();
    ctx.moveTo(-7, -34);
    ctx.lineTo(0, -58);
    ctx.lineTo(7, -34);
    ctx.closePath();
    ctx.fill();
    // Wings: red, with cream tips.
    ctx.fillStyle = CONFIG.PLANE_BODY;
    ctx.beginPath();
    ctx.moveTo(-84, 6);
    ctx.lineTo(-10, -8);
    ctx.lineTo(10, -8);
    ctx.lineTo(84, 6);
    ctx.lineTo(78, 14);
    ctx.lineTo(-78, 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = CONFIG.PLANE_CREAM;
    ctx.fillRect(-84, 6, 12, 7);
    ctx.fillRect(72, 6, 12, 7);
    // Fuselage: cream body with a red stripe, tapering to the tail.
    ctx.fillStyle = CONFIG.PLANE_CREAM;
    ctx.beginPath();
    ctx.moveTo(-13, 22);
    ctx.quadraticCurveTo(-16, -18, -7, -36);
    ctx.lineTo(7, -36);
    ctx.quadraticCurveTo(16, -18, 13, 22);
    ctx.quadraticCurveTo(0, 30, -13, 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = CONFIG.PLANE_BODY;
    ctx.fillRect(-13, -2, 26, 5);
    // Cockpit glass.
    ctx.fillStyle = '#274b6d';
    ctx.beginPath();
    ctx.ellipse(0, -22, 7, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(-2, -25, 2.5, 4, -0.3, 0, Math.PI * 2);
    ctx.fill();
    // Nav lights: red port, green starboard, always lit.
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath(); ctx.arc(-86, 10, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#35e065';
    ctx.beginPath(); ctx.arc(86, 10, 3.4, 0, Math.PI * 2); ctx.fill();
    // Prop wash shimmer behind the tail.
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 30, 10 + Math.random() * 4, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
