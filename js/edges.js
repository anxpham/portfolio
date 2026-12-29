// edges.js: the highlight in the opening. Everything around the chosen circuits goes dark. Light rises from the edge of the circuits, like a low curtain, and fades out above them. There is no drawn outline. The rays in that light move by themselves, see rays.js.
import { Rays } from './rays.js?v=135';
const rgb = (c, a) => `rgba(${c},${a})`, SPILL = [[74, 232, 150], [52, 206, 236], [128, 118, 255]]; // green, blue, violet
// how the rising light thins out with height: on the far side, on the near side, where it must not hide the circuits, and the bright foot that sets the circuits apart
const FAR = [[0, 1], [.13, .84], [.30, .46], [.58, .17], [1, 0]], NEAR = [[0, 1], [.12, .70], [.26, .30], [.52, .10], [1, 0]], FOOT = [[0, 1], [.08, .8], [.20, 0]];

const area = l => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);

// the outer edge of a set of rectangles [x, y, w, h] that touch, as closed loops of corners
export function outline(rects) {
  const near = v => { const o = []; for (const x of v.sort((a, b) => a - b)) if (!o.length || x - o.at(-1) > .06) o.push(x); return o; }, X = near(rects.flatMap(r => [r[0], r[0] + r[2]])), Y = near(rects.flatMap(r => [r[1], r[1] + r[3]])), at = (V, v) => V.findIndex(x => Math.abs(x - v) <= .06);
  const id = Array.from({ length: Y.length + 1 }, () => Array(X.length + 1).fill(-1)), who = (i, j) => id[j + 1][i + 1]; // which rectangle fills each square of the grid
  rects.forEach((r, n) => { for (let j = at(Y, r[1]); j < at(Y, r[1] + r[3]); j++) for (let i = at(X, r[0]); i < at(X, r[0] + r[2]); i++) id[j + 1][i + 1] = n; });
  const next = new Map(), add = (a, b) => { const k = a.join(); (next.get(k) || next.set(k, []).get(k)).push(b); };
  for (let j = 0; j <= Y.length - 1; j++) for (let i = 0; i <= X.length - 1; i++) {
    if (i < X.length - 1) { const up = who(i, j), down = who(i, j - 1); if (up >= 0 && down < 0) add([i, j], [i + 1, j]); else if (up < 0 && down >= 0) add([i + 1, j], [i, j]); }
    if (j < Y.length - 1) { const right = who(i, j), left = who(i - 1, j); if (right >= 0 && left < 0) add([i, j + 1], [i, j]); else if (right < 0 && left >= 0) add([i, j], [i, j + 1]); }
  }
  const loops = []; for (const [k, list] of next) while (list.length) {
    const start = k.split(',').map(Number), loop = [start]; let from = start, p = list.pop();
    while (p.join() !== k) { loop.push(p); const go = next.get(p.join()), d = [p[0] - from[0], p[1] - from[1]]; let n = 0; if (go.length > 1) n = go.findIndex(q => d[0] * (q[1] - p[1]) - d[1] * (q[0] - p[0]) < 0); from = p; p = go.splice(Math.max(0, n), 1)[0]; }
    loops.push(loop.filter((q, i) => { const a = loop.at(i - 1), b = loop[(i + 1) % loop.length]; return (q[0] - a[0]) * (b[1] - q[1]) !== (q[1] - a[1]) * (b[0] - q[0]); }).map(([i, j]) => [X[i], Y[j]])); // corners only
  }
  const big = Math.sign(loops.reduce((s, l) => Math.abs(area(l)) > Math.abs(s) ? area(l) : s, 0));
  return loops.filter(l => Math.sign(area(l)) === big); // a small gap inside a group is not outlined
}

