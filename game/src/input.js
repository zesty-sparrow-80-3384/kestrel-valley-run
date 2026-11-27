// Kestrel Valley Run — input. Keyboard by event.code (layout-independent),
// mouse steer by pointer position, touch drag to steer. One input object,
// read once a frame by the plane: steer -1..1, pitch -1..1, throttle -1..1,
// boost true/false, plus edge-triggered actions (start, pause, mute).
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { active: false, x: 0, y: 0 };
    this.touch = { active: false, x: 0, y: 0 };
    this.pressed = new Set(); // edge-triggered, consumed once a frame
    this.canvas = canvas;

    window.addEventListener('keydown', (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.active = true;
      this.mouse.x = (e.clientX - r.left) / r.width;
      this.mouse.y = (e.clientY - r.top) / r.height;
    });
    canvas.addEventListener('pointerdown', (e) => {
      this.pressed.add('PointerDown');
      const r = canvas.getBoundingClientRect();
      this.mouse.active = true;
      this.mouse.x = (e.clientX - r.left) / r.width;
      this.mouse.y = (e.clientY - r.top) / r.height;
    });
    canvas.addEventListener('pointerleave', () => { this.mouse.active = false; });
    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.touches[0];
      const r = canvas.getBoundingClientRect();
      this.touch.active = true;
      this.touch.x = (t.clientX - r.left) / r.width;
      this.touch.y = (t.clientY - r.top) / r.height;
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const t = e.touches[0];
      const r = canvas.getBoundingClientRect();
      this.touch.x = (t.clientX - r.left) / r.width;
      this.touch.y = (t.clientY - r.top) / r.height;
    }, { passive: false });
    canvas.addEventListener('touchend', () => { this.touch.active = false; });
  }

  get steer() {
    // Keyboard first; mouse/touch steer toward the pointer when held out.
    let s = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) s -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) s += 1;
    if (s !== 0) return s;
    const p = this.touch.active ? this.touch : this.mouse.active ? this.mouse : null;
    if (p) {
      const dx = p.x - 0.5;
      if (Math.abs(dx) > 0.08) return Math.max(-1, Math.min(1, dx * 2.4));
    }
    return 0;
  }

  get pitch() {
    // Up climbs, down descends. Mouse/touch: pointer above centre climbs.
    let p = 0;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) p += 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) p -= 1;
    if (p !== 0) return p;
    const t = this.touch.active ? this.touch : this.mouse.active ? this.mouse : null;
    if (t) {
      const dy = 0.5 - t.y;
      if (Math.abs(dy) > 0.08) return Math.max(-1, Math.min(1, dy * 2.4));
    }
    return 0;
  }

  get throttle() {
    // Throttle lives on its own keys: R faster, F slower. Shift is boost.
    let t = 0;
    if (this.keys.has('KeyR')) t += 1;
    if (this.keys.has('KeyF')) t -= 1;
    return t;
  }

  get boost() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('Space');
  }

  wasPressed(code) {
    return this.pressed.has(code);
  }

  startPressed() {
    return this.wasPressed('Enter') || this.wasPressed('PointerDown');
  }

  pausePressed() {
    return this.wasPressed('KeyP') || this.wasPressed('Escape');
  }

  mutePressed() {
    return this.wasPressed('KeyM');
  }

  endFrame() {
    this.pressed.clear();
  }
}
