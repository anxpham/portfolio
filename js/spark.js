// spark.js: the wire beside the opening scroll. It is not there at the top of the page: it comes in with the first text, and its light is on the move from the start.
// A spark runs along it as you scroll, past one via for each stop, and it stops at the last one, the projects.
import { calm, pace } from './viewer.js?v=150';

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)), rgb = (c, a) => `rgba(${c},${a})`;
const INK = [23, 23, 23], PALE = [255, 255, 255], RUST = [154, 61, 6], EMBER = [255, 255, 255]; // on the dark page the light is white

// one wire: a path of straight pieces, the part already passed, and the spark at its end
class Trace {
  constructor(cv) { this.cv = cv; this.g = cv.getContext('2d'); this.bits = []; this.at = 0; this.was = 0; this.pts = []; this.vias = []; this.dark = 0; this.live = 1; }
  shape(w, h, pts, vias) {
    const d = Math.min(2, devicePixelRatio || 1); this.d = d; this.w = w; this.h = h; this.cv.width = w * d; this.cv.height = h * d; this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px'; this.pts = pts; let s = 0;
    this.fresh = true; this.len = pts.map((p, i) => (s += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0)); this.all = s; this.vias = vias.map(p => ({ p, s: this.find(p) }));
  }
  find(p) { let best = 0, d = 1e9; for (let i = 1; i < this.pts.length; i++) { const [a, b] = [this.pts[i - 1], this.pts[i]], L = this.len[i] - this.len[i - 1] || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L / L)), q = Math.hypot(a[0] + (b[0] - a[0]) * t - p[0], a[1] + (b[1] - a[1]) * t - p[1]); if (q < d) { d = q; best = this.len[i - 1] + t * L; } } return best; }
  point(s) { let i = 1; while (i < this.pts.length - 1 && this.len[i] < s) i++; const t = Math.max(0, Math.min(1, (s - this.len[i - 1]) / (this.len[i] - this.len[i - 1] || 1))), a = this.pts[i - 1], b = this.pts[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  line(from, to) { const g = this.g; g.beginPath(); g.moveTo(...this.point(from)); this.pts.forEach((p, i) => { if (this.len[i] > from && this.len[i] < to) g.lineTo(...p); }); g.lineTo(...this.point(to)); g.stroke(); }
  burst(n, p, power) { if (!calm()) for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = power * (.3 + Math.random()); this.bits.push({ x: p[0], y: p[1], u: Math.cos(a) * v, v: Math.sin(a) * v, t: 0, life: .35 + Math.random() * .55 }); } }
  // a tail that fades out behind the light
  tail(s, long, color, wide, power) { const g = this.g, n = 26, from = Math.max(0, s - long); g.lineWidth = wide; for (let i = 0; i < n; i++) { const a = from + (s - from) * i / n, b = from + (s - from) * (i + 1.15) / n; g.strokeStyle = rgb(color, power * (i / n) ** 1.8); this.line(a, Math.min(s, b)); } }
  spot(p, r, color, core, power) { const g = this.g, soft = g.createRadialGradient(...p, 0, ...p, r); soft.addColorStop(0, rgb(color, .55 * power)); soft.addColorStop(.3, rgb(color, .2 * power)); soft.addColorStop(1, rgb(color, 0)); g.fillStyle = soft; g.fillRect(p[0] - r, p[1] - r, r * 2, r * 2); g.fillStyle = rgb(core, power); g.beginPath(); g.arc(...p, 3.1, 0, 6.283); g.fill(); }
  // is there anything to draw? While you read, the light stands still, and so does the graphics card
  moves(to) { return this.fresh || Math.abs(to - this.at) > .05 || this.bits.length || this.speed > .004 || this.vias.some((v, i) => v.hit || Math.abs((i === this.now ? 1 : 0) - (v.big || 0)) > .004); }
  draw(dt, to) {
    if (!this.moves(to)) return; this.fresh = false;
    const g = this.g, low = innerWidth <= 760; this.at += (to - this.at) * (calm() ? 1 : 1 - Math.exp(-dt * 7)); const s = this.at, run = Math.min(1, Math.abs(s - this.was) / Math.max(dt, .001) / 260); this.speed = (this.speed || 0) + (run - (this.speed || 0)) * Math.min(1, dt * 6);
    for (const v of this.vias) if (this.was < v.s && s >= v.s) { v.hit = 1; this.burst(7, v.p, 46); } this.was = s;
    const base = mix(INK, PALE, this.dark), hot = mix(RUST, EMBER, this.dark), core = mix(RUST, [255, 255, 255], this.dark), p = this.point(s); if (this.live && Math.random() < this.speed * dt * 16) this.burst(1, p, 40);
    g.setTransform(this.d, 0, 0, this.d, 0, 0); g.clearRect(0, 0, this.w, this.h); g.lineJoin = 'round'; g.lineCap = 'butt';
    g.lineWidth = 1.5; g.strokeStyle = rgb(base, this.dark ? .32 : .2); this.line(0, this.all); g.lineWidth = 2; g.strokeStyle = rgb(hot, .85); if (s > .5) this.line(0, s);
    for (const [i, v] of this.vias.entries()) { const on = s >= v.s - 1; v.big = (v.big || 0) + ((i === this.now ? 1 : 0) - (v.big || 0)) * (calm() ? 1 : 1 - Math.exp(-dt * 9)); v.hit = Math.max(0, (v.hit || 0) - dt * 1.6); if (v.hit) { g.strokeStyle = rgb(hot, v.hit * .6); g.lineWidth = 1.5; g.beginPath(); g.arc(...v.p, 4 + (1 - v.hit) * 13, 0, 6.283); g.stroke(); } g.fillStyle = on ? rgb(hot, 1) : rgb(mix([190, 190, 188], [150, 150, 148], this.dark), 1); g.beginPath(); g.arc(...v.p, (low ? 3 : 3.6) + v.big * (low ? 1.3 : 2), 0, 6.283); g.fill(); }
    if (this.live && s > 1) this.tail(s, (low ? 60 : 90) + 130 * this.speed, core, 2.6, .95);
    if (this.live) this.spot(p, (low ? 13 : 19) + 7 * this.speed, hot, core, 1);
    this.bits = this.bits.filter(b => (b.t += dt) < b.life); for (const b of this.bits) { const f = Math.exp(-dt * 3); b.u *= f; b.v = b.v * f + 46 * dt; b.x += b.u * dt; b.y += b.v * dt; g.fillStyle = rgb(core, .9 * (1 - b.t / b.life)); g.beginPath(); g.arc(b.x, b.y, 1.15, 0, 6.283); g.fill(); }
  }
}
const STOPS = ['The chip', 'One cell', 'One transistor', 'Projects'], N = STOPS.length - 1;
export function spark(flight) {
  const root = flight.root, stick = root.querySelector('.stick'), next = document.querySelector('#projects'), nav = document.createElement('nav'), made = c => { const cv = document.createElement('canvas'); cv.className = c; cv.setAttribute('aria-hidden', 'true'); return cv; };
  nav.className = 'wire dark'; nav.setAttribute('aria-label', 'Steps of the opening'); nav.innerHTML = STOPS.map((n, i) => i < N ? `<button type="button" data-i="${i + 1}"><span>${n}</span></button>` : `<a href="#projects"><span>${n}</span></a>`).join('');
  const one = new Trace(made('trace')); nav.prepend(one.cv); stick.append(nav); const items = [...nav.querySelectorAll('button,a')];
  nav.addEventListener('click', e => { const b = e.target.closest('button'); if (b) scrollTo({ top: flight.top + flight.stops[+b.dataset.i], behavior: calm() ? 'auto' : 'smooth' }); });
  const shape = () => {
    if (!stick.clientHeight || !next.clientWidth) return; // the front page is hidden behind a project
    const low = innerWidth <= 760, h2 = next.querySelector('h2'), o = next.getBoundingClientRect(), r = h2.getBoundingClientRect(), left = Math.round(r.left - o.left);
    const room = !low && left >= 158, tight = left < 214, at = low ? 9 : room ? left - (tight ? 38 : 56) : Math.round(left / 2), x = Math.min(at, 75), W = x + (low ? 24 : 75), H = stick.clientHeight, a = low ? 132 : 168, // in the empty margin left of the text; with enough room the names stand beside it
      b = H - (low ? 150 : 128), y = i => a + (b - a) * i / N, pts = [[x, a], [x, b]];
    one.shape(W, H, pts, STOPS.map((_, i) => [x, y(i)]));
    nav.style.left = at - x + 'px'; nav.style.width = W + 'px'; nav.style.setProperty('--x', x + 'px'); nav.classList.toggle('named', room); nav.classList.toggle('tight', tight); items.forEach((el, i) => { el.style.top = y(i) + 'px'; });
  };
  shape(); const watch = new ResizeObserver(shape); watch.observe(stick); watch.observe(next); document.fonts?.ready.then(shape);
  let last = performance.now(), now = -1; const beat = pace(), tick = t => {
    requestAnimationFrame(tick); if (t - last < beat(t)) return; const dt = Math.min(.05, (t - last) / 1000); last = t; if (document.hidden || root.classList.contains('flat')) return;
    const y = -root.getBoundingClientRect().top, end = root.offsetHeight - innerHeight, A = [0, flight.path[1][0], ...flight.stops.slice(2)], away = y > end + innerHeight; // the light reaches the last stop as the projects come up
    if (!away && root.offsetParent !== null) {
      let i = 0; while (i < N && y > A[i + 1]) i++; const lo = A[i], hi = i < N ? A[i + 1] : end + innerHeight * .4, f = Math.max(0, Math.min(1, (y - lo) / Math.max(1, hi - lo))), from = i ? one.vias[i - 1].s : 0, to = i < N ? one.vias[i].s : one.all;
      const seen = Math.max(0, Math.min(1, (y - A[1]) / innerHeight / .16)); one.dark = 1; if (seen) one.draw(dt, from + (to - from) * f); else { one.at = one.was = 0; one.fresh = true; } nav.style.opacity = seen.toFixed(3); nav.style.visibility = seen ? 'visible' : 'hidden';
      const near = Math.max(0, Math.min(N, Math.floor(i + f + .15) - 1)); if (near !== now) { now = one.now = near; // chosen from the moment the light arrives until it reaches the next one
        items.forEach((el, n) => el.classList.toggle('on', n === near)); }
    }
  }; requestAnimationFrame(tick);
}
