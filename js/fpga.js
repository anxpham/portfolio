// fpga.js: the finished rhythm game inside the FPGA. Every cell sits where Quartus put it.
// A lit cell is a flip-flop that holds a 1 right now, in the same game that runs at the top of the page.
import { Boxes } from './models.js?v=132';
import { MOVE, SPAWN, LEVELS } from './rhythm-core.js?v=132';

export const LW = 10, LH = 12;                   // one logic block in drawing units: ten rows, each with two logic cells and four flip-flops
// five parts anyone can name, and the rest in gray. parts: which of the build's own parts belong to it
export const GROUPS = [
  { name: 'Buttons', color: '#4a90dd', parts: [6] }, { name: 'Timers', color: '#dba62e', parts: [0, 10] }, { name: 'Arrows', color: '#2fb07f', parts: [1, 5] },
  { name: 'Hit check', color: '#cf5a8c', parts: [2] }, { name: 'Score', color: '#e2703a', parts: [3, 4] }, { name: 'Other parts', color: '#8f9c9a', parts: [7, 8, 9] }];
const groupOf = part => GROUPS.findIndex(g => g.parts.includes(part)), CABLE = '#eef2f0', shade = (c, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const each = f => GROUPS.map((g, i) => f(g, i)), PALETTE = { tile: ['#222b28', -1], ...Object.fromEntries(each((g, i) => ['p' + i, [shade(g.color, .74), -1]])), ...Object.fromEntries(each((g, i) => ['c' + i, [g.color, .2]])), cable: [CABLE, .3], post: [CABLE, .3] };
export const LAYERS = [...each((g, i) => [g.name, ['c' + i, 'p' + i], g.color]), ['What feeds what', ['cable', 'post'], '#c9d2ce']];
export const VIEW = { palette: PALETTE, slices: [...each((_, i) => 'c' + i), 'cable'], outlined: [], bg: '#f2f2f1', slab: 9, silicon: '#2f3735', covSize: 2048, ink: { die: '#1f1f1f', tile: '#292b2a' },
  liftGroup: { tile: 0, ...Object.fromEntries(each((_, i) => ['p' + i, 0])), ...Object.fromEntries(each((_, i) => ['c' + i, 1.2])), post: 2.6, cable: 2.6 } };
// One cable for each pair of parts that is really connected in the finished build (the netlist has 17 wires from the buttons
// to the hit check, 29 from the timers to the arrows, 52 on to the hit check, 20 to the score and 76 to its digits). The routes are drawn by hand.
export const CABLES = [
  { on: 'press', pts: [[15, 18], [15, 6], [295, 6], [295, 16]] }, { on: 'press', pts: [[75, 42], [75, 6]] }, { on: 'press', pts: [[125, 42], [75, 42]] },
  { on: 'move', pts: [[205, 30], [265, 30], [265, 20]] }, { on: 'press', pts: [[275, 20], [295, 20]] }, { on: 'score', pts: [[295, 20], [295, 42], [304, 42]] }, { on: 'score', pts: [[306, 42], [306, 84], [362, 84]] }];

// what a flip-flop holds. kind: a letter for the part, k: which copy, i: which bit
const BIT = {
  m: (g, k, i) => count(g, MOVE[k], i), s: (g, k, i) => count(g, SPAWN[k], i), mt: (g, k) => blink(g, MOVE[k]), st: (g, k) => blink(g, SPAWN[k]), d: (g, k, i) => count(g, 0, i), r: (g, k, i) => i + 14 < blur ? .42 : Math.floor((g.n + 8192) / 2 ** (14 + i)) & 1,
  a: (g, k, i) => g.rows[k] >> i & 1, x: (g, k, i) => g.missed >> i & 1, l: (g, k, i) => g.lfsr >> i & 1, p: (g, k, i) => (g.score & 255) >> i & 1, k: (g, k, i) => (k === 1 ? g.ff1 : g.ff2) >> i & 1, v: (g, k, i) => g.prev >> i & 1, q: (g, k, i) => g.press >> i & 1, f: (g, k, i) => g.state >> i & 1,
};
// the low bits of a counter change far too fast to see, so they look half lit, the way a lamp would
let blur = 0; const blink = (g, period) => g.n < period ? 0 : Math.exp(-(g.n % period) / 2e6); const count = (g, period, i) => i < blur ? .42 : Math.floor((period ? g.n % period : g.n) / 2 ** i) & 1;
const PART = { m: 0, s: 0, mt: 0, st: 0, a: 1, x: 1, p: 3, l: 5, k: 6, v: 6, q: 6, f: 7, d: 8, r: 9 };
const SAY = {
  m: (k, i) => [`Timer for the moves, ${LEVELS[k]}`, `bit ${i}`], s: (k, i) => [`Timer for new arrows, ${LEVELS[k]}`, `bit ${i}`], mt: k => [`Pulse for the moves, ${LEVELS[k]}`, 'one clock cycle long'], st: k => [`Pulse for new arrows, ${LEVELS[k]}`, 'one clock cycle long'],
  a: (k, i) => [`Lane ${4 - k}, row ${i}`, i === 14 ? 'on the red line' : 'a 1 here is an arrow'], x: (k, i) => [`Lane ${4 - i}`, 'an arrow got away'], l: (k, i) => ['Random number', `bit ${i}`], p: (k, i) => ['Score', `bit ${i}, worth ${2 ** i}`], k: (k, i) => [`Button KEY[${i}]`, `flip-flop ${k} of 2`],
  v: (k, i) => [`Button KEY[${i}]`, 'its last value'], q: (k, i) => [`Button KEY[${i}]`, 'the pulse, one clock cycle long'], f: (k, i) => ['State of the game', `bit ${i}`], d: (k, i) => ['Clock divider for the LED board', `bit ${i}`], r: (k, i) => ['Row the LED driver has switched on', `bit ${i}`],
};

export function build(D) {
  const S = D.scale, W = D.cols * LW, H = D.rows * LH, list = [], cells = [], used = new Set(D.labs.map(p => p.join()));
  for (let x = 0; x < D.cols; x++) for (let y = 0; y < D.rows; y++) list.push(['tile', x * LW + .2, y * LH + .2, x * LW + LW - .2, y * LH + LH - .2]);
  const n = {}, near = (x, y, part) => { const g = groupOf(part), k = x + ',' + y; (n[k] ??= GROUPS.map(() => 0))[g]++; return g; };
  D.lut.forEach((v, part) => { for (let i = 0; i < v.length; i += 3) { const [x, y, dy] = [v[i], v[i + 1], v[i + 2]], b = [x * LW + 1, y * LH + dy / S, x * LW + 4.9, y * LH + dy / S + .36]; list.push(['c' + near(x, y, part), ...b]); cells.push({ box: b, part }); } });
  const bits = D.bits.split(' '), flops = D.ff.map(([x, y, dx, dy], i0) => { const b = [x * LW + dx / S, y * LH + dy / S, x * LW + dx / S + 1.4, y * LH + dy / S + .36], [, kind, k, i] = bits[i0].match(/^(\D+)(\d)\.(\d+)$/); list.push(['c' + near(x, y, PART[kind]), ...b]); const c = { box: b, part: PART[kind], kind, k: +k, i: +i, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 }; cells.push(c); return c; });
  for (const p of used) { const [x, y] = p.split(',').map(Number), c = n[p]; if (c) list.push(['p' + c.indexOf(Math.max(...c)), x * LW + .3, y * LH + .3, x * LW + LW - .3, y * LH + LH - .3]); } // a block takes the color of the part that fills most of it
  for (const { pts } of CABLES) { const w = .8; pts.forEach((q, i) => { if (!i) return; const o = pts[i - 1]; list.push(['cable', Math.min(o[0], q[0]) - w, Math.min(o[1], q[1]) - w, Math.max(o[0], q[0]) + w, Math.max(o[1], q[1]) + w]); }); for (const q of [pts[0], pts.at(-1)]) list.push(['post', q[0] - w, q[1] - w, q[0] + w, q[1] + w]); }
  const model = new Boxes([W, H], [['tile', 0, .05], ...each((_, i) => ['p' + i, .05, .6]), ...each((_, i) => ['c' + i, .6, 1.25]), ['post', .6, 3], ['cable', 3, 3.7]], list, []);
  // which cell is under the pointer: look only at the block it is in
  const by = {}; for (const c of cells) (by[Math.floor(c.box[0] / LW) + ',' + Math.floor(c.box[1] / LH)] ??= []).push(c);
  model.cellAt = (x, y) => { const c = (by[Math.floor(x / LW) + ',' + Math.floor(y / LH)] || []).find(({ box: b }) => x > b[0] - .15 && x < b[2] + .15 && y > b[1] - .06 && y < b[3] + .06); if (!c) return null; const [text, name] = c.kind ? SAY[c.kind](c.k, c.i) : [D.parts[c.part], 'logic cell']; return { text, name }; };
  model.flops = flops; model.partCells = cells; model.parts = D.parts; return model;
}
export const middle = (m, part) => { const b = m.partCells.filter(c => part.includes(c.part)).map(c => c.box); return [Math.min(...b.map(q => q[0])), Math.min(...b.map(q => q[1])), Math.max(...b.map(q => q[2])), Math.max(...b.map(q => q[3]))]; };

const LANE = [[1, .82, .36], [.55, .82, 1], [1, .62, .72], [.62, .95, .55]];
// Lights up the flip-flops. part: the part being looked at, or null for all of them.
export class Lights {
  constructor(view, model) {
    this.v = view; this.f = model.flops; this.glow = new Float32Array(this.f.length); this.part = null; this.fade = new Float32Array(this.f.length).fill(1);
    this.kept = this.f.map(() => 0); this.lanes = [0, 1, 2, 3].map(k => this.f.filter(c => c.kind === 'a' && c.k === k).sort((a, b) => a.i - b.i));
    const seg = this.lanes.flatMap((l, k) => l.slice(1).flatMap((c, i) => [l[i].x, l[i].y, 1.35, c.x, c.y, 1.35, ...LANE[k], 0])); this.ln = new Float32Array(seg); view.setLines('lanes', this.ln, 1.6); this.path = 0;
    this.q = view.setQuads('glow', this.f.map(c => ({ x: c.x, y: c.y, w: 1.5, h: .42, z: 1.3, color: [1, .98, .86], a: 0 })), 0); this.q.pad = 1.5; this.q.minPx = 1.5;
    // a light runs along a cable when something really happens: a press, a move of the arrows, a change of the score
    this.runs = CABLES.map(c => ({ ...c, t: 9, len: c.pts.slice(1).reduce((s, q, i) => s + Math.abs(q[0] - c.pts[i][0]) + Math.abs(q[1] - c.pts[i][1]), 0) })); this.p = view.setQuads('pulse', this.runs.map(() => ({ x: 0, y: 0, w: 3.4, h: 2, z: 3.8, color: [1, .72, .30], a: 0 })), 0); this.p.pad = 1.5; this.p.minPx = 3; this.old = null;
  }
  // some flip-flops are only on for one clock cycle, 20 ns. Keep those lit for a moment
  start(on) { for (const r of this.runs) if (r.on === on) r.t = 0; }
  see(g) { if (g.press) this.start('press'); if (g.press || g.missed) this.f.forEach((c, n) => { if ((c.kind === 'q' ? g.press : c.kind === 'x' ? g.missed : 0) >> c.i & 1) this.kept[n] = .16; }); }
  draw(g, dt, speed) {                           // speed: clock cycles that pass between two pictures
    blur = speed ? Math.max(0, Math.floor(Math.log2(speed)) + 2) : 0; const F = this.q.data, far = this.v.cam.width > 150, on = 1 - Math.exp(-dt / .025), off = 1 - Math.exp(-dt / .07);
    this.f.forEach((c, n) => { const t = this.kept[n] > 0 ? 1 : BIT[c.kind](g, c.k, c.i), want = !this.part || this.part.includes(c.part) ? 1 : .16; this.glow[n] += (t - this.glow[n]) * (t > this.glow[n] ? on : off); this.fade[n] += (want - this.fade[n]) * Math.min(1, dt * 5); F[n * 9 + 7] = this.glow[n] * this.fade[n] * (far ? .42 : .9); if (this.kept[n] > 0) this.kept[n] -= dt; });
    const show = this.part?.includes(1) ? .62 : 0; if (this.path !== show) { this.path += (show - this.path) * Math.min(1, dt * 4); if (Math.abs(show - this.path) < .01) this.path = show; for (let i = 9; i < this.ln.length; i += 10) this.ln[i] = this.path; this.v.touchLines('lanes'); } this.v.lines.lanes.hidden = !this.path;
    const now = [g.rows.join(), g.score]; if (this.old) { if (now[0] !== this.old[0]) this.start('move'); if (now[1] !== this.old[1]) this.start('score'); } this.old = now;
    const P = this.p.data; this.moving = false; this.runs.forEach((r, n) => { r.t += dt / .55; const a = Math.min(1, r.t), here = a < 1; let d = r.len * a, i = 1; while (i < r.pts.length - 1) { const l = Math.abs(r.pts[i][0] - r.pts[i - 1][0]) + Math.abs(r.pts[i][1] - r.pts[i - 1][1]); if (d <= l) break; d -= l; i++; } const [o, q] = [r.pts[i - 1], r.pts[i]], l = Math.abs(q[0] - o[0]) + Math.abs(q[1] - o[1]) || 1, u = (q[0] - o[0]) / l, v = (q[1] - o[1]) / l; P[n * 9] = o[0] + u * d; P[n * 9 + 1] = o[1] + v * d; P[n * 9 + 7] = here ? 1 : 0; if (here) this.moving = true; }); this.p.through = true; this.p.hidden = this.v.alpha.at(-1) < .5; this.v.touchQuads('pulse');
    this.q.through = far; this.v.touchQuads('glow'); this.v.glowAmt = .10;
  }
}