export class Edges {
  constructor(stick, after) { this.cv = document.createElement('canvas'); this.cv.className = 'edges'; this.cv.setAttribute('aria-hidden', 'true'); after.after(this.cv); this.stick = stick; this.g = this.cv.getContext('2d'); try { this.rays = new Rays(this.cv, SPILL); } catch (e) { console.warn('No rays:', e.message); } }
  // the walls of light for the rays. Lengths are counted in heights of the wall, so the rays are as fine at every zoom
  shine(sets, W, H, time, moved, lean) {
    if (!this.rays || (!moved && time - this.shone < .028 && time >= this.shone)) return; this.shone = time; const s = sets.reduce((a, b) => !a || b.on > a.on ? b : a, null), walls = []; if (!s) return this.rays.draw([], null, W, H, 0, 0);
    s.loops.forEach((loop, k) => { const turn = Math.sign(area(loop)), raw = s.raw[k]; let far = k * 7.3; loop.forEach((p, i) => { const m = (i + 1) % loop.length, q = loop[m], P = s.high[k][i], Q = s.high[k][m], to = far + Math.hypot(raw[m][0] - raw[i][0], raw[m][1] - raw[i][1]) / s.tall; walls.push({ p, q, Q, P, from: far, to, near: turn * ((P[0] - p[0]) * (q[1] - p[1]) - (P[1] - p[1]) * (q[0] - p[0])) < 0 ? 1 : 0 }); far = to; }); });
    const x = s.loops.flat().map(q => q[0]), y = s.loops.flat().map(q => q[1]); this.rays.draw(walls, [Math.min(...x), Math.max(...y), Math.max(...x), Math.min(...y)], W, H, time, s.on, Math.hypot(s.high[0][0][0] - s.loops[0][0][0], s.high[0][0][1] - s.loops[0][0][1]), lean);
  }
  // sets: [{ loops: outlines in px, tops: the same corners where the light ends, high: where the rays end, raw: the corners in um, tall: the height in um, on: 0 to 1, dim }]
  draw(sets, time, lean) {
    sets = sets.filter(s => s.on > .004); const g = this.g;
    if (!sets.length) { if (this.live) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height); this.live = false; this.shine([], 1, 1, time, true); } return; }
    const W = this.stick.clientWidth, H = this.stick.clientHeight, d = Math.min(2, devicePixelRatio || 1), small = W <= 760, key = [W, H, d, ...sets.map(s => s.on.toFixed(3) + s.loops[0].map(q => q.map(v => v.toFixed(1))))].join();
    const moved = !this.live || key !== this.key, now = performance.now(); this.shine(sets, W, H, time, moved, lean); if (moved) this.last = now; else if (!this.rough || now - this.last < 90) return; // nothing but the rays moved since the last picture
    this.rough = moved && this.live; this.live = true; this.key = key; const S = this.rough ? 4 : 2; // the soft parts are blurred anyway, so while the picture moves they are painted at half the size
    if (this.cv.width !== Math.round(W * d) || this.cv.height !== Math.round(H * d)) { this.cv.width = Math.round(W * d); this.cv.height = Math.round(H * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); g.lineJoin = 'round'; g.lineCap = 'butt';
    const trace = p => { p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); }, around = s => { g.beginPath(); g.rect(0, 0, W, H); s.loops.forEach(trace); };
    for (const s of sets) {
      g.fillStyle = `rgba(0,0,0,${s.dim * s.on})`; around(s); g.fill('evenodd');
      // the light that spills out: a blurred copy of the shapes, coloured from one end to the other, kept outside the outline
      const x = s.loops.flat().map(q => q[0]), y = s.loops.flat().map(q => q[1]), l = Math.min(...x), r = Math.max(...x), size = Math.min(1, (r - l) / 900) * (small ? .7 : 1);
      const o = this.soft ??= document.createElement('canvas').getContext('2d'), w = Math.round(W / S), h = Math.round(H / S), z = 2 / S; if (o.canvas.width !== w || o.canvas.height !== h) { o.canvas.width = w; o.canvas.height = h; }
      o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, w, h); o.shadowColor = '#ffffff'; o.shadowOffsetX = w * 2; o.fillStyle = o.strokeStyle = '#ffffff'; o.lineJoin = 'round'; o.lineWidth = 3 * z; // only the blurred shadow lands on the canvas
      for (const blur of [34 * size, 13 * size + 2]) { o.shadowBlur = blur * z; o.beginPath(); for (const p of s.loops) { p.forEach((q, i) => i ? o.lineTo(q[0] / S - w * 2, q[1] / S) : o.moveTo(q[0] / S - w * 2, q[1] / S)); o.closePath(); } o.fill(); o.stroke(); }
      const c = o.createLinearGradient(l / S, Math.max(...y) / S, r / S, Math.min(...y) / S); SPILL.forEach((q, i) => c.addColorStop(i / 2, rgb(q, 1))); o.shadowColor = 'transparent'; o.globalCompositeOperation = 'source-in'; o.fillStyle = c; o.fillRect(0, 0, w, h);
      g.save(); around(s); g.clip('evenodd'); g.globalAlpha = s.on * .78; g.drawImage(o.canvas, 0, 0, W, H); g.restore();
      // the rising light: every edge carries a wall that is bright at the bottom and gone at the top. Walls on the near side thin out sooner, so the circuits stay clear behind them
      const u = this.wall ??= document.createElement('canvas').getContext('2d'); if (u.canvas.width !== w || u.canvas.height !== h) { u.canvas.width = w; u.canvas.height = h; }
      const walls = (far, close) => {
        u.clearRect(0, 0, w, h); u.globalCompositeOperation = 'lighter';
        s.loops.forEach((loop, k) => { const turn = Math.sign(area(loop)); loop.forEach((p, i) => {
          const m = (i + 1) % loop.length, q = loop[m], P = s.tops[k][i], Q = s.tops[k][m], len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < .5) return;
          const n = [(q[1] - p[1]) / len, (p[0] - q[0]) / len], rise = (P[0] - p[0]) * n[0] + (P[1] - p[1]) * n[1]; if (Math.abs(rise) < .4) return;
          const f = u.createLinearGradient(p[0] / S, p[1] / S, (p[0] + n[0] * rise) / S, (p[1] + n[1] * rise) / S); (turn * rise < 0 ? close : far).forEach(([at, v]) => f.addColorStop(at, `rgba(255,255,255,${v})`));
          u.fillStyle = f; u.beginPath(); [p, q, Q, P].forEach((c, i) => i ? u.lineTo(c[0] / S, c[1] / S) : u.moveTo(c[0] / S, c[1] / S)); u.fill();
        }); });
      };
      walls(FAR, NEAR);
      // softened, so the light has no hard sides or corners
      o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, w, h); o.globalAlpha = .62; o.drawImage(u.canvas, 0, 0); o.globalAlpha = 1; o.shadowColor = '#ffffff'; o.shadowBlur = (5 + 9 * size) * z; o.drawImage(u.canvas, -w * 2, 0); o.shadowColor = 'transparent';
      o.globalCompositeOperation = 'source-in'; o.fillStyle = c; o.fillRect(0, 0, w, h); g.globalAlpha = .32 * s.on; g.drawImage(o.canvas, 0, 0, W, H); g.globalAlpha = 1;
      walls(FOOT, FOOT); o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, w, h); o.shadowColor = '#ffffff'; o.shadowBlur = (3 + 3 * size) * z; o.drawImage(u.canvas, -w * 2, 0); o.shadowColor = 'transparent';
      o.globalCompositeOperation = 'source-in'; o.fillStyle = '#e4fffb'; o.fillRect(0, 0, w, h); g.globalAlpha = .72 * s.on; g.drawImage(o.canvas, 0, 0, W, H); g.globalAlpha = 1;
    }
  }
}
