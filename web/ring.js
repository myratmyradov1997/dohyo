// Ринг: рисует запись раунда и проигрывает её с перемоткой.
"use strict";

const EAST = "#e2452f", WEST = "#2f7bea";
const STRIDE = 10;

// Старые браузеры не умеют скруглять углы на холсте: рисуем обычный прямоугольник.
CanvasRenderingContext2D.prototype.roundRect ??= function (x, y, w, h) { this.rect(x, y, w, h); };

class Tape {
  constructor(raw) {
    Object.assign(this, raw);
    this.length = (this.frames - 1) * this.dt;
  }
  at(side, f) {
    const s = this[side], i = Math.max(0, Math.min(this.frames - 1, f)) * STRIDE;
    if (!s.length) return null;
    return {
      x: s[i] / 1e4, y: s[i + 1] / 1e4, a: s[i + 2] / 1e3, l: s[i + 3], r: s[i + 4],
      front: s[i + 5], left: s[i + 6], right: s[i + 7], bits: s[i + 8], line: s[i + 9],
    };
  }
  between(side, t) {
    const f = Math.max(0, Math.min(this.frames - 1, t / this.dt)), i = Math.floor(f), k = f - i;
    const p = this.at(side, i);
    if (!p || k === 0 || this.cuts.includes(i + 1)) return p;
    const q = this.at(side, i + 1);
    return { ...p, x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, a: p.a + (q.a - p.a) * k };
  }
}

class Ring {
  constructor(canvas, meta) {
    this.canvas = canvas;
    this.meta = meta;
    this.marks = [];
    this.names = ["", ""];
    this.rays = [true, false];
    this.redraw = () => {};
    new ResizeObserver(() => this.redraw()).observe(canvas);
  }

