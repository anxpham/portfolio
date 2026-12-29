// live.js lights up the layouts. Each class turns a small simulation into lights at real places on a chip.

const MINT = [.45, 1, .80], PALE = [.78, 1, .93], WARM = [1, .62, .30];
const DAY = [.02, .50, .38], BRICK = [.72, .36, .08], BRIGHT = [0, .74, .50];                          // lines, which must show on a light ground
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

// ---------------------------------------------------------------- Conway's Game of Life, 32 x 32, dead border
export const PATTERNS = {
  Acorn: [[15, 14], [16, 16], [17, 13], [17, 14], [17, 17], [17, 18], [17, 19]],
  Glider: [[2, 3], [3, 4], [4, 2], [4, 3], [4, 4]],
  'R-pentomino': [[14, 16], [14, 17], [15, 15], [15, 16], [16, 16]],
  Pulsar: (() => { const o = []; for (const [r, cs] of [[-6, [-4, -3, -2, 2, 3, 4]], [-1, [-4, -3, -2, 2, 3, 4]], [1, [-4, -3, -2, 2, 3, 4]], [6, [-4, -3, -2, 2, 3, 4]]]) for (const c of cs) o.push([16 + r, 16 + c], [16 + c, 16 + r]); return o; })(),
};
export class Life {
  constructor(d) { this.d = d; this.now = new Uint8Array(1024); this.glow = new Float32Array(1024); this.gen = 0; this.watch = []; this.load('Acorn'); }
  load(name) {
    this.now.fill(0); this.gen = 0; this.name = name;
    if (name === 'Random') for (let i = 0; i < 1024; i++) this.now[i] = Math.random() < .3 ? 1 : 0;
    else for (const [r, c] of PATTERNS[name] || []) this.now[r * 32 + c] = 1;
    this.tell();
  }
  flip(r, c) { this.now[r * 32 + c] ^= 1; this.tell(); }
  step() {
    const a = this.now, b = new Uint8Array(1024);
    for (let r = 0; r < 32; r++) for (let c = 0; c < 32; c++) {
      let n = 0; for (let y = Math.max(0, r - 1); y <= Math.min(31, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(31, c + 1); x++) if (y !== r || x !== c) n += a[y * 32 + x];
      b[r * 32 + c] = n === 3 || (n === 2 && a[r * 32 + c]) ? 1 : 0;
    }
    this.now = b; this.gen++; this.tell();
  }
  tell() { this.watch.forEach(f => f(this)); }
  settle(dt) { let moving = false; for (let i = 0; i < 1024; i++) { const t = this.now[i], g = this.glow[i]; if (g !== t) { const n = g + (t - g) * Math.min(1, dt * (t ? 16 : 7)); this.glow[i] = Math.abs(n - t) < .01 ? t : n; moving = true; } } return moving; }
}
// Draws the game on the chip. unfold 0: at the real flip-flops. unfold 1: as a flat board floating above the die.
export class LifeOnChip {
  constructor(view, life) {
    this.v = view; this.life = life; this.unfold = 0; this.threads = 0; this.links = 0; const d = life.d;
    this.hot = -1; this.items = d.x.map((x, i) => ({ x, y: d.y[i], w: 7.8, h: 2.72, z: 3.8, color: MINT, a: 0 }));
    this.q = view.setQuads('glow', this.items, 0); this.q.pad = 2.2; this.q.minPx = 2.2;
    this.feet = view.setQuads('feet', this.items, 0); this.feet.minPx = 2.2; this.feet.hidden = true; // the lights that stay on the chip while the board is up
    this.ln = new Float32Array(1024 * 10); view.setLines('threads', this.ln, 1.1);
    const L = []; for (let r = 0; r < 32; r++) for (let c = 0; c < 32; c++) { if (c < 31) L.push([r * 32 + c, r * 32 + c + 1]); if (r < 31) L.push([r * 32 + c, r * 32 + c + 32]); }
    this.pairs = L; this.gl2 = new Float32Array(L.length * 10); view.setLines('links', this.gl2, 1.2);
  }
  board(i) { const s = this.v.W * .78, p = s / 32, r = i >> 5, c = i & 31; return [this.v.W * .11 + (c + .5) * p, this.v.H * .11 + (31 - r + .5) * p, this.up ?? 250, p * .84]; }
  // the cell of the flat board under a point of the screen, or -1
  at(px, py) { const v = this.v, p = v.W * .78 / 32, g = this.unfold > .98 && v.ground(px, py, this.up ?? 250); if (!g) return -1; const c = Math.floor((g[0] - v.W * .11) / p), r = 31 - Math.floor((g[1] - v.H * .11) / p); return c >= 0 && c < 32 && r >= 0 && r < 32 ? r * 32 + c : -1; }
  place(i) {
    const d = this.life.d, near = this.v.cam.width < 190, z0 = near ? 1.12 : 3.8;
    if (!this.unfold) return [d.x[i], d.y[i], z0, 7.8, 2.72];
    const b = this.board(i), t = ease(this.unfold * 1.35 - .35 * ((i * 37) % 101) / 101); return [d.x[i] + (b[0] - d.x[i]) * t, d.y[i] + (b[1] - d.y[i]) * t, z0 + (b[2] - z0) * t, 7.8 + (b[3] - 7.8) * t, 2.72 + (b[3] - 2.72) * t];
  }
  draw(strength = 1) {
    const night = +this.night || 0, lit = (a, b) => a.map((c, n) => c + (b[n] - c) * night), INK = lit(BRIGHT, [.22, .92, .68]), RUST = lit(BRICK, [1, .60, .28]); // the darker the room (0 to 1), the brighter the lines
    const F = this.q.data, g = this.life.glow, near = this.v.cam.width < 190, idle = .035 * this.unfold;
    for (let i = 0, k = 0; i < 1024; i++, k += 9) { const p = this.place(i), a = (i === this.hot ? Math.max(g[i], .4) : g[i]) * strength; F[k] = p[0]; F[k + 1] = p[1]; F[k + 2] = p[3] / 2; F[k + 3] = p[4] / 2; F[k + 4] = MINT[0] + (INK[0] - MINT[0]) * this.unfold; F[k + 5] = MINT[1] + (INK[1] - MINT[1]) * this.unfold; F[k + 6] = MINT[2] + (INK[2] - MINT[2]) * this.unfold; F[k + 7] = Math.max(a * (near ? .95 : 1), idle * 2); F[k + 8] = p[2]; }
    this.q.through = !near; this.q.hidden = !!this.v.cut; this.v.touchQuads('glow'); this.v.glowAmt = 1.7 * strength * (1 - this.unfold * (.85 - .30 * night));
    const up = this.unfold > 0 && !this.v.cut; this.feet.hidden = !up; if (up) { const D = this.feet.data, d = this.life.d, quiet = strength * (1 - (.4 - .15 * night) * Math.min(1, this.unfold * 4)); this.feet.pad = 1.2 + .4 * night; // the board is the star, so these are small and soft
      for (let i = 0, k = 0; i < 1024; i++, k += 9) { D[k] = d.x[i]; D[k + 1] = d.y[i]; D[k + 2] = 3.9; D[k + 3] = 1.36; D[k + 4] = MINT[0]; D[k + 5] = MINT[1]; D[k + 6] = MINT[2]; D[k + 7] = (i === this.hot ? Math.max(g[i], .4) : g[i]) * quiet; D[k + 8] = near ? 1.12 : 3.8; } this.feet.through = !near; this.v.touchQuads('feet'); }
    const on = this.threads > .002; this.v.lines.threads.hidden = !on;
    if (on) { const T = this.ln, d = this.life.d; for (let i = 0, k = 0; i < 1024; i++, k += 10) { const p = this.place(i), a = (.07 + .55 * g[i]) * this.threads; T[k] = d.x[i]; T[k + 1] = d.y[i]; T[k + 2] = 3.8; T[k + 3] = p[0]; T[k + 4] = p[1]; T[k + 5] = p[2]; T[k + 6] = INK[0]; T[k + 7] = INK[1]; T[k + 8] = INK[2]; T[k + 9] = a; } this.v.touchLines('threads'); }
    const lk = this.links > .002; this.v.lines.links.hidden = !lk;
    if (lk) { const T = this.gl2; this.pairs.forEach(([a, b], n) => { const k = n * 10, p = this.place(a), q = this.place(b), row = b - a === 1; T[k] = p[0]; T[k + 1] = p[1]; T[k + 2] = p[2] + .2; T[k + 3] = q[0]; T[k + 4] = q[1]; T[k + 5] = q[2] + .2; const c = row ? INK : RUST; T[k + 6] = c[0]; T[k + 7] = c[1]; T[k + 8] = c[2]; T[k + 9] = this.links * (row ? .42 : .55); }); this.v.touchLines('links'); }
  }
}

// ---------------------------------------------------------------- the GCD circuit: subtract, swap, stop
export function gcdSteps(a, b) {
  const s = [{ a, b, op: 'Load' }];
  while (s.length < 4000) { if (b === 0) { s.push({ a, b, op: 'Done' }); break; } if (a < b) { [a, b] = [b, a]; s.push({ a, b, op: 'Swap' }); } else { a -= b; s.push({ a, b, op: 'Subtract' }); } }
  return s;                                       // s.length - 1 is the number of busy clock cycles
}
export class GcdOnChip {
  constructor(view, d) {
    this.v = view; this.d = d; const it = (r, c) => ({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2, w: r[2], h: r[3], z: 3.8, color: c, a: 0 });
    this.q = view.setQuads('glow', [...d.A.map(r => it(r, MINT)), ...d.B.map(r => it(r, WARM))], 0); this.q.pad = 1.5; this.q.minPx = 2.6;
    this.g = view.setQuads('gates', d.gates.map(r => ({ ...it(r, [.62, 1, .86]), a: .34 })), 1); this.t = new Float32Array(64); this.show(0, 0);
  }
  show(a, b) { for (let i = 0; i < 32; i++) { this.t[i] = Math.floor(a / 2 ** i) % 2; this.t[32 + i] = Math.floor(b / 2 ** i) % 2; } }
  settle(dt) { const F = this.q.data, near = this.v.cam.width < 190; let m = false; for (let i = 0; i < 64; i++) { const k = i * 9 + 7, t = this.t[i]; if (Math.abs(F[k] - t) > .01) { F[k] += (t - F[k]) * Math.min(1, dt * 18); m = true; } else F[k] = t; F[i * 9 + 8] = near ? 1.12 : 3.8; } this.q.through = this.g.through = !near; this.q.hidden = !!this.v.cut && !this.v.L.only; this.g.hidden = !!this.v.cut; const g = this.v.cam.width > 420 ? .26 : .34; if (this.g.data[7] !== Math.fround(g)) { for (let i = 7; i < this.g.data.length; i += 9) this.g.data[i] = g; this.v.touchQuads('gates'); m = true; } this.v.touchQuads('glow'); this.v.glowAmt = this.q.hidden ? 0 : 1.5; return m; }
}

// ---------------------------------------------------------------- the register file: 13 words of 16 bits
export class RegisterFile {
  constructor(view, d) {
    this.v = view; this.d = d; this.mem = Array.from({ length: 13 }, (_, w) => [0xB00B, 0x1234, 0xCAFE, 0x0F0F, 0xBEEF, 0x8001, 0x5A5A, 0x7777, 0xD00D, 0x00FF, 0xACED, 0x3C3C, 0xF00D][w]);
    const it = []; for (let w = 0; w < 13; w++) for (let b = 0; b < 16; b++) { const r = d.bits[w][b]; it.push({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2, w: r[2] * .82, h: r[3] * .8, z: .1, color: MINT, a: 0 }); }
    this.q = view.setQuads('glow', it, 0); this.q.pad = .55; this.q.minPx = 1; this.sel = view.setQuads('select', [], 1); this.focus = [];
  }
  row(w) { const a = this.d.bits[w][15], b = this.d.bits[w][0]; return { x: (a[0] + b[0] + b[2]) / 2, y: a[1] + a[3] / 2, w: b[0] + b[2] - a[0] + 1.2, h: a[3] + .15 }; }
  mark(list, span) { this.v.setQuads('select', list.map(([w, c]) => ({ ...this.row(w), ...(span && { x: (span[0] + span[1]) / 2, w: span[1] - span[0] }), z: span ? .03 : 2.05, color: c, a: .95 })), 1).through = !span; }
  settle(dt) {
    const F = this.q.data, z = this.v.cam.width, on = this.quiet ? 0 : this.v.cut ? .24 : z > 60 ? .62 : z > 25 ? .30 : z > 5 ? .10 : 0, C = this.v.cut; let m = false; this.q.hidden = !!this.apart || on === 0; this.v.quads.select.hidden = !!this.apart;
    for (let w = 0; w < 13; w++) for (let b = 0; b < 16; b++) { const k = (w * 16 + b) * 9 + 7, r = this.d.bits[w][b], t = C && (r[0] < C[0] - .1 || r[0] + r[2] > C[2] + .1 || r[1] < C[1] - .1 || r[1] + r[3] > C[3] + .1) ? 0 : (this.mem[w] >> b & 1) * on; if (Math.abs(F[k] - t) > .01) { F[k] += (t - F[k]) * Math.min(1, dt * 14); m = true; } else F[k] = t; }
    this.q.through = z > 40; this.v.touchQuads('glow'); this.v.glowAmt = this.apart ? 0 : 1.5 * on; return m;
  }
}

// ---------------------------------------------------------------- the ring oscillator: an edge runs round the loop
export class Ring {
  constructor(view, d) { this.v = view; this.d = d; this.code = 0; this.t = 0; this.all = d.ring.flat(); this.base = [0, 1, 3, 5, 7, 9, 10, 11, 12, 13, 14]; this.build(); }
  build() {
    // stage 2, 4, 6 and 8 are the extra inverters that switches 0 to 3 add to the loop
    const path = []; this.d.ring.forEach((st, k) => { const sw = { 2: 0, 4: 1, 6: 2, 8: 3 }[k]; if (sw === undefined || this.code >> sw & 1) path.push(...st); });
    this.path = path; const on = new Set(path); this.count = path.length;
    this.q = this.v.setQuads('glow', this.all.map(r => ({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2, w: r[2], h: r[3], z: .3, color: MINT, a: on.has(r) ? .16 : 0 })), 0); this.q.pad = .9; this.q.minPx = 1.2; this.index = new Map(this.all.map((r, i) => [r, i]));
    const P = path.map(r => [r[0] + r[2] / 2, r[1] + r[3] / 2]), F = new Float32Array(P.length * 10); P.forEach((p, i) => { const n = P[(i + 1) % P.length]; F.set([p[0], p[1], 2.5, n[0], n[1], 2.5, ...DAY, .75], i * 10); }); this.v.setLines('ring', F, 1.6); this.v.lines.ring.hidden = false;
  }
  set(code) { this.code = code; this.build(); }
  settle(dt) { const n = this.path.length; this.t = (this.t + dt * 9) % n; const F = this.q.data; for (const r of this.path) { const i = this.path.indexOf(r), d = ((this.t - i) % n + n) % n; F[this.index.get(r) * 9 + 7] = .14 + .95 * Math.exp(-d * .55); } this.q.through = this.v.cam.width > 14; this.q.hidden = !!this.v.cut; this.v.touchQuads('glow'); this.v.glowAmt = this.v.cut ? 0 : 1.1; return !this.v.cut; }
}
