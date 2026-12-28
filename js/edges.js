// edges.js: the highlight in the opening. Everything around the chosen circuits goes dark. Circuits that touch share one thin outline, and one fine light glides along it.
import { calm } from './viewer.js?v=53';

const rgb = (c, a) => `rgba(${c},${a})`, WARM = [255, 150, 74], HOT = [255, 246, 236];

// the outer edge of a set of rectangles [x, y, w, h] that touch, as closed loops of corners, and the edges between them
export function outline(rects) {
  const near = v => { const o = []; for (const x of v.sort((a, b) => a - b)) if (!o.length || x - o.at(-1) > .06) o.push(x); return o; }, X = near(rects.flatMap(r => [r[0], r[0] + r[2]])), Y = near(rects.flatMap(r => [r[1], r[1] + r[3]])), at = (V, v) => V.findIndex(x => Math.abs(x - v) <= .06);
  const id = Array.from({ length: Y.length + 1 }, () => Array(X.length + 1).fill(-1)), who = (i, j) => id[j + 1][i + 1]; // which rectangle fills each square of the grid
  rects.forEach((r, n) => { for (let j = at(Y, r[1]); j < at(Y, r[1] + r[3]); j++) for (let i = at(X, r[0]); i < at(X, r[0] + r[2]); i++) id[j + 1][i + 1] = n; });
  const next = new Map(), inner = [], add = (a, b) => { const k = a.join(); (next.get(k) || next.set(k, []).get(k)).push(b); };
  for (let j = 0; j <= Y.length - 1; j++) for (let i = 0; i <= X.length - 1; i++) {
    if (i < X.length - 1) { const up = who(i, j), down = who(i, j - 1); if (up >= 0 && down < 0) add([i, j], [i + 1, j]); else if (up < 0 && down >= 0) add([i + 1, j], [i, j]); else if (up !== down) inner.push([[X[i], Y[j]], [X[i + 1], Y[j]]]); }
    if (j < Y.length - 1) { const right = who(i, j), left = who(i - 1, j); if (right >= 0 && left < 0) add([i, j + 1], [i, j]); else if (right < 0 && left >= 0) add([i, j], [i, j + 1]); else if (right !== left) inner.push([[X[i], Y[j]], [X[i], Y[j + 1]]]); }
  }
  const loops = []; for (const [k, list] of next) while (list.length) {
    const start = k.split(',').map(Number), loop = [start]; let from = start, p = list.pop();
    while (p.join() !== k) { loop.push(p); const go = next.get(p.join()), d = [p[0] - from[0], p[1] - from[1]]; let n = 0; if (go.length > 1) n = go.findIndex(q => d[0] * (q[1] - p[1]) - d[1] * (q[0] - p[0]) < 0); from = p; p = go.splice(Math.max(0, n), 1)[0]; }
    loops.push(loop.filter((q, i) => { const a = loop.at(i - 1), b = loop[(i + 1) % loop.length]; return (q[0] - a[0]) * (b[1] - q[1]) !== (q[1] - a[1]) * (b[0] - q[0]); }).map(([i, j]) => [X[i], Y[j]])); // corners only
  }
  const area = l => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), big = Math.sign(loops.reduce((s, l) => Math.abs(area(l)) > Math.abs(s) ? area(l) : s, 0));
  return { loops: loops.filter(l => Math.sign(area(l)) === big), inner }; // a small gap inside a group is not outlined
}

export class Edges {
  constructor(stick, after) { this.cv = document.createElement('canvas'); this.cv.className = 'edges'; this.cv.setAttribute('aria-hidden', 'true'); after.after(this.cv); this.stick = stick; this.g = this.cv.getContext('2d'); this.t = 0; }
  // sets: [{ loops, inner, mark: outlines in px, tint: colour of mark, on: 0 to 1, dim }]
  draw(dt, sets) {
    sets = sets.filter(s => s.on > .004); const g = this.g;
    if (!sets.length) { if (this.live) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height); this.live = false; } return; }
    this.live = true; this.t += dt; const W = this.stick.clientWidth, H = this.stick.clientHeight, d = Math.min(2, devicePixelRatio || 1), quiet = calm(), small = W <= 760;
    if (this.cv.width !== Math.round(W * d) || this.cv.height !== Math.round(H * d)) { this.cv.width = Math.round(W * d); this.cv.height = Math.round(H * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.lineJoin = 'round'; g.lineCap = 'butt';
    const trace = p => { p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); };
    for (const s of sets) { g.fillStyle = `rgba(0,0,0,${s.dim * s.on})`; g.beginPath(); g.rect(0, 0, W, H); s.loops.forEach(trace); g.fill('evenodd'); }
    for (const s of sets) {
      if (s.inner.length) { g.strokeStyle = rgb(HOT, .62 * s.on); g.lineWidth = small ? .8 : 1.1; g.beginPath(); for (const [a, b] of s.inner) { g.moveTo(...a); g.lineTo(...b); } g.stroke(); }
      if (s.mark.length) { g.strokeStyle = rgb(s.tint, .95 * s.on); g.lineWidth = small ? 1.4 : 1.8; g.beginPath(); s.mark.forEach(trace); g.stroke(); }
      s.loops.forEach((p, n) => this.loop(p, n, s.on, quiet, small));
    }
  }
  loop(p, n, on, quiet, small) {
    const g = this.g, m = p.length, len = [0]; for (let i = 0; i < m; i++) len.push(len[i] + Math.hypot(p[(i + 1) % m][0] - p[i][0], p[(i + 1) % m][1] - p[i][1])); const all = len[m]; if (all < 4) return;
    const at = s => { s = (s % all + all) % all; let i = 0; while (i < m - 1 && len[i + 1] < s) i++; const t = (s - len[i]) / (len[i + 1] - len[i] || 1), a = p[i], b = p[(i + 1) % m]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
    const run = (a, b) => { g.beginPath(); g.moveTo(...at(a)); for (let k = Math.floor(a / all); k <= Math.floor(b / all); k++) for (let i = 0; i < m; i++) { const s = k * all + len[i]; if (s > a && s < b) g.lineTo(...p[i]); } g.lineTo(...at(b)); g.stroke(); };
    const head = n * 137 + this.t * (small ? 90 : 190), full = on > .995 || quiet;
    g.strokeStyle = rgb(HOT, .94); g.lineWidth = small ? 1.3 : 1.9; if (full) { g.globalAlpha = on; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); g.stroke(); g.globalAlpha = 1; } else run(head - all * on, head); // drawn by its light as you arrive
    if (quiet) return;
    // the light: a tail that builds up evenly toward its tip, from orange to white. Every layer ends at the tip, so there are no joints to see
    const tail = Math.min(all * .3, small ? 70 : 190) * on, N = 18; g.lineWidth = small ? 2 : 2.8;
    for (let i = 0; i < N; i++) { g.strokeStyle = rgb(WARM, .16); run(head - tail * (1 - i / N) ** 1.5, head); }
    for (let i = 0; i < 8; i++) { g.strokeStyle = rgb(HOT, .22); run(head - tail * .2 * (1 - i / 8), head); }
    const q = at(head), r = small ? 6 : 9, s = g.createRadialGradient(...q, 0, ...q, r); s.addColorStop(0, rgb(HOT, .55 * on)); s.addColorStop(.35, rgb(WARM, .28 * on)); s.addColorStop(1, rgb(WARM, 0)); g.fillStyle = s; g.fillRect(q[0] - r, q[1] - r, r * 2, r * 2);
  }
}