  draw(tape, t) {
    const c = this.canvas, dpr = window.devicePixelRatio || 1;
    const size = Math.round(c.clientWidth * dpr);
    if (!size) return;
    if (c.width !== size) { c.width = size; c.height = size; }
    const g = c.getContext("2d"), m = this.meta;
    const k = size / 1.17;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, size, size);
    g.setTransform(k, 0, 0, -k, size / 2, size / 2);
    this.floor(g, m);
    if (!tape) { this.targets(g, m); this.opening(g); return; }
    const f = Math.min(tape.frames - 1, Math.floor(t / tape.dt));
    this.targets(g, m);
    this.trail(g, tape, "a", f, EAST);
    if (tape.foe === "robot") this.trail(g, tape, "b", f, WEST);
    const a = tape.between("a", t), b = tape.between("b", t);
    if (a && this.rays[0]) this.beams(g, a, EAST);
    if (b && tape.foe === "robot" && this.rays[1]) this.beams(g, b, WEST);
    if (b) tape.foe === "cube" ? this.cube(g, b) : this.robot(g, b, WEST, this.names[1]);
    if (a) this.robot(g, a, EAST, this.names[0]);
    if (a && b) this.clash(g, tape, f, a, b);
  }

  // До запуска показываем, как всё стоит на старте.
  opening(g) {
    const s = this.scene;
    if (!s) return;
    const still = i => ({ x: s[i], y: s[i + 1], a: s[i + 2], l: 0, r: 0, bits: 0 });
    if (s.length > 3) this.foe === "cube" ? this.cube(g, still(3)) : this.robot(g, still(3), WEST, this.names[1]);
    this.robot(g, still(0), EAST, this.names[0]);
  }

  floor(g, m) {
    g.beginPath(); g.arc(0, -0.012, m.ring + 0.006, 0, 7); g.fillStyle = "rgba(0,0,0,.45)"; g.fill();
    g.beginPath(); g.arc(0, 0, m.ring, 0, 7); g.fillStyle = "#f3f4f6"; g.fill();
    g.beginPath(); g.arc(0, 0, m.white, 0, 7); g.fillStyle = "#1b1d23"; g.fill();
    g.fillStyle = "#5d4033";
    g.fillRect(-0.055, -0.05, 0.01, 0.1);
    g.fillRect(0.045, -0.05, 0.01, 0.1);
  }

  targets(g, m) {
    this.marks.forEach(([x, y], i) => {
      g.beginPath(); g.arc(x, y, m.mark, 0, 7);
      g.fillStyle = "rgba(240,178,41,.16)"; g.fill();
      g.setLineDash([0.018, 0.012]); g.lineWidth = 0.005; g.strokeStyle = "#f0b229"; g.stroke(); g.setLineDash([]);
      if (this.marks.length > 1) this.label(g, String(i + 1), x, y, 0.06, "#f0b229");
    });
  }

  label(g, text, x, y, size, color) {
    g.save(); g.translate(x, y); g.scale(size / 100, -size / 100);
    g.font = "700 100px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "central";
    g.fillStyle = color; g.fillText(text, 0, 6); g.restore();
  }

  trail(g, tape, side, f, color) {
    const from = Math.max(0, f - 45, ...tape.cuts.filter(c => c <= f));
    g.lineWidth = 0.008; g.lineCap = "round"; g.strokeStyle = color;
    for (let i = from + 1; i <= f; i += 2) {
      const p = tape.at(side, i - 1), q = tape.at(side, Math.min(f, i + 1));
      g.globalAlpha = 0.45 * (i - from) / (f - from + 1);
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
    }
    g.globalAlpha = 1;
  }

  beams(g, b, color) {
    const h = this.meta.half, sin = Math.sin(b.a), cos = Math.cos(b.a);
    const beam = (fx, fy, turn, d) => {
      const x = b.x + fx * cos - fy * sin, y = b.y + fx * sin + fy * cos, seen = d < 100;
      const len = (seen ? d : 60) / 100, a = b.a + turn;
      g.lineWidth = seen ? 0.007 : 0.004; g.strokeStyle = seen ? "#ffd84d" : color;
      g.globalAlpha = seen ? 0.95 : 0.55;
      if (!seen) g.setLineDash([0.012, 0.014]);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
      g.setLineDash([]);
      if (seen) { g.beginPath(); g.arc(x + Math.cos(a) * len, y + Math.sin(a) * len, 0.009, 0, 7); g.fillStyle = "#ffd84d"; g.fill(); }
      g.globalAlpha = 1;
    };
    beam(h, 0, 0, b.front); beam(h, h, 0.8, b.left); beam(h, -h, -0.8, b.right);
  }

  // Робот за краем ринга проваливается: становится меньше и темнее.
  sink(b) { return Math.max(0.55, 1 - Math.max(0, Math.hypot(b.x, b.y) - this.meta.ring) * 3); }

  robot(g, b, color, name) {
    const h = this.meta.half, s = this.sink(b);
    g.save(); g.translate(b.x, b.y); g.scale(s, s); g.rotate(b.a); g.globalAlpha = s < 1 ? 0.35 + s * 0.6 : 1;
    g.fillStyle = "rgba(0,0,0,.4)"; g.beginPath(); g.roundRect(-h + 0.004, -h - 0.006, 2 * h, 2 * h, 0.014); g.fill();
    g.fillStyle = "#0c0d10";
    g.fillRect(-0.04, h - 0.012, 0.062, 0.02); g.fillRect(-0.04, -h - 0.008, 0.062, 0.02);
    g.fillStyle = color; g.beginPath(); g.roundRect(-h, -h + 0.006, 2 * h - 0.014, 2 * h - 0.012, 0.013); g.fill();
    g.fillStyle = "#d9dde4"; g.beginPath(); g.moveTo(h - 0.02, h - 0.004); g.lineTo(h, h - 0.012); g.lineTo(h, -h + 0.012); g.lineTo(h - 0.02, -h + 0.004); g.fill();
    // мощность моторов: полоска у каждого колеса, вперёд или назад
    const power = (y, v) => { g.fillStyle = v >= 0 ? "#8df0a8" : "#ffb35c"; g.fillRect(-0.01, y - 0.004, 0.055 * v / 100, 0.008); };
    power(h - 0.004, b.l); power(-h + 0.004, b.r);
    const eye = (x, y, on) => { g.beginPath(); g.arc(x, y, 0.008, 0, 7); g.fillStyle = on ? "#fff" : "#20242e"; g.fill(); };
    eye(0.05, 0.05, b.bits & 1); eye(0.05, -0.05, b.bits & 2); eye(-0.06, 0, b.bits & 4);
    g.restore();
    if (name) { g.globalAlpha = s < 1 ? s : 1; this.label(g, [...name][0].toUpperCase(), b.x, b.y, 0.07 * s, "#fff"); g.globalAlpha = 1; }
    if (b.bits & 16) this.label(g, "!", b.x, b.y + 0.12, 0.09, "#ffd84d");
  }

  cube(g, b) {
    const h = this.meta.half * 0.8, s = this.sink(b);
    g.save(); g.translate(b.x, b.y); g.scale(s, s); g.rotate(b.a);
    g.fillStyle = "#c8925a"; g.fillRect(-h, -h, 2 * h, 2 * h);
    g.strokeStyle = "#8a5c30"; g.lineWidth = 0.007; g.strokeRect(-h, -h, 2 * h, 2 * h);
    g.beginPath(); g.moveTo(-h, -h); g.lineTo(h, h); g.moveTo(-h, h); g.lineTo(h, -h); g.stroke();
    g.restore();
  }

  clash(g, tape, f, a, b) {
    let since = -1;
    for (let i = f; i > Math.max(0, f - 7); i--) {
      if ((tape.at("a", i).bits & 8) && !(tape.at("a", i - 1).bits & 8)) { since = f - i; break; }
    }
    if (since < 0) return;
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    g.globalAlpha = 1 - since / 7; g.lineWidth = 0.007; g.strokeStyle = "#fff";
    for (let i = 0; i < 6; i++) {
      const w = i * Math.PI / 3 + 0.3, r = 0.03 + since * 0.008;
      g.beginPath(); g.moveTo(x + Math.cos(w) * r, y + Math.sin(w) * r); g.lineTo(x + Math.cos(w) * (r + 0.03), y + Math.sin(w) * (r + 0.03)); g.stroke();
    }
    g.globalAlpha = 1;
  }
}

