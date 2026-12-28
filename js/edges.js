// edges.js: the highlight in the opening. Everything around the chosen circuits goes dark, their edges light up, and a spark runs along each one.
import { calm } from './viewer.js?v=52';

const rgb = (c, a) => `rgba(${c},${a})`, EMBER = [255, 138, 56], HOT = [255, 240, 222];
export class Edges {
  constructor(stick, after) { this.cv = document.createElement('canvas'); this.cv.className = 'edges'; this.cv.setAttribute('aria-hidden', 'true'); after.after(this.cv); this.stick = stick; this.g = this.cv.getContext('2d'); this.bits = []; this.t = 0; }
  // frames: [{ p: four corners in px, color, on: 0 to 1, dim }]
  draw(dt, frames) {
    frames = frames.filter(f => f.on > .004); const g = this.g;
    if (!frames.length) { if (this.live) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height); this.live = false; this.bits = []; } return; }
    this.live = true; this.t += dt; const W = this.stick.clientWidth, H = this.stick.clientHeight, d = Math.min(2, devicePixelRatio || 1), quiet = calm();
    if (this.cv.width !== Math.round(W * d) || this.cv.height !== Math.round(H * d)) { this.cv.width = Math.round(W * d); this.cv.height = Math.round(H * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round';
    const path = p => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); }, dim = Math.max(...frames.map(f => (f.dim || 0) * f.on));
    if (dim) { g.fillStyle = `rgba(0,0,0,${dim})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; for (const f of frames) { path(f.p); g.fill(); } g.globalCompositeOperation = 'source-over'; }
    frames.forEach((f, n) => {
      const p = f.p, len = [0]; for (let i = 0; i < 4; i++) len.push(len[i] + Math.hypot(p[(i + 1) % 4][0] - p[i][0], p[(i + 1) % 4][1] - p[i][1])); const all = len[4]; if (all < 4) return;
      const at = s => { s = (s % all + all) % all; let i = 0; while (i < 3 && len[i + 1] < s) i++; const t = (s - len[i]) / (len[i + 1] - len[i] || 1), a = p[i], b = p[(i + 1) % 4]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
      const run = (a, b) => { g.beginPath(); g.moveTo(...at(a)); for (let k = Math.floor(a / all); k <= Math.floor(b / all); k++) for (let i = 0; i < 4; i++) { const s = k * all + len[i]; if (s > a && s < b) g.lineTo(...p[i]); } g.lineTo(...at(b - .001)); g.stroke(); };
      const head = (n * .381966 % 1) * all + this.t * (110 + all * .16), full = f.on > .995; // each spark starts at its own place
      // the outline is drawn by its spark as you arrive, and stays
      const from = full ? 0 : head - all * f.on, to = full ? all : head;
      g.strokeStyle = rgb(f.color, .13 * f.on); g.lineWidth = 13; run(from, to); g.strokeStyle = rgb(f.color, .26 * f.on); g.lineWidth = 6; run(from, to); g.strokeStyle = rgb(f.color, .95); g.lineWidth = 2; run(from, to);
      if (quiet) return;
      const tail = Math.min(all * .42, 210) * Math.min(1, f.on * 1.4), N = 16; for (let i = 0; i < N; i++) { const a = head - tail * (1 - i / N), b = head - tail * (1 - (i + 1.2) / N), w = (i / N) ** 1.7; g.strokeStyle = rgb(EMBER, .34 * w); g.lineWidth = 11; run(a, Math.min(head, b)); g.strokeStyle = rgb(EMBER, w); g.lineWidth = 3.4; run(a, Math.min(head, b)); }
      const q = at(head), s = g.createRadialGradient(...q, 0, ...q, 24); s.addColorStop(0, rgb(HOT, .95 * f.on)); s.addColorStop(.16, rgb(EMBER, .75 * f.on)); s.addColorStop(.45, rgb(EMBER, .22 * f.on)); s.addColorStop(1, rgb(EMBER, 0)); g.fillStyle = s; g.fillRect(q[0] - 24, q[1] - 24, 48, 48);
      g.fillStyle = rgb(HOT, f.on); g.beginPath(); g.arc(...q, 2.6, 0, 6.283); g.fill();
      const corner = Math.min(...len.map(l => Math.abs((head % all) - l))) < 4; if (corner || Math.random() < dt * 2.2) for (let i = 0; i < (corner ? 3 : 1); i++) { const a = Math.random() * 6.283, v = 18 + Math.random() * 52; if (this.bits.length < 160) this.bits.push({ x: q[0], y: q[1], u: Math.cos(a) * v, v: Math.sin(a) * v - 14, t: 0, life: .3 + Math.random() * .55 }); }
    });
    this.bits = this.bits.filter(b => (b.t += dt) < b.life); for (const b of this.bits) { const k = 1 - b.t / b.life; b.u *= Math.exp(-dt * 3); b.v = b.v * Math.exp(-dt * 3) + 60 * dt; b.x += b.u * dt; b.y += b.v * dt; g.fillStyle = rgb(k > .5 ? HOT : EMBER, k); g.beginPath(); g.arc(b.x, b.y, .7 + k, 0, 6.283); g.fill(); }
  }
}
