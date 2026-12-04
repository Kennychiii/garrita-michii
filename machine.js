// La cabina: física decorativa con Matter.js + dibujo en Canvas. El resultado de cada intento lo decide el servidor.
const W = 360, H = 480;
const IN = { l: 14, r: 346, t: 14, b: 466 };     // interior de la cabina
const FLOOR = 440;
const TUBE = { l: 16, r: 92, top: 214 };          // tubo de salida
const RAIL_Y = 46, HOME_Y = 78;
const X_MIN = 122, X_MAX = 326, CHUTE_X = (TUBE.l + TUBE.r) / 2;
const CAP_R = 15, LEG_R = 22;
const PALETTE = ['#C9E4F6', '#C8EBDD', '#F7C6D9', '#D9C8F2', '#BFE3F3', '#BDE8D3'];
const GOLD = '#F4C95D';

const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const bounce = t => { const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375; return n * (t -= 2.625 / d) * t + .984375; };

export class Machine {
  constructor(canvas, { reducedMotion = false } = {}) {
    this.M = window.Matter;
    if (!this.M) throw new Error('Matter.js no cargó');
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.reduced = reducedMotion;
    this.claw = { x: 224, y: HOME_Y, open: .55 };
    this.tweens = []; this.busy = false; this.sleeping = false; this.legendDay = false;
    this.carried = null; this.falling = null; this.forceLegend = false;
    this.snow = Array.from({ length: 34 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 2.2, v: .15 + Math.random() * .35 }));
    this.notes = Array.from({ length: 6 }, (_, i) => ({ x: 120 + (i * 41) % 210, y: 110 + (i * 67) % 120, ch: i % 2 ? '♪' : '♫' }));
    this.t0 = performance.now();
    this._build();
    this.resize();
  }

  _build() {
    const { Engine, Bodies, Composite } = this.M;
    this.engine = Engine.create({ gravity: { x: 0, y: 1 } });
    this.engine.positionIterations = 8;
    const st = { isStatic: true, friction: .4, restitution: .1 };
    this.walls = [
      Bodies.rectangle(W / 2, FLOOR + 30, W, 60, st),
      Bodies.rectangle(IN.l - 30 + 1, H / 2, 60, H * 2, st),
      Bodies.rectangle(IN.r + 30 - 1, H / 2, 60, H * 2, st),
      Bodies.rectangle(TUBE.r + 3, (TUBE.top + FLOOR) / 2, 8, FLOOR - TUBE.top, st),
    ];
    this.otter = Bodies.circle(300, FLOOR - 30, 30, { isStatic: true, friction: .5 });
    Composite.add(this.engine.world, [...this.walls, this.otter]);

    this.capsules = [];
    this.legend = this._spawn(214, FLOOR - LEG_R - 2, true);
    let i = 0;
    for (let row = 0; this.capsules.length < 46; row++) {
      for (let c = 0; c < 7 && this.capsules.length < 46; c++, i++) {
        const x = TUBE.r + 24 + c * 32 + (row % 2) * 14 + Math.random() * 4;
        this._spawn(Math.min(x, IN.r - CAP_R - 4), FLOOR - 60 - row * 30);
      }
    }
    for (let k = 0; k < 500; k++) this.M.Engine.update(this.engine, 1000 / 60);
  }

  _spawn(x, y, legend = false) {
    const b = this.M.Bodies.circle(x, y, legend ? LEG_R : CAP_R, { restitution: .25, friction: .35, frictionAir: .01, density: .002 });
    b.plugin = legend
      ? { legend: true }
      : { color: Math.random() < .2 ? GOLD : PALETTE[Math.floor(Math.random() * PALETTE.length)], flower: Math.random() < .7 };
    this.M.Composite.add(this.engine.world, b);
    this.capsules.push(b);
    return b;
  }

  start() {
    const loop = now => {
      this._tick(now);
      this._draw(now);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const cssW = this.canvas.clientWidth || W;
    this.scale = (cssW * dpr) / W;
    this.canvas.width = Math.round(W * this.scale);
    this.canvas.height = Math.round(H * this.scale);
  }

  // t de 0 a 1 sobre el riel
  setRail(t) {
    if (this.busy) return;
    this.claw.x = X_MIN + Math.max(0, Math.min(1, t)) * (X_MAX - X_MIN);
  }
  get railT() { return (this.claw.x - X_MIN) / (X_MAX - X_MIN); }

  setLegendDay(on) {
    if (on && !this.legendDay && this.legend) {
      const top = Math.min(...this.capsules.filter(b => b !== this.legend).map(b => b.position.y));
      this.M.Body.setPosition(this.legend, { x: 224, y: Math.max(top - 60, 140) });
      this.M.Body.setVelocity(this.legend, { x: 0, y: 0 });
    }
    this.legendDay = on;
  }
  setLegendWon() { if (this.legend) { this._remove(this.legend); this.legend = null; } }
  setSleeping(on) { this.sleeping = on; }

  _findTarget() {
    if (this.forceLegend && this.legend) return this.legend;
    const free = this.capsules.filter(b => b !== this.carried);
    const near = free.filter(b => Math.abs(b.position.x - this.claw.x) < b.circleRadius + 14);
    const pool = near.length ? near : free;
    if (!pool.length) return null;
    return near.length ? pool.reduce((a, b) => (b.position.y < a.position.y ? b : a))
                       : pool.reduce((a, b) => (Math.abs(b.position.x - this.claw.x) < Math.abs(a.position.x - this.claw.x) ? b : a));
  }
  isOverLegend() { return !!this.legend && !this.forceLegend && this._findTarget() === this.legend; }

  tween(obj, to, ms, fn = ease) {
    if (this.reduced) ms = Math.min(ms, 120);
    return new Promise(res => {
      const from = {}; for (const k in to) from[k] = obj[k];
      this.tweens.push({ obj, from, to, ms, start: performance.now(), fn, res });
    });
  }
  wait(ms) { return new Promise(r => setTimeout(r, this.reduced ? Math.min(ms, 80) : ms)); }

  async shake() {
    if (this.busy) return; this.busy = true;
    const x = this.claw.x;
    for (const dx of [-8, 8, -6, 6, 0]) await this.tween(this.claw, { x: x + dx }, 70);
    this.busy = false;
  }

  async insertCoin() { /* el panel anima la ficha; aquí solo un pequeño rebote de la garra */
    await this.tween(this.claw, { y: HOME_Y + 6 }, 120); await this.tween(this.claw, { y: HOME_Y }, 160);
  }

  // decide(): promesa del servidor. Devuelve el resultado; si decide() falla, anima un fallo y relanza el error.
  async grab(decide) {
    if (this.busy) throw new Error('busy');
    this.busy = true;
    const pending = Promise.resolve().then(decide);
    pending.catch(() => {});
    const startX = this.claw.x;
    try {
      const target = this._findTarget();
      if (target && this.forceLegend) await this.tween(this.claw, { x: target.position.x }, 600);
      const r = target ? target.circleRadius : CAP_R;
      const destY = target ? target.position.y - r - 14 : FLOOR - 40;
      await this.tween(this.claw, { open: 1 }, 250);
      await this.tween(this.claw, { y: destY, x: target ? (this.claw.x * .6 + target.position.x * .4) : this.claw.x }, 1100);
      this._nudge(target);
      await this.tween(this.claw, { x: target ? target.position.x : this.claw.x }, 160);
      await this.tween(this.claw, { open: .18 }, 320);

      let result, error;
      try { result = await pending; } catch (e) { error = e; }
      const success = !error && result && result.ok && result.success;

      if (target) {
        this.carried = target;
        this.M.Body.setStatic(target, true);
      }
      if (success && target) {
        await this.tween(this.claw, { y: HOME_Y }, 1000);
        await this.tween(this.claw, { x: CHUTE_X }, 900);
        await this.wait(150);
        await this.tween(this.claw, { open: 1 }, 220);
        const c = this.carried; this.carried = null;
        this._remove(c);
        if (c === this.legend) this.legend = null;
        this.falling = { x: CHUTE_X, y: HOME_Y + r + 12, r, plugin: c.plugin, angle: c.angle };
        await this.tween(this.falling, { y: FLOOR - r - 4 }, 800, bounce);
        await this.wait(250);
        this.falling = null;
        if (!c.plugin.legend) this._spawn(X_MIN + Math.random() * (X_MAX - X_MIN), 60);
        await this.tween(this.claw, { open: .55 }, 200);
        await this.tween(this.claw, { x: startX }, 700);
      } else {
        const slipY = Math.max(HOME_Y + 40, destY - 120);
        await this.tween(this.claw, { y: slipY }, 650);
        await this.wait(120);
        if (this.carried) {
          const c = this.carried; this.carried = null;
          this.M.Body.setStatic(c, false);
          this.M.Body.setVelocity(c, { x: (Math.random() - .5) * 2, y: 1 });
        }
        await this.tween(this.claw, { open: .75 }, 160);
        await this.tween(this.claw, { y: HOME_Y }, 650);
        await this.tween(this.claw, { open: .55 }, 200);
      }
      if (error) throw error;
      return result;
    } finally {
      if (this.carried) { this.M.Body.setStatic(this.carried, false); this.carried = null; }
      this.forceLegend = false;
      this.busy = false;
    }
  }

  _nudge(target) {
    for (const b of this.capsules) {
      if (b === target || b.isStatic) continue;
      const dx = b.position.x - this.claw.x, dy = b.position.y - (this.claw.y + 30);
      const d = Math.hypot(dx, dy);
      if (d < 70) this.M.Body.applyForce(b, b.position, { x: Math.sign(dx || 1) * .0016, y: -.0012 });
    }
  }

  _remove(b) {
    this.M.Composite.remove(this.engine.world, b);
    this.capsules = this.capsules.filter(x => x !== b);
  }

  // Todas las cápsulas siguen dentro de la cabina (para pruebas)
  allInside() {
    return this.capsules.every(b => b.position.x > IN.l && b.position.x < IN.r && b.position.y > 0 && b.position.y < FLOOR + 2);
  }

  _tick(now) {
    this.tweens = this.tweens.filter(tw => {
      const p = Math.min(1, (now - tw.start) / tw.ms), e = tw.fn(p);
      for (const k in tw.to) tw.obj[k] = tw.from[k] + (tw.to[k] - tw.from[k]) * e;
      if (p >= 1) { tw.res(); return false; }
      return true;
    });
    if (this.carried) {
      this.M.Body.setPosition(this.carried, { x: this.claw.x, y: this.claw.y + this.carried.circleRadius + 14 });
    }
    this.M.Engine.update(this.engine, 1000 / 60);
    // red de seguridad: nada se sale de la cabina
    for (const b of this.capsules) {
      if (b.isStatic) continue;
      const r = b.circleRadius;
      if (b.position.y > FLOOR + 10 || b.position.x < TUBE.r + r - 2 && b.position.y > TUBE.top - 4) {
        this.M.Body.setPosition(b, { x: X_MIN + Math.random() * 100, y: 80 });
        this.M.Body.setVelocity(b, { x: 0, y: 0 });
      }
    }
    if (!this.reduced) for (const s of this.snow) { s.y += s.v; if (s.y > H) { s.y = -4; s.x = Math.random() * W; } }
  }

  // ---------- dibujo ----------
  _draw(now) {
    const c = this.ctx, t = (now - this.t0) / 1000;
    c.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    c.clearRect(0, 0, W, H);

    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#E8DCF8'); bg.addColorStop(.55, '#FBE3EE'); bg.addColorStop(1, '#FFF1F6');
    c.fillStyle = bg; this._rr(IN.l, IN.t, IN.r - IN.l, IN.b - IN.t, 14); c.fill();

    c.fillStyle = 'rgba(255,255,255,.9)';
    for (const s of this.snow) { c.beginPath(); c.arc(s.x, s.y, s.r, 0, 7); c.fill(); }
    c.fillStyle = 'rgba(138,106,140,.18)'; c.font = '600 20px Fredoka, sans-serif';
    for (const n of this.notes) c.fillText(n.ch, n.x, n.y + Math.sin(t + n.x) * (this.reduced ? 0 : 4));

    // piso
    c.fillStyle = '#F2D3E0'; c.fillRect(IN.l, FLOOR, IN.r - IN.l, IN.b - FLOOR);
    c.fillStyle = '#EAB8CC'; c.fillRect(IN.l, FLOOR, IN.r - IN.l, 3);

    this._drawTube();
    for (const b of this.capsules) if (b !== this.carried) this._drawCapsule(b.position.x, b.position.y, b.circleRadius, b.angle, b.plugin, t);
    this._drawOtter(this.otter.position.x, this.otter.position.y);
    if (this.falling) this._drawCapsule(this.falling.x, this.falling.y, this.falling.r, this.falling.angle, this.falling.plugin, t);
    this._drawCollie(54, FLOOR - 2);
    this._drawClaw(t);
    if (this.carried) this._drawCapsule(this.carried.position.x, this.carried.position.y, this.carried.circleRadius, 0, this.carried.plugin, t);

    // brillo del cristal
    c.save(); c.globalAlpha = .22; c.fillStyle = '#fff';
    c.beginPath(); c.moveTo(250, IN.t); c.lineTo(290, IN.t); c.lineTo(150, IN.b); c.lineTo(110, IN.b); c.closePath(); c.fill();
    c.globalAlpha = .12; c.beginPath(); c.moveTo(305, IN.t); c.lineTo(318, IN.t); c.lineTo(178, IN.b); c.lineTo(165, IN.b); c.closePath(); c.fill();
    c.restore();

    if (this.sleeping) this._drawSleep(t);
    this._drawLeds(t);
  }

  _rr(x, y, w, h, r) { const c = this.ctx; c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }

  _drawTube() {
    const c = this.ctx;
    c.save();
    c.fillStyle = 'rgba(255,255,255,.35)'; c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 2;
    this._rr(TUBE.l + 2, TUBE.top, TUBE.r - TUBE.l - 2, FLOOR - TUBE.top, 10); c.fill(); c.stroke();
    c.fillStyle = '#E8546B'; this._rr(TUBE.l + 2, TUBE.top - 8, TUBE.r - TUBE.l - 2, 10, 5); c.fill();
    c.fillStyle = '#fff'; c.font = '700 9px Fredoka, sans-serif'; c.textAlign = 'center';
    c.fillText('PREMIOS', CHUTE_X, TUBE.top - 0.5);
    c.restore();
  }

  _drawCapsule(x, y, r, angle, p, t) {
    const c = this.ctx;
    c.save(); c.translate(x, y); c.rotate(angle);
    if (p.legend) {
      const g = c.createLinearGradient(-r, -r, r, r);
      const hue = (t * 40) % 360;
      for (let i = 0; i < 6; i++) g.addColorStop(i / 5, `hsl(${(hue + i * 60) % 360} 85% 80%)`);
      c.shadowColor = 'rgba(255,220,120,.9)'; c.shadowBlur = 16 + Math.sin(t * 3) * 6;
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, Math.PI, 0); c.fill();
      c.shadowBlur = 0;
      c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, r, 0, Math.PI); c.fill();
      c.fillStyle = '#5B3A5E'; c.fillRect(-r, -2, r * 2, 4);
      c.rotate(-angle);
      c.font = `${r}px serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(this.legendDay ? '⭐' : '🔒', 0, 1);
      c.restore(); return;
    }
    c.fillStyle = p.color; c.beginPath(); c.arc(0, 0, r, Math.PI, 0); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, r, 0, Math.PI); c.fill();
    c.fillStyle = 'rgba(91,58,94,.85)'; c.fillRect(-r, -1.5, r * 2, 3);
    if (p.flower) {
      c.fillStyle = 'rgba(255,255,255,.9)';
      for (let k = 0; k < 5; k++) { const a = k * 1.2566; c.beginPath(); c.arc(Math.cos(a) * 3.2, -r * .5 + Math.sin(a) * 3.2, 2.3, 0, 7); c.fill(); }
      c.fillStyle = '#F4C95D'; c.beginPath(); c.arc(0, -r * .5, 1.8, 0, 7); c.fill();
    }
    c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.ellipse(-r * .4, -r * .55, r * .22, r * .12, -.6, 0, 7); c.fill();
    c.restore();
  }

  _drawClaw(t) {
    const c = this.ctx, { x, y, open } = this.claw;
    c.save();
    // riel
    const rail = c.createLinearGradient(0, RAIL_Y - 6, 0, RAIL_Y + 6);
    rail.addColorStop(0, '#fff'); rail.addColorStop(1, '#C9B6D6');
    c.fillStyle = rail; this._rr(IN.l + 6, RAIL_Y - 5, IN.r - IN.l - 12, 10, 5); c.fill();
    c.fillStyle = '#5B3A5E'; this._rr(x - 18, RAIL_Y - 9, 36, 18, 6); c.fill();
    // cable
    c.strokeStyle = '#8A6A8C'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, RAIL_Y + 8); c.lineTo(x, y - 10); c.stroke();
    // pinzas
    const spread = .25 + open * .75;
    c.lineCap = 'round'; c.lineWidth = 5;
    for (const side of [-1, 1]) {
      const metal = c.createLinearGradient(x, y, x + side * 24, y + 30);
      metal.addColorStop(0, '#F3E9F7'); metal.addColorStop(1, '#B9A3C9');
      c.strokeStyle = metal;
      const kx = x + side * (8 + 10 * spread), ky = y + 14;
      const tx = x + side * (4 + 14 * spread), ty = y + 32;
      c.beginPath(); c.moveTo(x + side * 6, y + 2); c.lineTo(kx, ky); c.lineTo(tx - side * 6, ty); c.stroke();
    }
    // cabeza
    const head = c.createLinearGradient(x - 16, y - 12, x + 16, y + 8);
    head.addColorStop(0, '#FFD9E8'); head.addColorStop(.5, '#F7C6D9'); head.addColorStop(1, '#E59BBB');
    c.fillStyle = head; this._rr(x - 16, y - 12, 32, 18, 8); c.fill();
    c.fillStyle = '#E8546B'; c.beginPath(); c.arc(x, y - 3, 3.5, 0, 7); c.fill();
    c.restore();
  }

  // Peluche de border collie café clarito ("rubiecito"), guardián de la salida
  _drawCollie(cx, base) {
    const c = this.ctx, tan = '#E2C08D', dark = '#C9A06A', cream = '#FFF1DC';
    c.save(); c.translate(cx, base);
    c.fillStyle = tan; c.beginPath(); c.ellipse(0, -18, 20, 18, 0, 0, 7); c.fill();            // cuerpo
    c.fillStyle = cream; c.beginPath(); c.ellipse(0, -14, 9, 13, 0, 0, 7); c.fill();            // pecho
    c.fillStyle = tan; c.beginPath(); c.ellipse(-12, -3, 7, 4, 0, 0, 7); c.ellipse(12, -3, 7, 4, 0, 0, 7); c.fill(); // patitas
    c.fillStyle = tan; c.beginPath(); c.arc(0, -44, 15, 0, 7); c.fill();                        // cabeza
    c.fillStyle = cream; c.beginPath(); c.moveTo(-3, -58); c.lineTo(3, -58); c.lineTo(6, -38); c.lineTo(-6, -38); c.closePath(); c.fill(); // franja
    c.beginPath(); c.ellipse(0, -37, 8, 6, 0, 0, 7); c.fill();                                   // hocico
    c.fillStyle = dark;
    c.beginPath(); c.ellipse(-13, -52, 5, 9, -.5, 0, 7); c.fill(); c.beginPath(); c.ellipse(13, -52, 5, 9, .5, 0, 7); c.fill(); // orejas
    c.fillStyle = '#5B3A5E';
    if (this.sleeping) { c.lineWidth = 1.6; c.strokeStyle = '#5B3A5E'; c.beginPath(); c.arc(-6, -46, 2.5, 0, Math.PI); c.stroke(); c.beginPath(); c.arc(6, -46, 2.5, 0, Math.PI); c.stroke(); }
    else { c.beginPath(); c.arc(-6, -46, 2, 0, 7); c.arc(6, -46, 2, 0, 7); c.fill(); }
    c.beginPath(); c.arc(0, -39, 2.4, 0, 7); c.fill();
    c.fillStyle = '#F7A1BC'; c.beginPath(); c.arc(-10, -40, 2.5, 0, 7); c.arc(10, -40, 2.5, 0, 7); c.fill();
    if (this.sleeping) { // gorrito de dormir
      c.fillStyle = '#D9C8F2'; c.beginPath(); c.moveTo(-14, -55); c.lineTo(14, -55); c.lineTo(20, -76); c.closePath(); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(21, -77, 4, 0, 7); c.fill(); c.fillRect(-15, -58, 30, 5);
    }
    c.restore();
  }

  // Nutria de peluche original (diseño propio): cabeza ancha, orejitas bajas, bigotes y colita
  _drawOtter(cx, cy) {
    const c = this.ctx, brown = '#A97C5C', dark = '#8C6447', cream = '#FBE9D4';
    c.save(); c.translate(cx, cy);
    c.fillStyle = dark; c.beginPath(); c.ellipse(26, 18, 16, 7, -.5, 0, 7); c.fill();          // colita
    c.fillStyle = brown; c.beginPath(); c.ellipse(0, 8, 26, 24, 0, 0, 7); c.fill();          // cuerpo
    c.fillStyle = cream; c.beginPath(); c.ellipse(0, 12, 16, 15, 0, 0, 7); c.fill();         // pancita
    c.fillStyle = brown; c.beginPath(); c.ellipse(0, -18, 22, 16, 0, 0, 7); c.fill();        // cabeza ancha
    c.beginPath(); c.arc(-19, -22, 4, 0, 7); c.arc(19, -22, 4, 0, 7); c.fill();               // orejitas bajas
    c.fillStyle = cream; c.beginPath(); c.ellipse(0, -11, 13, 8, 0, 0, 7); c.fill();         // hocico
    c.fillStyle = '#5B3A5E';
    if (this.sleeping) { c.lineWidth = 1.6; c.strokeStyle = '#5B3A5E'; c.beginPath(); c.arc(-8, -21, 2.5, 0, Math.PI); c.stroke(); c.beginPath(); c.arc(8, -21, 2.5, 0, Math.PI); c.stroke(); }
    else { c.beginPath(); c.arc(-8, -21, 2.3, 0, 7); c.arc(8, -21, 2.3, 0, 7); c.fill(); }
    c.fillStyle = '#5B3A5E'; c.beginPath(); c.ellipse(0, -14, 3.6, 2.6, 0, 0, 7); c.fill();  // nariz
    c.strokeStyle = 'rgba(91,58,94,.55)'; c.lineWidth = 1;
    for (const s of [-1, 1]) for (const dy of [-11, -8]) { c.beginPath(); c.moveTo(s * 7, dy); c.lineTo(s * 17, dy - 2 + (dy + 9)); c.stroke(); } // bigotes
    c.fillStyle = '#F7A1BC'; c.beginPath(); c.arc(-13, -14, 2.4, 0, 7); c.arc(13, -14, 2.4, 0, 7); c.fill();
    c.fillStyle = brown; c.beginPath(); c.ellipse(-9, 2, 6, 5, 0, 0, 7); c.ellipse(9, 2, 6, 5, 0, 0, 7); c.fill(); // patitas
    c.fillStyle = '#F7C6D9'; for (let k = 0; k < 5; k++) { const a = k * 1.2566; c.beginPath(); c.arc(Math.cos(a) * 4, -3 + Math.sin(a) * 4, 3, 0, 7); c.fill(); }
    c.fillStyle = '#F4C95D'; c.beginPath(); c.arc(0, -3, 2.4, 0, 7); c.fill();
    c.restore();
  }

  _drawSleep(t) {
    const c = this.ctx;
    c.save(); c.fillStyle = 'rgba(60,40,90,.38)'; this._rr(IN.l, IN.t, IN.r - IN.l, IN.b - IN.t, 14); c.fill();
    c.fillStyle = '#fff'; c.textAlign = 'center';
    const z = ['z', 'z', 'Z'];
    z.forEach((ch, i) => { c.font = `700 ${18 + i * 8}px Fredoka, sans-serif`;
      c.globalAlpha = .5 + .5 * Math.sin(t * 2 + i); c.fillText(ch, 200 + i * 22, 210 - i * 26 - (this.reduced ? 0 : (t * 8 + i * 10) % 12)); });
    c.restore();
  }

  _drawLeds(t) {
    const c = this.ctx, cols = ['#FF9FC6', '#FFE08A', '#A8E6CF', '#A9D3F5', '#D7B8F5'];
    const pts = [];
    for (let x = 22; x < W - 10; x += 22) { pts.push([x, 7]); }
    for (let y = 29; y < H - 10; y += 22) { pts.push([W - 7, y]); }
    for (let x = W - 22; x > 10; x -= 22) { pts.push([x, H - 7]); }
    for (let y = H - 29; y > 10; y -= 22) { pts.push([7, y]); }
    const step = this.reduced || this.sleeping ? 0 : Math.floor(t * 4);
    pts.forEach(([x, y], i) => {
      const on = this.sleeping ? .35 : ((i + step) % 3 === 0 ? 1 : .45);
      c.globalAlpha = on; c.fillStyle = cols[(i + step) % cols.length];
      c.beginPath(); c.arc(x, y, 3.2, 0, 7); c.fill();
    });
    c.globalAlpha = 1;
  }
}