// Проигрыватель: время, пауза, скорость. onframe(номер кадра) и onend() слушает страница.
class Show {
  constructor(ring) {
    this.ring = ring; this.tape = null; this.t = 0; this.speed = 1; this.playing = false;
    this.onframe = () => {}; this.onend = () => {}; this.onstate = () => {};
    ring.redraw = () => ring.draw(this.tape, this.t);
    this.step = this.step.bind(this);
  }
  load(raw, play = true) {
    this.tape = raw ? new Tape(raw) : null;
    this.t = 0; this.ended = false;
    this.paint();
    play && raw ? this.play() : this.pause();
  }
  get frame() { return this.tape ? Math.min(this.tape.frames - 1, Math.floor(this.t / this.tape.dt + 1e-6)) : 0; }
  paint() { this.ring.draw(this.tape, this.t); this.onframe(this.frame); }
  play() {
    if (!this.tape) return;
    if (this.t >= this.tape.length) this.t = 0;
    this.playing = true; this.last = 0; this.onstate();
    cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this.step);
  }
  pause() { this.playing = false; cancelAnimationFrame(this.raf); this.onstate(); }
  toggle() { this.playing ? this.pause() : this.play(); }
  seek(t) { if (!this.tape) return; this.t = Math.max(0, Math.min(this.tape.length, t)); this.paint(); }
  step(now) {
    if (!this.playing) return;
    if (this.last) this.t += Math.min(0.1, (now - this.last) / 1000) * this.speed;
    this.last = now;
    if (this.t >= this.tape.length) {
      this.t = this.tape.length; this.paint(); this.pause();
      if (!this.ended) { this.ended = true; this.onend(); }
      return;
    }
    this.paint();
    this.raf = requestAnimationFrame(this.step);
  }
}
