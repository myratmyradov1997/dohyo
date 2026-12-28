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

function ringVisible(c) {
  const r = c.getBoundingClientRect();
  return r.width && r.height && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight &&
    (c.checkVisibility ? c.checkVisibility({ visibilityProperty: true, opacityProperty: true }) : getComputedStyle(c).visibility !== "hidden");
}

class Ring {
  constructor(canvas, meta) {
    this.canvas = canvas;
    this.meta = meta;
    this.gears = [1, 1];
    this.skins = [null, null];
    this.marks = [];
    this.names = ["", ""];
    this.rays = [true, false];
    this.redraw = () => {};
    new ResizeObserver(() => this.redraw()).observe(canvas);
    new IntersectionObserver(([e]) => {
      this.off = !e.isIntersecting;
      if (!this.off) this.redraw();
    }).observe(canvas);
  }

  draw(tape, t) {
    const c = this.canvas, dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = Math.round(c.clientWidth * dpr);
    if (!size || this.off || document.hidden || !ringVisible(c)) return;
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
    if (b) tape.foe === "cube" ? this.cube(g, b) : this.robot(g, b, WEST, this.names[1], tape.gears);
    if (a) this.robot(g, a, EAST, this.names[0], tape.gears);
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

  robot(g, b, color, name, gears) {
    const side = color === EAST ? 0 : 1, gear = gears?.[side] ?? this.gears[side], skin = this.skins[side];
    const s = this.sink(b), k = this.meta.half * s / 75, w = [15, 23, 33][gear], r = [40, 32, 36][gear];
    g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(k, k);
    g.globalAlpha = s < 1 ? 0.35 + s * 0.6 : 1;
    const dark = "#101724", steel = "#c7d4e5";
    const box = (c, x, y, a, d, rad = 0) => {
      g.fillStyle = c; g.beginPath(); g.roundRect(x, y, a, d, rad); g.fill();
    };
    const dot = (c, x, y, a) => {
      g.fillStyle = c; g.beginPath(); g.arc(x, y, a, 0, 7); g.fill();
    };
    const fill = (c,...path) => {
      g.beginPath(); g.moveTo(...path[0]);
      for (const p of path.slice(1)) g.lineTo(...p);
      g.fillStyle = c; g.fill();
    };
    box("#0008", -71, -70, 145, 137, 13);
    box(dark, -75, -55, 134, 110, 10);
    box(color, -74, -53, 134, 106, gear === 0 ? 20 : 8);
    box("#ffffff40", -64, 42, 110, 5, 2);
    const blade = gear === 2 ? 35 : 22;
    box("#7e90aa", 75 - blade, -74, blade, 148, 4);
    box(steel, 80 - blade, -71, blade - 5, 142, 3);
    box("#fff", 70, -71, 5, 142);
    for (const j of [-1, 1]) {
      const y = j * (75 - w / 2), v = j > 0 ? b.l : b.r;
      const start = gear===2 ? -75 : -18-r, end = gear===2 ? 47 : r-18;
      box(dark,start,y-w/2,end-start,w,5);
      for (let x=start+4;x<end-4;x+=10) box("#414b5a",x,y-w/2,5,w,1);
      if (gear === 2) {
        dot(steel,-59,j*31,10); dot(dark,-59,j*31,7);
        box(dark,54,-74,15,148);
        for (let i=-3;i<=3;i++) {
          const t = i*20;
          fill("#ffcc19",[54,t-9],[69,t],[69,t+10],[54,t+1]);
        }
      }
      if (v) box(v > 0 ? "#8df0a8" : "#ffb35c", -9, y - 5, v * .55, 10, 3);
      if (gear!==2) dot(steel, -64, j * 35, 4);
    }
    if (gear === 0) {
      box(dark, -75, -66, 19, 132, 4);
      box(color, -73, -64, 12, 128, 3);
      box("#fff", -73, -9, 12, 18);
    }
    box("#105446", -39, -19, 46, 38, 4);
    box(dark, -29, -12, 23, 24, 2);
    for (let x = -33; x < 5; x += 7) for (const j of [-16, 16]) box("#ffce69", x, j - 2, 4, 4);
    for (const j of [-1, 0, 1]) {
      g.save(); g.translate(48, 56 * j); g.rotate(.8 * j);
      box(dark, -10, -14, 20, 28, 4); box("#89ecff", 4, -10, 6, 20, 2);
      g.restore();
      const on = b.bits & (j === 0 ? 4 : j > 0 ? 1 : 2), x = j ? 28 : -52;
      dot(dark, x, j * 36, 10); dot(on ? "#fff" : "#556177", x, j * 36, on ? 8 : 5);
    }
    if (skin != null) {
      g.translate(-13, 0);
      const gold = "#ffc338", white = "#fff9eb", orange = "#ff872c";
      const line = (c, w, ...path) => {
        g.strokeStyle = c; g.lineWidth = w; g.lineJoin = "round"; g.lineCap = "round";
        g.beginPath(); g.moveTo(...path[0]);
        for (const p of path.slice(1)) g.lineTo(...p);
        g.stroke();
      };
      if ([0,1,7].includes(skin)) g.scale(1.3,1.3);
      switch (skin) {
        case 0:
          for (let i = 0; i < 6; i++) dot(i % 2 ? "#ffc477" : "#834323", 0, 0, 24 - i * 4);
          break;
        case 1:
          dot(gold, 0, 0, 24); dot("#e44767", 0, 0, 19); dot(white, 0, 0, 14);
          dot("#19bcae", 0, 0, 10); dot(gold, 0, 0, 5);
          break;
        case 2:
          box("#ff2439",5,-51,22,102,4);
          for (const j of [-1,1]) line("#ff2439",16,[12,j*24],[-15,j*18],[-34,j*36],[-54,j*44]);
          break;
        case 3:
          for (const j of [-1,1]) fill(white,[22,j*24],[30,j*50],[43,j*71],[45,j*29]);
          dot(gold,65,0,17); dot(dark,65,0,9);
          break;
        case 4:
          box(dark,8,-14,41,52,10); dot(gold,0,13,34); dot("#344364",0,13,29);
          dot(gold,25,13,9); dot(dark,30,-32,17); dot("#fffb56",30,-32,13);
          break;
        case 5:
          fill("#ffe121",[-39,19],[15,-14],[12,0],[56,-19],[-2,17],[2,2]);
          break;
        case 6:
          for (const j of [-1,1]) {
            fill(orange,[23,j*10],[42,j*31],[18,j*56]);
            fill(white,[26,j*20],[36,j*31],[22,j*46]);
          }
          line(orange,25,[-41,0],[-46,24],[-33,45]);
          fill(white,[-46,45],[-19,38],[-25,67]);
          break;
        case 7:
          for (const j of [-1, 1]) {
            dot(steel, -12, j * 16, 11); dot(dark, -12, j * 16, 6);
            dot(dark, 5, j * 16, 16); dot(gold, 6, j * 16, 6);
          }
          break;
        case 8:
          for (const j of [-1,0,1]) {
            dot(white,34,j*35,18); dot(dark,41,j*35,11); dot(white,45,j*35+4,3);
          }
          break;
        case 9:
          for (let i=0;i<36;i++) {
            const a = i*Math.PI/18;
            dot(i%2 ? white : "#ded3bb",56*Math.cos(a),47*Math.sin(a),10);
          }
          dot(white,60,0,14);
          for (const j of [-1,1]) line(white,8,[60,j*16],[69,j*28],[74,j*17],[82,j*33]);
      }
    }
    g.restore();
    if (name && skin == null) this.label(g, [...name][0].toUpperCase(), b.x - .01 * Math.cos(b.a), b.y - .01 * Math.sin(b.a), .058 * s, "#fff");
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
  // К соседней строке программы: вперёд или назад по записи.
  line(way) {
    if (!this.tape) return;
    this.pause();
    const at = f => this.tape.at("a", f).line, end = this.tape.frames - 1;
    let f = this.frame;
    if (way > 0) { const was = at(f); while (f < end && at(f) === was) f++; }
    else { if (f > 0) f--; const was = at(f); while (f > 0 && at(f - 1) === was) f--; }
    this.seek(f * this.tape.dt);
  }
  step(now) {
    if (!this.playing) return;
    if (this.last) this.ring.pace?.(now - this.last);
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
