// fpga.js: the finished rhythm game inside the FPGA. Every cell sits where Quartus put it.
// A lit cell is a flip-flop that holds a 1 right now, in the same game that runs at the top of the page.
import { Boxes } from './models.js?v=39';
import { MOVE, SPAWN, LEVELS } from './rhythm-core.js?v=39';

export const LW = 10, LH = 12;                   // one logic block in drawing units: ten rows, each with two logic cells and four flip-flops
const SHORT = '#2a8fb5', MIDDLE = '#d6a02c', LONG = '#dc6a30', LUT = '#a9b8be', FF = '#27b088';
const PALETTE = { tile: ['#222b28', -1], slot: ['#3f4c48', 0], lut: [LUT, 1], ff: [FF, 1], s1: [SHORT, 1], s2: [SHORT, 1], m1: [MIDDLE, 1], m2: [MIDDLE, 1], l1: [LONG, 1], l2: [LONG, 1], ...Object.fromEntries([1, 2, 3, 4, 5, 6].map(i => ['via' + i, ['#c4cccd', 1]])) };
export const LAYERS = [['Long wires', ['l2', 'via6', 'l1', 'via5'], LONG], ['Middle wires', ['m2', 'via4', 'm1', 'via3'], MIDDLE], ['Short wires', ['s2', 'via2', 's1', 'via1'], SHORT], ['Flip-flops', ['ff'], FF], ['Logic cells', ['lut'], LUT], ['Unused places', ['slot'], '#3f4c48']];
export const VIEW = { palette: PALETTE, slices: ['lut', 's1', 's2', 'm1', 'm2', 'l1', 'l2'], outlined: ['ff'], bg: '#f2f2f1', slab: 9, silicon: '#2f3735', covSize: 2048, ink: { die: '#1f1f1f', tile: '#292b2a', slot: '#3a3d3b', lut: '#8d9a9f' },
  liftGroup: { tile: 0, slot: 0, lut: 0, ff: 0, via1: 1, s1: 1, via2: 1, s2: 1, via3: 2.4, m1: 2.4, via4: 2.4, m2: 2.4, via5: 4, l1: 4, via6: 4, l2: 4 } };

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
  const taken = new Set(), at = (x, y, dy) => `${x},${y},${dy}`;
  D.lut.forEach((v, part) => { for (let i = 0; i < v.length; i += 3) { const [x, y, dy] = [v[i], v[i + 1], v[i + 2]], b = [x * LW + 1, y * LH + dy / S, x * LW + 4.9, y * LH + dy / S + .36]; taken.add('l' + at(x, y, dy)); list.push(['lut', ...b]); cells.push({ box: b, part }); } });
  const bits = D.bits.split(' '), flops = D.ff.map(([x, y, dx, dy], n) => { const b = [x * LW + dx / S, y * LH + dy / S, x * LW + dx / S + 1.4, y * LH + dy / S + .36], [, kind, k, i] = bits[n].match(/^(\D+)(\d)\.(\d+)$/); taken.add('f' + at(x, y, dy) + ',' + dx); list.push(['ff', ...b]); const c = { box: b, part: PART[kind], kind, k: +k, i: +i, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 }; cells.push(c); return c; });
  for (const p of used) { const [x, y] = p.split(',').map(Number); for (let r = 0; r < 20; r++) { const dy = Math.round((1 + Math.floor(r / 2) + .06 + r % 2 * .44) * S); if (!taken.has('l' + at(x, y, dy))) list.push(['slot', x * LW + 1, y * LH + dy / S, x * LW + 4.9, y * LH + dy / S + .36]); for (const dx of [106, 139]) if (!taken.has('f' + at(x, y, dy) + ',' + dx)) list.push(['slot', x * LW + dx / S, y * LH + dy / S, x * LW + dx / S + 1.4, y * LH + dy / S + .36]); } }
  const names = [['s1', 'via1'], ['s2', 'via2'], ['m1', 'via3'], ['m2', 'via4'], ['l1', 'via5'], ['l2', 'via6']];
  D.wires.forEach((v, n) => { let x = 0; for (let i = 0; i < v.length; i += 4) { x += v[i]; list.push([names[n][0], x / S, v[i + 1] / S, v[i + 2] / S, v[i + 3] / S]); } });
  D.posts.forEach((v, n) => { const w = D.layer[n >> 1][1] * .42; let x = 0; for (let i = 0; i < v.length; i += 2) { x += v[i]; list.push([names[n][1], x / S - w, v[i + 1] / S - w, x / S + w, v[i + 1] / S + w]); } });
  const z = [0, 1, 2].flatMap(k => { const [a, w, up] = D.layer[k], [p, q] = [names[k * 2], names[k * 2 + 1]]; return [[p[1], .86, a], [p[0], a, a + w], [q[1], .86, a + up], [q[0], a + up, a + up + w]]; });
  const model = new Boxes([W, H], [['tile', 0, .05], ['slot', .05, .2], ['lut', .05, .95], ['ff', .05, .85], ...z], list, []);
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
    const seg = this.lanes.flatMap((l, k) => l.slice(1).flatMap((c, i) => [l[i].x, l[i].y, .9, c.x, c.y, .9, ...LANE[k], 0])); this.ln = new Float32Array(seg); view.setLines('lanes', this.ln, 1.6); this.path = 0;
    this.q = view.setQuads('glow', this.f.map(c => ({ x: c.x, y: c.y, w: 1.44, h: .38, z: .88, color: [.45, 1, .80], a: 0 })), 0); this.q.pad = 1.5; this.q.minPx = 1.5;
  }
  // some flip-flops are only on for one clock cycle, 20 ns. Keep those lit for a moment
  see(g) { if (g.press || g.missed) this.f.forEach((c, n) => { if ((c.kind === 'q' ? g.press : c.kind === 'x' ? g.missed : 0) >> c.i & 1) this.kept[n] = .16; }); }
  draw(g, dt, speed) {                           // speed: clock cycles that pass between two pictures
    blur = speed ? Math.max(0, Math.floor(Math.log2(speed)) + 2) : 0; const F = this.q.data, far = this.v.cam.width > 150, on = 1 - Math.exp(-dt / .025), off = 1 - Math.exp(-dt / .07);
    this.f.forEach((c, n) => { const t = this.kept[n] > 0 ? 1 : BIT[c.kind](g, c.k, c.i), want = !this.part || this.part.includes(c.part) ? 1 : .16; this.glow[n] += (t - this.glow[n]) * (t > this.glow[n] ? on : off); this.fade[n] += (want - this.fade[n]) * Math.min(1, dt * 5); F[n * 9 + 7] = this.glow[n] * this.fade[n]; if (this.kept[n] > 0) this.kept[n] -= dt; });
    const show = this.part?.includes(1) ? .62 : 0; if (this.path !== show) { this.path += (show - this.path) * Math.min(1, dt * 4); if (Math.abs(show - this.path) < .01) this.path = show; for (let i = 9; i < this.ln.length; i += 10) this.ln[i] = this.path; this.v.touchLines('lanes'); } this.v.lines.lanes.hidden = !this.path;
    this.q.through = far; this.v.touchQuads('glow'); this.v.glowAmt = .8;
  }
}
