// spark.js: the wire beside the opening scroll. A spark runs along it as you scroll, past one via for each stop, and ends at the projects.
import { calm } from './viewer.js?v=41';

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)), rgb = (c, a) => `rgba(${c},${a})`;
const INK = [23, 23, 23], PALE = [255, 255, 255], RUST = [184, 74, 0], EMBER = [255, 140, 60];

// one wire: a path of straight pieces, the part already passed, and the spark at its end
class Trace {
  constructor(cv) { this.cv = cv; this.g = cv.getContext('2d'); this.bits = []; this.at = 0; this.was = 0; this.pts = []; this.vias = []; this.dark = 0; this.beat = 0; this.live = 1; }
  shape(w, h, pts, vias) {
    const d = Math.min(2, devicePixelRatio || 1); this.d = d; this.w = w; this.h = h; this.cv.width = w * d; this.cv.height = h * d; this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px'; this.pts = pts; let s = 0;
    this.len = pts.map((p, i) => (s += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0)); this.all = s; this.vias = vias.map(p => ({ p, s: this.find(p) }));
  }
  find(p) { let best = 0, d = 1e9; for (let i = 1; i < this.pts.length; i++) { const [a, b] = [this.pts[i - 1], this.pts[i]], L = this.len[i] - this.len[i - 1] || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L / L)), q = Math.hypot(a[0] + (b[0] - a[0]) * t - p[0], a[1] + (b[1] - a[1]) * t - p[1]); if (q < d) { d = q; best = this.len[i - 1] + t * L; } } return best; }
  point(s) { let i = 1; while (i < this.pts.length - 1 && this.len[i] < s) i++; const t = Math.max(0, Math.min(1, (s - this.len[i - 1]) / (this.len[i] - this.len[i - 1] || 1))), a = this.pts[i - 1], b = this.pts[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  line(from, to) { const g = this.g; g.beginPath(); g.moveTo(...this.point(from)); this.pts.forEach((p, i) => { if (this.len[i] > from && this.len[i] < to) g.lineTo(...p); }); g.lineTo(...this.point(to)); g.stroke(); }
  burst(n, p, power) { if (!calm()) for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = power * (.3 + Math.random()); this.bits.push({ x: p[0], y: p[1], u: Math.cos(a) * v, v: Math.sin(a) * v - 20, t: 0, life: .22 + Math.random() * .4 }); } }
  draw(dt, to, invite) {
    const g = this.g, small = this.w < 60, size = small ? 7 : 11; this.at += (to - this.at) * (calm() ? 1 : 1 - Math.exp(-dt * 9)); const s = this.at, run = Math.abs(s - this.was) / Math.max(dt, .001);
    for (const v of this.vias) if ((this.was < v.s) !== (s < v.s) && s > this.was) { v.hit = 1; this.burst(16, v.p, 130); } this.was = s;
    const base = mix(INK, PALE, this.dark), hot = mix(RUST, EMBER, this.dark), core = mix(RUST, PALE, this.dark), p = this.point(s); if (this.live && Math.random() < run * dt * .16 + dt * 5) this.burst(1 + (run > 200), p, 90);
    g.setTransform(this.d, 0, 0, this.d, 0, 0); g.clearRect(0, 0, this.w, this.h); g.lineJoin = 'miter'; g.lineCap = 'butt';
    if (this.dark) { g.strokeStyle = 'rgba(24,24,24,.82)'; g.lineWidth = small ? 7 : 10; this.line(0, this.all); } g.lineWidth = 2; g.strokeStyle = rgb(base, this.dark ? .5 : .26); this.line(0, this.all); g.strokeStyle = rgb(hot, 1); g.lineWidth = 2.5; if (s > .5) this.line(0, s);
    g.strokeStyle = rgb(core, .9); g.lineWidth = 3; if (s > 1 && this.live) this.line(Math.max(0, s - 26), s);
    if (invite && !calm()) { this.beat = (this.beat + dt / 1.5) % 1.35; const a = Math.min(1, this.beat), e = a * a * (3 - 2 * a) * invite; g.strokeStyle = rgb(hot, Math.sin(a * Math.PI)); g.lineWidth = 3; this.line(Math.max(0, e - 30), e); }
    for (const v of this.vias) { const on = s >= v.s - 1; v.hit = Math.max(0, (v.hit || 0) - dt * 2.4); const r = size / 2 + v.hit * 4; g.fillStyle = on ? rgb(hot, 1) : rgb(mix(PALE, [34, 34, 34], this.dark), 1); g.strokeStyle = on ? rgb(hot, 1) : rgb(base, .5); g.lineWidth = 2; g.beginPath(); g.rect(v.p[0] - r, v.p[1] - r, r * 2, r * 2); g.fill(); g.stroke(); }
    if (this.live) { // the spark: a small bright point with a few arcs that never look the same twice
      const R = small ? 11 : 17, glow = g.createRadialGradient(...p, 0, ...p, R); glow.addColorStop(0, rgb(hot, .75)); glow.addColorStop(.35, rgb(hot, .25)); glow.addColorStop(1, rgb(hot, 0)); g.fillStyle = glow; g.fillRect(p[0] - R, p[1] - R, R * 2, R * 2);
      if (!calm()) { g.strokeStyle = rgb(core, .95); g.lineWidth = 1.2; for (let i = 0; i < 4; i++) { let a = Math.random() * 6.283, x = p[0], y = p[1]; g.beginPath(); g.moveTo(x, y); for (let n = 0; n < 3; n++) { a += (Math.random() - .5) * 1.5; const l = (small ? 2 : 3) + Math.random() * 4; x += Math.cos(a) * l; y += Math.sin(a) * l; g.lineTo(x, y); } g.stroke(); } }
      g.fillStyle = rgb(core, 1); g.beginPath(); g.arc(...p, small ? 2.4 : 3.2, 0, 6.283); g.fill();
    }
    this.bits = this.bits.filter(b => (b.t += dt) < b.life); g.lineWidth = 1.5; for (const b of this.bits) { b.v += 260 * dt; b.x += b.u * dt; b.y += b.v * dt; g.strokeStyle = rgb(hot, 1 - b.t / b.life); g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - b.u * .03, b.y - b.v * .03); g.stroke(); }
  }
}

