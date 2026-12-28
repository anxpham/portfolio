// edges.js: the highlight in the opening. Everything around the chosen circuits goes dark. Circuits that touch share one thin outline, and light spills from under its edge.
const rgb = (c, a) => `rgba(${c},${a})`, HOT = [255, 250, 244], SPILL = [[74, 232, 150], [52, 206, 236], [128, 118, 255]]; // green, blue, violet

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
  constructor(stick, after) { this.cv = document.createElement('canvas'); this.cv.className = 'edges'; this.cv.setAttribute('aria-hidden', 'true'); after.after(this.cv); this.stick = stick; this.g = this.cv.getContext('2d'); }
  // sets: [{ loops, inner, mark: outlines in px, tint: colour of mark, on: 0 to 1, dim }]. shine: 0 to 1, how much light is on the metal right now
  draw(sets, shine) {
    sets = sets.filter(s => s.on > .004); const g = this.g;
    if (!sets.length) { if (this.live) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height); this.live = false; } return; }
    const W = this.stick.clientWidth, H = this.stick.clientHeight, d = Math.min(2, devicePixelRatio || 1), small = W <= 760, key = [W, H, d, shine.toFixed(3), ...sets.map(s => s.on.toFixed(3) + s.loops[0].map(q => q.map(v => v.toFixed(1))))].join();
    if (this.live && key === this.key) return; this.live = true; this.key = key; // nothing moved since the last picture
    if (this.cv.width !== Math.round(W * d) || this.cv.height !== Math.round(H * d)) { this.cv.width = Math.round(W * d); this.cv.height = Math.round(H * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); g.lineJoin = 'round'; g.lineCap = 'butt';
    const trace = p => { p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); }, around = s => { g.beginPath(); g.rect(0, 0, W, H); s.loops.forEach(trace); };
    for (const s of sets) {
      g.fillStyle = `rgba(0,0,0,${s.dim * s.on})`; around(s); g.fill('evenodd');
      // the light that spills out: a blurred copy of the shapes, coloured from one end to the other, kept outside the outline
      const x = s.loops.flat().map(q => q[0]), y = s.loops.flat().map(q => q[1]), l = Math.min(...x), r = Math.max(...x), size = Math.min(1, (r - l) / 900) * (small ? .7 : 1);
      const o = this.soft ??= document.createElement('canvas').getContext('2d'), w = Math.round(W / 2), h = Math.round(H / 2); if (o.canvas.width !== w || o.canvas.height !== h) { o.canvas.width = w; o.canvas.height = h; }
      o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, w, h); o.shadowColor = '#ffffff'; o.shadowOffsetX = w * 2; o.fillStyle = o.strokeStyle = '#ffffff'; o.lineJoin = 'round'; o.lineWidth = 3; // only the blurred shadow lands on the canvas
      for (const blur of [34 * size, 13 * size + 2]) { o.shadowBlur = blur; o.beginPath(); for (const p of s.loops) { p.forEach((q, i) => i ? o.lineTo(q[0] / 2 - w * 2, q[1] / 2) : o.moveTo(q[0] / 2 - w * 2, q[1] / 2)); o.closePath(); } o.fill(); o.stroke(); }
      const c = o.createLinearGradient(l / 2, Math.max(...y) / 2, r / 2, Math.min(...y) / 2); SPILL.forEach((q, i) => c.addColorStop(i / 2, rgb(q, 1))); o.shadowColor = 'transparent'; o.globalCompositeOperation = 'source-in'; o.fillStyle = c; o.fillRect(0, 0, w, h);
      g.save(); around(s); g.clip('evenodd'); g.globalAlpha = s.on * (.62 + .38 * shine); g.drawImage(o.canvas, 0, 0, W, H); g.restore();
      if (s.inner.length) { g.strokeStyle = rgb(HOT, .5 * s.on); g.lineWidth = small ? .8 : 1; g.beginPath(); for (const [p, q] of s.inner) { g.moveTo(...p); g.lineTo(...q); } g.stroke(); }
      if (s.mark.length) { g.strokeStyle = rgb(s.tint, .95 * s.on); g.lineWidth = small ? 1.3 : 1.7; g.beginPath(); s.mark.forEach(trace); g.stroke(); }
      g.strokeStyle = rgb(HOT, (.86 + .14 * shine) * s.on); g.lineWidth = small ? 1.3 : 1.8; g.beginPath(); s.loops.forEach(trace); g.stroke();
    }
  }
}