const STOPS = ['Scroll', 'The chip', 'The board', 'One cell', 'One flip-flop', 'One transistor', 'Projects'];
export function spark(flight) {
  const root = flight.root, stick = root.querySelector('.stick'), next = document.querySelector('#projects'), nav = document.createElement('nav'), made = c => { const cv = document.createElement('canvas'); cv.className = c; cv.setAttribute('aria-hidden', 'true'); return cv; };
  nav.className = 'wire'; nav.setAttribute('aria-label', 'Steps of the opening'); nav.innerHTML = STOPS.map((n, i) => i < 6 ? `<button type="button" data-i="${i}"><span>${n}</span></button>` : `<a href="#projects"><span>${n}</span></a>`).join('');
  const one = new Trace(made('trace')), two = new Trace(made('trace')); nav.prepend(one.cv); stick.append(nav); next.append(two.cv); const items = [...nav.querySelectorAll('button,a')];
  nav.addEventListener('click', e => { const b = e.target.closest('button'); if (b) scrollTo({ top: flight.top + (+b.dataset.i ? flight.anchor[+b.dataset.i] : 0), behavior: calm() ? 'auto' : 'smooth' }); });
  let first = 0, tail = 0;
  const shape = () => {
    const low = innerWidth <= 760, W = low ? 26 : 84, H = stick.clientHeight, x = low ? W - 9 : W - 27, j = low ? 4 : 9, a = low ? 120 : 118, b = H - (low ? 150 : 118), pts = [], y = i => a + (b - a) * i / 6;
    for (let i = 0; i < 7; i++) { const q = x - (i % 2 ? j : 0); if (i) { const m = (y(i - 1) + y(i)) / 2; pts.push([pts.at(-1)[0], m], [q, m]); } pts.push([q, y(i)]); }
    pts.push([x, H]); one.shape(W, H, pts, STOPS.map((_, i) => [x - (i % 2 ? j : 0), y(i)])); first = one.vias[1].s;
    items.forEach((el, i) => { el.style.top = y(i) + 'px'; });
    const w = next.clientWidth, h2 = next.querySelector('h2'), o = next.getBoundingClientRect(), r = h2.getBoundingClientRect(), Y = Math.round(r.top - o.top - (low ? 26 : 38)), X = r.left - o.left + (low ? 5 : 7);
    two.shape(w, Y + 60, [[w - W + x, 0], [w - W + x, Y], [X, Y]], [[X, Y]]); tail = Y;
  };
  shape(); addEventListener('resize', shape); document.fonts?.ready.then(shape);
  let last = performance.now(), now = -1; const tick = t => {
    requestAnimationFrame(tick); const dt = Math.min(.05, (t - last) / 1000); last = t; if (document.hidden || root.classList.contains('flat')) return;
    const top = next.getBoundingClientRect().top, y = -root.getBoundingClientRect().top, end = root.offsetHeight - innerHeight, A = flight.anchor, away = y > end + innerHeight;
    if (!away && root.offsetParent !== null) {
      let i = 0; while (i < 5 && y > A[i + 1]) i++; const lo = A[i], hi = i < 5 ? A[i + 1] : end, f = Math.max(0, Math.min(1, (y - lo) / Math.max(1, hi - lo))), from = one.vias[i].s, to = i < 5 ? one.vias[i + 1].s : one.all;
      one.dark = flight.dark ? 1 : 0; one.live = y < end - 1; one.draw(dt, from + (to - from) * f, y < 30 ? first : 0);
      const near = Math.min(6, Math.round(i + f)); if (near !== now) { now = near; items.forEach((el, n) => el.classList.toggle('on', n === near)); } nav.classList.toggle('dark', !!flight.dark);
    }
    if (top < innerHeight + 40 && top > -tail - 200) { const f = Math.max(0, Math.min(1, (innerHeight - top) / (innerHeight * .62))); two.live = f > 0 && two.at < two.all - 1.5; two.draw(dt, two.all * f, 0); }
  }; requestAnimationFrame(tick);
}
